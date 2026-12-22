[Setup]
#ifdef RustDesktop
AppId={{B0374B67-A5CB-48C4-B79B-9929564640BF}
AppName=Guitar Noob X Desktop
AppVersion=1.7.0
VersionInfoVersion=1.7.0.0
#else
AppId={{5737D280-46D7-4C77-850C-F8E9E9951995}
AppName=Guitar Noob X
AppVersion=1.6.3
VersionInfoVersion=1.6.3.0
#endif
AppPublisher=Guitar-Noob
AppPublisherURL=https://github.com/Guitar-Noob/Guitar-Noob-X
#ifdef RustDesktop
DefaultDirName={localappdata}\Programs\Guitar Noob X Desktop
DefaultGroupName=Guitar Noob X Desktop
#else
DefaultDirName={localappdata}\Programs\Guitar Noob X
DefaultGroupName=Guitar Noob X
#endif
DisableProgramGroupPage=yes
AllowNoIcons=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
PrivilegesRequired=lowest
WizardStyle=modern
ShowLanguageDialog=yes
LanguageDetectionMethod=none
UsePreviousLanguage=no
OutputDir=..\dist
#ifdef RustDesktop
OutputBaseFilename=Guitar-Noob-X-Desktop-1.7.0-preview-x64
#else
OutputBaseFilename=Guitar-Noob-X-Setup-1.6.3-x64
#endif
SetupIconFile=..\Desktop\GuitarNoob.ico
UninstallDisplayIcon={app}\Guitar Noob X.exe
Compression=zip/3
SolidCompression=no
CloseApplications=yes
RestartApplications=no
SetupLogging=yes
#ifdef SmokeTest
Uninstallable=no
CreateUninstallRegKey=no
#endif
[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"
#ifdef RustDesktop
[Files]
Source: "..\native\target\release\guitar-noob-x.exe"; DestDir: "{app}"; DestName: "Guitar Noob X.exe"; Flags: ignoreversion
Source: "..\native\target\release\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\native\node_modules\react\LICENSE"; DestDir: "{app}\licenses"; DestName: "react.txt"; Flags: ignoreversion
Source: "..\native\node_modules\react-dom\LICENSE"; DestDir: "{app}\licenses"; DestName: "react-dom.txt"; Flags: ignoreversion
Source: "..\native\node_modules\lucide-react\LICENSE"; DestDir: "{app}\licenses"; DestName: "lucide-react.txt"; Flags: ignoreversion
Source: "..\public\acoustic.sf2"; DestDir: "{app}\www"; Flags: ignoreversion
Source: "..\node_modules\@coderline\alphatab\LICENSE*"; DestDir: "{app}\www"; Flags: ignoreversion
Source: "..\node_modules\@coderline\alphatab\dist\soundfont\LICENSE"; DestDir: "{app}\www\lib\soundfont"; Flags: ignoreversion
#else
[Registry]
Root: HKCU; Subkey: "Software\Guitar-Noob\Guitar Noob X"; ValueType: string; ValueName: "Language"; ValueData: "{language}"; Flags: uninsdeletevalue
#endif
[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"
[Files]
Source: "..\Desktop\obj\installer\vc.exe"; Flags: dontcopy nocompression
Source: "..\Desktop\obj\installer\boot.exe"; Flags: dontcopy nocompression
#ifndef RustDesktop
Source: "..\Desktop\obj\setupapp\*"; DestDir: "{app}"; Excludes: "*.pdb,*.xml"; Flags: ignoreversion recursesubdirs
Source: "..\GuitarNoobX-Desktop\www\*"; DestDir: "{app}\www"; Flags: ignoreversion recursesubdirs
#endif
Source: "..\GuitarNoobX-Desktop\audio\*"; DestDir: "{app}\audio"; Excludes: "*.pyc,__pycache__"; Flags: ignoreversion recursesubdirs
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
[Icons]
Name: "{group}\Guitar Noob X"; Filename: "{app}\Guitar Noob X.exe"
#ifdef RustDesktop
Name: "{userdesktop}\Guitar Noob X Desktop"; Filename: "{app}\Guitar Noob X.exe"; Tasks: desktopicon
#else
Name: "{userdesktop}\Guitar Noob X"; Filename: "{app}\Guitar Noob X.exe"; Tasks: desktopicon
#endif
[Run]
Filename: "{app}\Guitar Noob X.exe"; Description: "{cm:LaunchProgram,Guitar Noob X}"; Flags: postinstall nowait skipifsilent
[Code]
function HasWebView(Hive: Integer): Boolean;
var Version: String;
begin
  Result := RegQueryStringValue(Hive, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version)
    and (Version <> '') and (Version <> '0.0.0.0');
end;

function HasVC: Boolean;
var Installed, Minor: Cardinal;
begin
  Result := RegQueryDWordValue(HKLM64, 'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64', 'Installed', Installed)
    and (Installed = 1)
    and RegQueryDWordValue(HKLM64, 'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64', 'Minor', Minor)
    and (Minor >= 40);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var Code: Integer;
begin
  Result := '';
  if not HasVC then begin
    ExtractTemporaryFile('vc.exe');
    if not ShellExec('runas', ExpandConstant('{tmp}\vc.exe'), '/install /quiet /norestart', '', SW_SHOW, ewWaitUntilTerminated, Code)
      or ((Code <> 0) and (Code <> 3010) and not HasVC) then begin
      Result := 'Microsoft Visual C++ x64: ' + SysErrorMessage(Code);
      exit;
    end;
    if Code = 3010 then NeedsRestart := True;
  end;
  if not (HasWebView(HKLM32) or HasWebView(HKCU)) then begin
    ExtractTemporaryFile('boot.exe');
    if not Exec(ExpandConstant('{tmp}\boot.exe'), '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, Code)
      or not (HasWebView(HKLM32) or HasWebView(HKCU)) then
      Result := 'Microsoft Edge WebView2: ' + IntToStr(Code);
  end;
end;

#ifdef RustDesktop
procedure CurStepChanged(Step: TSetupStep);
var Folder: String;
begin
  if Step = ssPostInstall then begin
    Folder := ExpandConstant('{userappdata}\io.github.guitar-noob.studio');
    ForceDirectories(Folder);
    SaveStringToFile(Folder + '\language.txt', ActiveLanguage, False);
  end;
end;
#endif
