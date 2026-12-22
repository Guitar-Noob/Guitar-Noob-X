# 🎸 Guitar Noob X

**A free guitar tablature and score editor for Windows and Linux x86-64.** Open and edit scores, practice riffs with sampled guitar sounds, and turn local MP3 or MP4 recordings into editable drafts.

[Official website](https://guitar-noob.github.io/) · [Windows and Linux downloads](https://github.com/Guitar-Noob/Guitar-Noob-X/releases/tag/v1.6.3) · [Русский README](README.md)

[macOS 13+ preview 1.6.3](https://github.com/Guitar-Noob/Guitar-Noob-X/releases/tag/v1.6.3) for Apple Silicon and Intel. Launch on a Mac remains untested. No Apple Developer ID signature or notarization.

## Tuner

The tuner, fretboard and tuning editor play offline samples of steel, nylon, clean electric guitar, finger and pick bass, and [FreePats ukulele](https://github.com/freepats/ukulele1) (CC0).

Choose Tuner on the home screen or under Tools. Pick an instrument and tuning, then start the microphone. Some input names appear only after permission is granted. Play one open string at a time. Auto follows the nearest target. Click a string to lock it or hear its reference pitch. The tuner uses A4 = 440 Hz, leaves the score unchanged and stops capture when closed.

## 1.6.3 sound bank

Select the sampled bank in the Track panel. Jazz Combo, Twin Clean, Muted, British Crunch and High Gain use [FreePats FSBS Direct](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html) (CC0). The amp and speaker filters are rendered during packaging. Finger and pick bass use [FreePats Yamaha RBX](https://github.com/freepats/electric-bass-YR) (CC0) with two modeled velocity layers. EQ and delay presets still affect the full mix.

[Windows Desktop 1.7.0](native/README.md) · The Rust, Tauri and React preview installs separately. [Download](https://github.com/Guitar-Noob/Guitar-Noob-X/releases/tag/v1.7.0-preview).

## Windows and Linux x86-64

Both installers offer English (default) and Russian. The editor uses the installer language. Switch languages on the home screen or in View. If scores are open, the change takes effect on the next launch. For Linux, download the .run asset and see [Linux installation](linux/README.md).

## Quick start

1. Download `Guitar-Noob-X-Setup-1.6.3-x64.exe` from the Windows release.
2. Run the installer. It bundles .NET; an internet connection may be needed if WebView2 is missing.
3. Press **Ctrl+O** to open a score. Select a passage, enable looping, and slow the tempo to practice.

For a local build, keep the whole `GuitarNoobX-Desktop` folder together and run `Guitar Noob X.exe`. It requires .NET Desktop Runtime 6 and WebView2. Once the dependencies are installed, everyday editing works offline and does not require Node.js.

## Editing and playback

- Import `.gp`, `.gp3`, `.gp4`, `.gp5`, and `.gpx`. View standard notation, tabs, or both.
- Enter frets with the number keys, move with the arrow keys, and use **Delete** to clear a fret. Click a TAB string to select a cell. **Backspace** toggles a dead note. Use **Ctrl+Z** to undo, **Ctrl+Y** to redo, and **Ctrl+S** to save a copy.
- Set tempo and tuning, add guitar techniques, enter chords, and use the on-screen fretboard. Tracks can be muted or soloed.
- Drag across beats or measures to loop a phrase. Press **Space** to play or pause and **Esc** to clear the loop. A local backing track can be played alongside the score.
- The home screen can find scores on your computer. Recent scores are local snapshots, so save edits explicitly.
- Nylon-string and steel-string acoustic presets use recordings from [Meta Open Sound](https://github.com/facebookincubator/Meta-open-sound). Mix effects are applied in the app and are not saved in the score.

The editor saves `.gp` using [alphaTab](https://github.com/CoderLine/alphaTab)'s GP7 exporter and can export MIDI. Keep your original score: some layout, effects, audio, or other details can change during conversion. Full Guitar Pro 8 compatibility is not guaranteed.

## MP3 / MP4 to tablature

Auto mode applies Riff v4 to fast low guitar riffs with drums. The preview indicates when correction was applied. Choose the full track or just the first two minutes. For melodic parts, Solo mode skips riff correction.

For files longer than 30 seconds, listen to the preview and confirm before processing the rest. Tempo and notes near the cut may change.

Open **MP3 / MP4 → TAB** to analyze the recording locally. Use the fast mode for isolated guitar or source separation for a full mix. If you know the tempo, enter it before starting. The result is an editable draft: timing, note lengths, fingerings, and instrument separation can be approximate. Check it before saving.

The app can choose a supported backend automatically or run on the CPU. DirectML and Vulkan availability depend on hardware and drivers.

## Installer verification

The archived checks below do not cover version 1.6.3.

Use the [download page](https://guitar-noob.github.io/download.html) to compare your installer's SHA-256 locally. A matching hash shows that your file matches the scanned build; it does not establish that a file is safe.

- [v1.1.0 installer scan](https://www.virustotal.com/gui/file/20e3cfa80de0665a748eacc5a6219c445988b2221fe232c816db683dc554eba0/detection): one out of 57 engines flagged the installer on December 14, 2026.
- [Source archive scan](https://www.virustotal.com/gui/file/b76ea24a2b1c0b80cfe25bf44bd7cb33f74fd809de29584538ce6e11eda59a51/detection): zero out of 63 engines flagged the scanned archive.

## Build from source

Install Node.js, Python 3.12 x64 (with the `py` launcher), `tar.exe` with 7z support, and the .NET 6 SDK. The first build needs internet access to fetch models and prepare the audio bank.

```powershell
npm ci
powershell -ExecutionPolicy Bypass -File build.ps1
npm test
python pack.py
```

The editor test requires Chrome. The GP integration tests use local sample scores. To check specific scores, run `node verify.cjs` with the file paths. To package the Windows x64 installer after building the app:

```powershell
powershell -ExecutionPolicy Bypass -File installer/build.ps1
```

The installer is written to `dist`.

## More about the project

[Component and asset provenance](PROVENANCE.md) · [Comparison report](BINDIFF_REPORT.md) · [Project notes](HANDOFF.md)

If you report a bug, include the app version, score format, and steps to reproduce it. For notation issues, include the measure number and the missing or incorrect symbol.
