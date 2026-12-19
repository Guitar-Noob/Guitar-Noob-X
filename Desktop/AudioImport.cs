using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

internal sealed class AudioImport
{
    readonly Form owner;
    readonly CoreWebView2 web;
    Process? active;
    bool awaitingApproval;
    string job="";

    public void Continue(string id){
        if(!awaitingApproval || job!=id || active is not {HasExited:false})return;
        awaitingApproval=false;
        try { active.StandardInput.WriteLine("continue"); }
        catch(IOException){Cancel();}
    }

    public AudioImport(Form window, CoreWebView2 core)
    {
        owner=window;web=core;
        owner.FormClosing+=(_,e)=>{if(!e.Cancel)Cancel();};
    }
    public void Cancel(){
        awaitingApproval=false;
        try{if(active is {HasExited:false})active.Kill(true);}catch(InvalidOperationException){}
    }
    void Send(object data){
        if(!owner.IsDisposed)web.PostWebMessageAsJson(JsonSerializer.Serialize(new {audio=data,job}));
    }
    public async Task Run(string request){
        var args=request.Split('|');
        var id=args.Length>5?args[5]:"";
        if(active!=null){
            web.PostWebMessageAsJson(JsonSerializer.Serialize(new {job=id,audio=new {error=Program.L("The last analysis is still finishing. Try again in a second.","Предыдущий анализ ещё завершается. Повторите через секунду.")}}));
            return;
        }
        job=id;
        if(args.Length<4||!int.TryParse(args[2],out var tempo)||tempo<0||tempo>400)return;
        using var dlg=new OpenFileDialog{Filter=Program.L("Audio and video","Аудио и видео")+"|*.mp3;*.mp4;*.m4a;*.wav;*.flac;*.ogg;*.webm;*.mov"};
        if(dlg.ShowDialog(owner)!=DialogResult.OK){Send(new {cancelled=true});return;}
        string root=Path.Combine(AppContext.BaseDirectory,"audio");
        var start=new ProcessStartInfo(Path.Combine(root,"python.exe")){
            UseShellExecute=false,RedirectStandardInput=true,StandardInputEncoding=new UTF8Encoding(false),RedirectStandardOutput=true,RedirectStandardError=true,
            CreateNoWindow=true,StandardOutputEncoding=Encoding.UTF8,WorkingDirectory=root
        };
        start.ArgumentList.Add(Path.Combine(root,Program.L("convert_en.py","convert.py")));
        start.ArgumentList.Add(dlg.FileName);
        start.ArgumentList.Add(args[1] is "stems" or "rhythm" ? args[1] : "quick");
        start.ArgumentList.Add(tempo.ToString());
        // Riff v4 was calibrated with a lower gate for muted guitar and bass.
        start.ArgumentList.Add(args[3] switch {
            "high"=>"0.50", "low"=>"0.27", _ when args[1]=="rhythm"=>"0.34", _=>"0.38"
        });
        start.ArgumentList.Add(args.Length>4 && args[4] is "cpu" or "dml" or "vulkan" ? args[4] : "auto");
        if(id.Length>0)start.ArgumentList.Add("--preview");
        if(args.Length>6 && args[6]=="120")start.ArgumentList.Add("--first-120");
        using var proc=new Process{StartInfo=start};
        bool finished=false;
        try{
            proc.Start();active=proc;
            var errors=proc.StandardError.ReadToEndAsync();
            while(await proc.StandardOutput.ReadLineAsync() is string line){
                if(owner.IsDisposed)return;
                using var json=JsonDocument.Parse(line);
                var data=json.RootElement;
                awaitingApproval=data.TryGetProperty("preview",out _);
                if(data.TryGetProperty("cancelled",out _)||data.TryGetProperty("result",out _)||data.TryGetProperty("error",out _))finished=true;
                Send(data);
            }
            await proc.WaitForExitAsync();
            var detail=await errors;
            if(!finished){
                if(proc.ExitCode==-1||detail.Length==0)Send(new {cancelled=true});
                else Send(new {error=Program.L("Analysis failed. ","Ошибка анализа. ")+detail.Substring(Math.Max(0,detail.Length-280))});
            }
        }catch(Exception ex){Cancel();Send(new {error=ex.Message});}
        finally{awaitingApproval=false;active=null;}
    }
}
