#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    fs,
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicUsize, Ordering::SeqCst},
        Mutex,
    },
    time::UNIX_EPOCH,
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;

const EXT: &[&str] = &[
    "gp", "gp3", "gp4", "gp5", "gpx", "xml", "mxl", "musicxml", "capx",
];
#[derive(Default)]
struct Session {
    generation: AtomicUsize,
    dirty: AtomicBool,
    library: Mutex<HashSet<PathBuf>>,
    originals: Mutex<HashSet<PathBuf>>,
    analysis: Mutex<Option<(String, Child)>>,
}
fn send(app: &AppHandle, data: Value) {
    let _ = app.emit("gnx", data);
}
fn language(app: &AppHandle) -> PathBuf {
    app.path().app_config_dir().unwrap().join("language.txt")
}
fn root(app: &AppHandle) -> PathBuf {
    app.path().resource_dir().unwrap()
}
fn russian(app: &AppHandle) -> bool {
    fs::read_to_string(language(app)).unwrap_or_default().trim() == "ru"
}
fn allowed(path: &Path) -> bool {
    let ext = path
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    if !EXT.contains(&ext.as_str())
        || !path
            .metadata()
            .is_ok_and(|m| m.is_file() && (1..=64000000).contains(&m.len()))
    {
        return false;
    }
    if ext == "xml" || ext == "gpx" {
        let mut bytes = [0; 4096];
        if let Ok(n) = fs::File::open(path).and_then(|mut f| f.read(&mut bytes)) {
            let head = String::from_utf8_lossy(&bytes[..n]);
            return head.starts_with("BCFS")
                || head.starts_with("BCFZ")
                || head.contains("<score-partwise")
                || head.contains("<score-timewise");
        }
        return false;
    }
    true
}
fn scan(app: AppHandle) {
    let session = app.state::<Session>();
    let id = session.generation.fetch_add(1, SeqCst) + 1;
    session.library.lock().unwrap().clear();
    send(&app, json!({"reset":true}));
    std::thread::spawn(move || {
        let state = app.state::<Session>();
        let mut batch = Vec::new();
        let Ok(home) = app.path().home_dir() else {
            return;
        };
        let mut roots = vec![home.clone()];
        #[cfg(windows)]
        for drive in b'C'..=b'Z' {
            #[link(name = "kernel32")]
            extern "system" {
                fn GetDriveTypeW(root: *const u16) -> u32;
            }
            let letter = [drive as u16, 58, 92, 0];
            // A NUL-terminated drive root. Avoid probing network shares and optical drives.
            let kind = unsafe { GetDriveTypeW(letter.as_ptr()) };
            if !matches!(kind, 2 | 3) {
                continue;
            }
            let dir = PathBuf::from(format!("{}:\\", drive as char));
            if dir.is_dir() {
                roots.push(dir)
            }
        }
        for dir in roots {
            for entry in walkdir::WalkDir::new(&dir).into_iter().filter_entry(|e| {
                let n = e.file_name().to_string_lossy().to_lowercase();
                !(dir != home && e.path() == home
                    || n.starts_with('.')
                    || n.starts_with('$')
                    || matches!(
                        n.as_str(),
                        "windows"
                            | "program files"
                            | "program files (x86)"
                            | "programdata"
                            | "appdata"
                            | "node_modules"
                            | "obj"
                            | "target"
                            | "venv"
                            | "system volume information"
                            | "library"
                    ))
            }) {
                if state.generation.load(SeqCst) != id {
                    return;
                }
                let Ok(entry) = entry else { continue };
                let path = entry.path();
                if !entry.file_type().is_file() || !allowed(path) {
                    continue;
                }
                let modified = path
                    .metadata()
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                state.library.lock().unwrap().insert(path.to_owned());
                batch.push(json!({"path":path,"modified":modified}));
                if batch.len() >= 40 || batch.len() == 1 && state.library.lock().unwrap().len() == 1
                {
                    send(&app, json!({"items":batch}));
                    batch.clear()
                }
            }
            if !batch.is_empty() {
                send(&app, json!({"items":batch}));
                batch.clear()
            }
        }
        if id == state.generation.load(SeqCst) {
            send(&app, json!({"done":true}))
        }
    });
}
fn open(app: &AppHandle, path: &Path) -> Result<(), String> {
    if !allowed(path) {
        return Err("Unsupported score / Неподдерживаемая партитура".into());
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    app.state::<Session>()
        .originals
        .lock()
        .unwrap()
        .insert(path.canonicalize().map_err(|e| e.to_string())?);
    send(
        app,
        json!({"open":STANDARD.encode(bytes),"name":path.file_name().unwrap().to_string_lossy()}),
    );
    Ok(())
}
fn save(app: &AppHandle, ext: &str, title: &str, data: &str) -> Result<(), String> {
    let clean: String = title
        .chars()
        .filter(|c| !c.is_control() && !"\\/:*?\"<>|".contains(*c))
        .take(90)
        .collect();
    let suffix = if russian(app) { "копия" } else { "copy" };
    let Some(file) = app
        .dialog()
        .file()
        .add_filter(ext, &[ext])
        .set_file_name(format!("{clean} - {suffix}.{ext}"))
        .blocking_save_file()
    else {
        return Ok(());
    };
    let path = file.into_path().map_err(|e| e.to_string())?;
    if !path
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case(ext))
        || path.canonicalize().is_ok_and(|p| {
            app.state::<Session>()
                .originals
                .lock()
                .unwrap()
                .contains(&p)
        })
    {
        return Err(format!(
            "Choose a new .{ext} file / Выберите новое имя .{ext}"
        ));
    }
    let bytes = STANDARD.decode(data).map_err(|e| e.to_string())?;
    let mut temp =
        tempfile::NamedTempFile::new_in(path.parent().unwrap()).map_err(|e| e.to_string())?;
    temp.write_all(&bytes).map_err(|e| e.to_string())?;
    temp.persist(&path).map_err(|e| e.to_string())?;
    if ext == "gp" {
        app.state::<Session>()
            .originals
            .lock()
            .unwrap()
            .insert(path.canonicalize().map_err(|e| e.to_string())?);
        send(
            app,
            json!({"saved":path.file_name().unwrap().to_string_lossy()}),
        );
    }
    Ok(())
}
fn transcribe(app: &AppHandle, fields: &[&str]) -> Result<(), String> {
    let id = fields[5];
    let Some(input) = app
        .dialog()
        .file()
        .add_filter(
            "Audio / Video",
            &["mp3", "mp4", "wav", "ogg", "flac", "mov", "m4a", "webm"],
        )
        .blocking_pick_file()
    else {
        send(app, json!({"job":id,"audio":{"cancelled":true}}));
        return Ok(());
    };
    let state = app.state::<Session>();
    let dir = root(app).join("audio");
    let mut cmd = Command::new(dir.join("python.exe"));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let gate = match fields[3] {
        "high" => "0.50",
        "low" => "0.27",
        _ if fields[1] == "rhythm" => "0.34",
        _ => "0.38",
    };
    cmd.current_dir(&dir)
        .arg(if russian(app) {
            "convert.py"
        } else {
            "convert_en.py"
        })
        .arg(input.into_path().map_err(|e| e.to_string())?)
        .args([fields[1], fields[2], gate, fields[4], "--preview"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    if fields[6] == "120" {
        cmd.arg("--first-120");
    }
    let mut slot = state.analysis.lock().unwrap();
    if slot.is_some() {
        return Err("Busy / Анализ уже запущен".into());
    }
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let out = child.stdout.take().unwrap();
    *slot = Some((id.to_owned(), child));
    drop(slot);
    let mut complete = false;
    for line in BufReader::new(out).lines().map_while(Result::ok) {
        if let Ok(data) = serde_json::from_str::<Value>(&line) {
            complete |= ["result", "cancelled", "error"]
                .iter()
                .any(|k| data.get(*k).is_some());
            send(app, json!({"job":id,"audio":data}));
        }
    }
    if let Some((_, mut child)) = state.analysis.lock().unwrap().take() {
        let _ = child.wait();
    }
    if !complete {
        send(
            app,
            json!({"job":id,"audio":{"error":"Analysis interrupted / Анализ прерван"}}),
        )
    }
    Ok(())
}
#[tauri::command]
fn boot(app: AppHandle) -> Value {
    json!({"language":if russian(&app){"ru"}else{"en"},"bank":root(&app).join("www/acoustic.sf2")})
}
#[tauri::command]
async fn dispatch(app: AppHandle, msg: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || handle(app, &msg))
        .await
        .map_err(|e| e.to_string())?
}
fn handle(app: AppHandle, msg: &str) -> Result<(), String> {
    let state = app.state::<Session>();
    let (op, body) = msg.split_once('|').unwrap_or((msg, ""));
    match op {
        "ready" | "scan" => {
            if op == "ready" {
                for arg in std::env::args_os().skip(1) {
                    let p = PathBuf::from(arg);
                    if allowed(&p) {
                        open(&app, &p)?
                    }
                }
            }
            scan(app.clone())
        }
        "cancelScan" => {
            state.generation.fetch_add(1, SeqCst);
            send(&app, json!({"stopped":true}))
        }
        "open" => {
            if let Some(files) = app
                .dialog()
                .file()
                .add_filter("Guitar Pro / MusicXML", EXT)
                .blocking_pick_files()
            {
                for file in files {
                    open(&app, &file.into_path().map_err(|e| e.to_string())?)?
                }
            }
        }
        "score" if state.library.lock().unwrap().contains(Path::new(body)) => {
            open(&app, Path::new(body))?
        }
        "save" => {
            if let Some((name, data)) = body.split_once('|') {
                save(&app, "gp", name, data)?
            }
        }
        "midi" => save(&app, "mid", "Guitar Noob X", body)?,
        "language" => {
            if let Some((lang, when)) = body.split_once('|') {
                if matches!(lang, "ru" | "en") {
                    let file = language(&app);
                    fs::create_dir_all(file.parent().unwrap()).map_err(|e| e.to_string())?;
                    fs::write(file, lang).map_err(|e| e.to_string())?;
                    if when == "now" && !state.dirty.load(SeqCst) {
                        send(&app, json!({"reload":true}))
                    }
                }
            }
        }
        "dirty" | "clean" => state.dirty.store(op == "dirty", SeqCst),
        "caption" => {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_title(body);
            }
        }
        "transcribe" => {
            let args: Vec<_> = msg.split('|').collect();
            if args.len() == 7 {
                if let Err(e) = transcribe(&app, &args) {
                    send(&app, json!({"job":args[5],"audio":{"error":e}}))
                }
            }
        }
        "continueAudio" | "cancelAudio" => {
            if let Some((id, child)) = state.analysis.lock().unwrap().as_mut() {
                if op == "cancelAudio" {
                    let _ = child.kill();
                } else if id == body {
                    if let Some(input) = child.stdin.as_mut() {
                        let _ = input.write_all(b"continue\n");
                    }
                }
            }
        }
        "quit" => {
            state.dirty.store(false, SeqCst);
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.close();
            }
        }
        _ => {}
    }
    Ok(())
}
mod microphone;
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Session::default())
        .manage(microphone::Microphone::default())
        .invoke_handler(tauri::generate_handler![boot, dispatch, microphone::microphones, microphone::mic_start, microphone::mic_read, microphone::mic_stop])
        .on_window_event(|win, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let state = win.state::<Session>();
                if state.dirty.load(SeqCst) {
                    api.prevent_close();
                    send(win.app_handle(), json!({"closing":true}));
                    return;
                }
                if let Some((_, child)) = state.analysis.lock().unwrap().as_mut() {
                    let _ = child.kill();
                };
            }
        })
        .run(tauri::generate_context!())
        .expect("Failed to start Guitar Noob X");
}
