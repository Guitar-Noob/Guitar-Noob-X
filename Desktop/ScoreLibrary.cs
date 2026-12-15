using System.Diagnostics;
using System.IO.Enumeration;
using System.Text;

internal static class ScoreLibrary
{
    internal const string Filter = "*.gp;*.gp3;*.gp4;*.gp5;*.gpx;*.musicxml;*.mxl;*.xml;*.capx";
    static readonly string[] Extensions = Filter.Split(';').Select(s => s.Substring(1)).ToArray();

    // Reject unrelated files before allocating paths and FileInfo objects.
    static bool Candidate(ref FileSystemEntry entry)
    {
        if (entry.IsDirectory) return true;
        if (entry.Length == 0) return false;
        var ext = Path.GetExtension(entry.FileName);
        if (ext.Length < 3) return false;
        foreach (var suffix in Extensions)
            if (ext.Equals(suffix, StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }
    internal record Entry(string path, long modified);
    internal record Batch(List<Entry> items, int skipped, bool done);

    static bool IsScore(FileInfo file)
    {
        if (!file.Extension.Equals(".xml",StringComparison.OrdinalIgnoreCase) &&
            !file.Extension.Equals(".gpx",StringComparison.OrdinalIgnoreCase)) return true;

        // XML can be unrelated to music, and GPS routes also use .gpx.
        using var stream = new FileStream(file.FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
        if (file.Extension.Equals(".gpx",StringComparison.OrdinalIgnoreCase)) {
            Span<byte> head = stackalloc byte[4];
            return stream.Read(head)==4 && Encoding.ASCII.GetString(head) is "BCFS" or "BCFZ";
        }
        using var reader = new StreamReader(stream,Encoding.UTF8,true);
        var buffer = new char[4096];
        var text = new string(buffer,0,reader.ReadBlock(buffer,0,buffer.Length));
        return text.Contains("<score-partwise") || text.Contains("<score-timewise");
    }

    internal static void Scan(IProgress<Batch> progress, CancellationToken token)
    {
        var roots = DriveInfo.GetDrives()
            .Where(d => d.DriveType is DriveType.Fixed or DriveType.Removable && d.IsReady)
            .Select(d=>d.RootDirectory.FullName).ToList();
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var priority = new[]{"Downloads","Documents","Desktop","Music"}.Select(x=>Path.Combine(home,x))
            .Where(Directory.Exists).ToArray();
        var stack = new Stack<string>(priority.Concat(roots).Reverse());
        var options = new EnumerationOptions { IgnoreInaccessible=false, AttributesToSkip=FileAttributes.Offline|FileAttributes.ReparsePoint, BufferSize=16384 };
        var batch = new List<Entry>();
        var watch = Stopwatch.StartNew();
        var slice = Stopwatch.StartNew();
        int skipped = 0;
        while(stack.Count>0) {
            token.ThrowIfCancellationRequested();
            if (slice.ElapsedMilliseconds >= 35) {
                // Yield disk access to foreground work even on large directory trees.
                if (token.WaitHandle.WaitOne(15)) token.ThrowIfCancellationRequested();
                slice.Restart();
            }
            var dir = new DirectoryInfo(stack.Pop());
            try {
                if ((dir.Attributes & FileAttributes.ReparsePoint)!=0) continue;
                var items = new FileSystemEnumerable<FileSystemInfo>(dir.FullName,
                    (ref FileSystemEntry entry) => entry.ToFileSystemInfo(), options) {
                    ShouldIncludePredicate = Candidate
                };
                foreach(var item in items) {
                    token.ThrowIfCancellationRequested();
                    if(item is DirectoryInfo sub) {
                        if (sub.Name.Equals("$Recycle.Bin",StringComparison.OrdinalIgnoreCase) ||
                            priority.Contains(sub.FullName,StringComparer.OrdinalIgnoreCase)) continue;
                        stack.Push(sub.FullName);
                    } else if(item is FileInfo f) {
                        try {
                            if(IsScore(f)) batch.Add(new Entry(f.FullName,new DateTimeOffset(f.LastWriteTimeUtc).ToUnixTimeMilliseconds()));
                        } catch(Exception e) when(e is IOException or UnauthorizedAccessException){skipped++;}
                    }
                    if(batch.Count>=100 || (batch.Count>0 && watch.ElapsedMilliseconds>350)) {
                        progress.Report(new Batch(batch,skipped,false));
                        batch=new();watch.Restart();
                    }
                }
            } catch(Exception e) when(e is IOException or UnauthorizedAccessException){skipped++;}
        }
        progress.Report(new Batch(batch,skipped,true));
    }
}
