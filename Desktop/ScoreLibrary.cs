using System.Diagnostics;
using System.Text;

internal static class ScoreLibrary
{
    internal const string Filter = "*.gp;*.gp3;*.gp4;*.gp5;*.gpx;*.musicxml;*.mxl;*.xml;*.capx";
    static readonly HashSet<string> Extensions = new(Filter.Split(';').Select(s => s.Substring(1)),StringComparer.OrdinalIgnoreCase);
    internal record Entry(string path, long modified);
    internal record Batch(List<Entry> items, int skipped, bool done);

    static bool IsScore(FileInfo file)
    {
        if (!Extensions.Contains(file.Extension) || file.Length == 0) return false;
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
        var options = new EnumerationOptions { IgnoreInaccessible=false, AttributesToSkip=0, BufferSize=65536 };
        var batch = new List<Entry>();
        var watch = Stopwatch.StartNew();
        int skipped = 0;
        while(stack.Count>0) {
            token.ThrowIfCancellationRequested();
            var dir = new DirectoryInfo(stack.Pop());
            try {
                if ((dir.Attributes & FileAttributes.ReparsePoint)!=0) continue;
                foreach(var item in dir.EnumerateFileSystemInfos("*",options)) {
                    token.ThrowIfCancellationRequested();
                    if ((item.Attributes & (FileAttributes.Offline|FileAttributes.ReparsePoint))!=0) continue;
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
