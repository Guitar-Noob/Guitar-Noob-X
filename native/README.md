# Guitar Noob X Desktop 1.7.1 preview

Windows x64 preview built with Rust, Tauri 2 and React. The desktop window loads packaged resources via WebView2. Running the installed editor does not require Node, a development server, a separate browser or .NET. Audio transcription uses the bundled Python runtime.

Rust handles the window, local score discovery, open and save dialogs, copy protection for the original file, language preferences and the transcription process. React manages navigation, search, the file list and open document tabs. The score surface, mixer, tuner and editing commands share the existing JavaScript and alphaTab implementation with 1.6.3. The preview uses a separate profile and does not migrate recent files or unsaved tabs.

Windows Desktop 1.7.1 uses CPAL / WASAPI for microphone input. Opening the tuner only lists inputs. Capture starts on a button press, stops on close, and times out if the interface stops polling. No WebView microphone permission is required. Windows microphone privacy settings still apply.

## Windows build

Install Node, Python 3.12 and Rust for Windows. The tested toolchain uses stable-x86_64-pc-windows-gnu and WinLibs GCC 16.2 MSVCRT. Put the matching GCC bin directory on PATH. Run these commands at the repository root in PowerShell.

```powershell
./native/build.ps1 -Installer
node native/test.cjs
```

The launcher needs WebView2Loader.dll, www/acoustic.sf2 and the audio folder next to the executable. The installer uses a separate application ID and desktop shortcut. The React integration test uses Chrome and a mock bridge. Test the packaged executable separately for file dialogs, microphone permissions and playback.

## Установка

Для Windows x64 запустите установщик Desktop и выберите язык. Ярлык «Guitar Noob X Desktop» запускает новую версию. Версия 1.6.3 остаётся доступна отдельно. Перед переходом сохраните открытые вкладки в файлы. Настройки и история двух приложений хранятся раздельно.
