# Guitar Noob X 1.6.0 for Linux x86-64

[Download the Linux .run installer](https://github.com/Guitar-Noob/Guitar-Noob-X/releases/tag/v1.6.0) and its .sha256 file. In the download directory run

```bash
sha256sum -c Guitar-Noob-X-Setup-1.6.0-linux-x86_64.run.sha256
bash Guitar-Noob-X-Setup-1.6.0-linux-x86_64.run
```

Continue only if the checksum matches. Run without sudo. Choose English (default) or Русский, then Install. The editor opens in the selected language. Switch languages on the home screen or via View. Start Guitar Noob X from the applications menu or run `~/.local/opt/GuitarNoobX/guitar-noob-x`. The installer supports `--install` for unattended installation.

Скачайте из релиза файлы .run и .run.sha256. В папке загрузок выполните первую команду для проверки. При совпадении запустите вторую команду без sudo. Выберите Русский или English, нажмите «Установить». Запускайте Guitar Noob X через меню приложений.

## Requirements

Use a 64-bit x86 desktop with glibc 2.34 or newer, X11 or Wayland, working Chromium sandbox support and around 2 GB free for installation. Qt WebEngine, Python, FFmpeg and the models are bundled. System libraries for graphics, fonts, sound and NSS must be available. Minimal Ubuntu desktops may need packages including libxcb-cursor0, libxcb-icccm4, libxcb-keysyms1, libxkbcommon-x11-0, libnss3, libasound2t64 and libpulse0. Network access is not required for transcription. CPU is available, Vulkan requires a compatible driver. DirectML is Windows-only.

The library searches non-hidden folders under your home directory. Print saves a PDF. Close the editor before updating. To uninstall, remove the dedicated ~/.local/opt/GuitarNoobX folder and the guitar-noob-x.desktop entry in the user applications folder. Previous installations are kept in sibling GuitarNoobX-backup-* folders. Settings and recent scores are stored separately in ~/.local/share/guitar-noob-x/profile.

## Build

Prepare the same audio models and sound bank as for Windows, run npm ci, and generate icon-preview.png with make-icon.py. With uv installed, run bash linux/build.sh from a Linux x86-64 shell. The installer is written to dist. Use a fresh test HOME for unattended smoke checks. Run linux/smoke.py with the installed Python, passing the install directory as the first argument and its site folder in PYTHONPATH.
