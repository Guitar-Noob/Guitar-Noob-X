using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using System.Text.Json;

internal static class Program
{
    const string Preferences = @"HKEY_CURRENT_USER\Software\Guitar-Noob\Guitar Noob X";
    internal static bool English = Microsoft.Win32.Registry.GetValue(Preferences,"Language","en") as string != "ru";
    internal static string L(string en, string ru) => English ? en : ru;

    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        using var window = new Form {
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "Guitar Noob X", WindowState = FormWindowState.Maximized, Width = 1300, Height = 900,
            MinimumSize = new Size(840,620), StartPosition = FormStartPosition.CenterScreen
        };
        var view = new WebView2 { Dock = DockStyle.Fill };
        window.Controls.Add(view);
        bool changed = false;
        var originals = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        const string origin = "https://guitarnoob.local/";
        string PageUrl() => origin + L("index.en.html","index.html");
        async Task OpenSong(string path)
        {
            try {
                if (new FileInfo(path).Length > 64000000) throw new IOException(L("File exceeds 64 MB","Файл больше 64 МБ"));
                var data = Convert.ToBase64String(await File.ReadAllBytesAsync(path));
                if (await view.ExecuteScriptAsync($"openNative('{data}',{JsonSerializer.Serialize(Path.GetFileName(path))})") == "true") {
                    originals.Add(Path.GetFullPath(path));
                    window.Text = Path.GetFileName(path) + " — Guitar Noob X";
                }
            } catch(Exception ex) { MessageBox.Show(window,ex.Message); }
        }
        window.FormClosing += (_,e) => {
            if (changed) e.Cancel = MessageBox.Show(window,L("Close without saving?","Закрыть без сохранения?"),"Guitar Noob X",
                MessageBoxButtons.YesNo,MessageBoxIcon.Question) != DialogResult.Yes;
        };
        window.Shown += async (_,_) => {
            try {
                var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GuitarNoob8","WebView");
                await view.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null,folder));
                var core = view.CoreWebView2;
                core.SetVirtualHostNameToFolderMapping("guitarnoob.local",Path.Combine(AppContext.BaseDirectory,"www"),CoreWebView2HostResourceAccessKind.DenyCors);
                core.NavigationStarting += (_,e) => e.Cancel = e.Uri != PageUrl();
                core.NewWindowRequested += (_,e) => e.Handled = true;
                core.Settings.AreDefaultContextMenusEnabled = false;
                var importer=new AudioImport(window,core);
                var library=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                CancellationTokenSource? running=null;
                window.FormClosed+=(_,_)=>running?.Cancel();
                void ScanLibrary(){
                    running?.Cancel();
                    var current=running=new CancellationTokenSource();
                    library.Clear();
                    core.PostWebMessageAsJson("{\"reset\":true}");
                    var progress=new Progress<ScoreLibrary.Batch>(batch=>{
                        if(current.IsCancellationRequested || window.IsDisposed)return;
                        foreach(var entry in batch.items)library.Add(entry.path);
                        core.PostWebMessageAsJson(JsonSerializer.Serialize(batch));
                    });
                    _=Run();
                    async Task Run(){
                        try { await Task.Run(()=>ScoreLibrary.Scan(progress,current.Token)); }
                        catch(OperationCanceledException){}
                        catch(Exception ex){
                            if(!current.IsCancellationRequested && !window.IsDisposed)
                                core.PostWebMessageAsJson(JsonSerializer.Serialize(new {error=ex.Message}));
                        }
                    }
                }

                core.WebMessageReceived += async (_,e) => {
                    if (e.Source != PageUrl()) return;
                    try {
                        var msg = e.TryGetWebMessageAsString();
                        if(msg is "language|en|now" or "language|ru|now" or "language|en|later" or "language|ru|later"){
                            var lang=msg.Split('|')[1];
                            Microsoft.Win32.Registry.SetValue(Preferences,"Language",lang);
                            if(msg.EndsWith("|now") && !changed){
                                English=lang=="en";
                                running?.Cancel();
                                view.Source=new Uri(PageUrl());
                            }
                            return;
                        }
                        if(msg.StartsWith("transcribe|")){await importer.Run(msg);return;}
                        if(msg.StartsWith("continueAudio|")){importer.Continue(msg.Substring("continueAudio|".Length));return;}
                        if(msg=="cancelAudio"){importer.Cancel();return;}
                        if(msg.StartsWith("midi|")){
                            using var midi=new SaveFileDialog{Filter="MIDI|*.mid",DefaultExt="mid",FileName="Guitar Noob X.mid"};
                            if(midi.ShowDialog(window)==DialogResult.OK){
                                File.WriteAllBytes(midi.FileName,Convert.FromBase64String(msg.Substring(5)));
                                await view.ExecuteScriptAsync(L("message('MIDI saved')","message('MIDI сохранён')"));
                            }
                        }
                        if(msg=="dirty" || msg=="clean") changed = msg=="dirty";
                        if(msg=="ready" || msg=="scan") ScanLibrary();
                        if(msg=="cancelScan"){
                            running?.Cancel();
                            core.PostWebMessageAsJson("{\"stopped\":true}");
                        }
                        if(msg.StartsWith("score|") && library.Contains(msg.Substring(6))) await OpenSong(msg.Substring(6));
                        if(msg.StartsWith("caption|")) window.Text=msg.Substring(8);
                        if(msg=="ready") foreach(var path in args.Where(File.Exists)) await OpenSong(path);
                        if(msg=="open"){
                            using var dlg = new OpenFileDialog {Multiselect=true,Filter=L("Scores|","Партитуры|")+ScoreLibrary.Filter};
                            if(dlg.ShowDialog(window)==DialogResult.OK) foreach(var path in dlg.FileNames) await OpenSong(path);
                        }
                        if(msg.StartsWith("save|")){
                            var parts=msg.Split('|',3);
                            var title=string.Concat(parts[1].Split(Path.GetInvalidFileNameChars()));
                            using var dlg = new SaveFileDialog {Filter="Guitar Pro|*.gp",DefaultExt="gp",FileName=title+L(" - copy.gp"," - копия.gp")};
                            if(dlg.ShowDialog(window)!=DialogResult.OK)return;
                            if(originals.Contains(dlg.FileName)){
                                MessageBox.Show(window,L("Choose another name to preserve the original score.","Выберите другое имя, чтобы сохранить исходную партитуру."));return;
                            }
                            var temp=dlg.FileName+"."+Guid.NewGuid()+".tmp";
                            File.WriteAllBytes(temp,Convert.FromBase64String(parts[2]));
                            File.Move(temp,dlg.FileName,true);
                            window.Text=Path.GetFileName(dlg.FileName)+" — Guitar Noob X";
                            originals.Add(dlg.FileName);
                            await view.ExecuteScriptAsync($"savedTab({JsonSerializer.Serialize(Path.GetFileName(dlg.FileName))})");
                        }
                    } catch(Exception ex){ MessageBox.Show(window,ex.Message); }
                };
                view.Source=new Uri(PageUrl());
            } catch(Exception ex) { MessageBox.Show(window,ex.Message);window.Close(); }
        };
        Application.Run(window);
    }
}



