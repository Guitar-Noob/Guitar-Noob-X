# Guitar Noob X 1.6.3 for macOS

Local preview for macOS 13 or newer. Pick the arm64 ZIP for Apple Silicon or x86_64 for Intel. Compare the archive with its adjacent checksum using `shasum -a 256 -c <archive>.sha256`. Unzip and move Guitar Noob X.app to Applications. English is the first choice on the initial language screen. The editor stores settings under `~/Library/Application Support/Guitar Noob X`.

These preview bundles have no Apple Developer ID signature or notarization. macOS may block launch. See [Apple's guide to opening apps](https://support.apple.com/en-us/102445). Launch and playback on Mac hardware remain unverified.

Use ⌘O to open a score, ⌘S to save a copy, ⌘W to close a tab and Control+Tab to switch scores. The local transcription engine uses the CPU. The audio files stay on the computer.

## Сборка и проверка

Сборка выполняется из корня проекта в Linux или WSL. Нужны Python 3.11+, uv, готовый банк public/acoustic.sf2, модели audio/pitch.onnx и audio/separate.onnx и зависимости npm ci. Скрипт bash macos/build.sh загружает Python и пакеты для обеих архитектур, компилирует загрузчики Mach-O через Zig, создаёт ZIP и SHA-256 в dist. Для полной сборки необходимо несколько гигабайт свободного места.

До публикации на каждой архитектуре проверить запуск с обычными настройками безопасности, выбор языка, открытие демо, звук, сохранение копии GP, печать PDF, конвертацию MP3 и восстановление языка после перезапуска. Проверить права доступа к пользовательским папкам. Перед распространением подписать приложение и вложенные компоненты и пройти нотариальную проверку Apple.
