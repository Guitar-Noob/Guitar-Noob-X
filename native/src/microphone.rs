use cpal::{
    traits::{DeviceTrait, HostTrait, StreamTrait},
    SampleFormat,
};
use std::{
    collections::VecDeque,
    sync::{mpsc, Arc, Mutex},
    time::Duration,
};

#[derive(Default)]
struct Buffer {
    rate: f32,
    data: VecDeque<f32>,
    failed: bool,
}
type Shared = Arc<Mutex<Buffer>>;
struct Capture {
    id: String,
    keep_alive: mpsc::Sender<()>,
    buffer: Shared,
}
#[derive(Default)]
pub struct Microphone(Mutex<Option<Capture>>);

#[tauri::command]
pub fn microphones() -> Vec<String> {
    cpal::default_host()
        .input_devices()
        .into_iter()
        .flatten()
        .filter_map(|d| d.name().ok())
        .collect()
}

fn open(name: String, buffer: Shared) -> Option<cpal::Stream> {
    let host = cpal::default_host();
    let device = if name.is_empty() {
        host.default_input_device()?
    } else {
        host.input_devices()
            .ok()?
            .find(|d| d.name().ok().as_ref() == Some(&name))?
    };
    let format = device.default_input_config().ok()?;
    let cfg = format.config();
    let channels = cfg.channels as usize;
    let rate = cfg.sample_rate.0 as f32;
    let step = (rate / 12000.).round().max(1.) as usize;
    let alpha = 1. - (-std::f32::consts::TAU * 1800. / rate).exp();
    let (mut low, mut count) = (0., 0);
    buffer.lock().ok()?.rate = rate / step as f32;
    let failure = buffer.clone();
    let error = move |_| failure.lock().unwrap().failed = true;
    let mut push = move |x: f32, b: &mut Buffer| {
        low += alpha * (x - low);
        count += 1;
        if count == step {
            count = 0;
            if b.data.len() == 2048 {
                b.data.pop_front();
            }
            b.data.push_back(low);
        }
    };
    macro_rules! capture {
        ($t:ty) => {
            device
                .build_input_stream(
                    &cfg,
                    move |data: &[$t], _| {
                        let mut b = buffer.lock().unwrap();
                        for frame in data.chunks_exact(channels) {
                            push(cpal::Sample::to_sample::<f32>(frame[0]), &mut b);
                        }
                    },
                    error,
                    None,
                )
                .ok()?
        };
    }
    let stream = match format.sample_format() {
        SampleFormat::F32 => capture!(f32),
        SampleFormat::I16 => capture!(i16),
        SampleFormat::I32 => capture!(i32),
        _ => return None,
    };
    stream.play().ok()?;
    Some(stream)
}

#[tauri::command]
pub fn mic_start(state: tauri::State<Microphone>, id: String, device: String) {
    let (tx, rx) = mpsc::channel();
    let buffer = Shared::default();
    *state.0.lock().unwrap() = Some(Capture {
        id,
        keep_alive: tx,
        buffer: buffer.clone(),
    });
    std::thread::spawn(move || {
        if let Some(_stream) = open(device, buffer.clone()) {
            // Release the device even if the webview disappears without calling stop.
            while rx.recv_timeout(Duration::from_secs(3)).is_ok() {}
        } else {
            buffer.lock().unwrap().failed = true;
        }
    });
}

#[tauri::command]
pub fn mic_read(state: tauri::State<Microphone>, id: String) -> Result<(f32, Vec<f32>), ()> {
    let current = state.0.lock().unwrap();
    let mic = current.as_ref().filter(|m| m.id == id).ok_or(())?;
    mic.keep_alive.send(()).map_err(|_| ())?;
    let b = mic.buffer.lock().unwrap();
    if b.failed {
        return Err(());
    }
    Ok((b.rate, b.data.iter().copied().collect()))
}
#[tauri::command]
pub fn mic_stop(state: tauri::State<Microphone>, id: String) {
    let mut current = state.0.lock().unwrap();
    if current.as_ref().is_some_and(|m| m.id == id) {
        *current = None;
    }
}
