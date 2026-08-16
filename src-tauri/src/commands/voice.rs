use crate::session::require_session;
use crate::voice;
use crate::AppState;
use tauri::{AppHandle, Manager, State};

/// Transcribes a push-to-talk voice clip (16kHz mono f32 PCM, resampled by
/// the frontend) into text using the offline whisper model at
/// `<app_data_dir>/models/whisper.bin`. `lang` is `"en"` or `"km"`, derived
/// from the current UI locale. Open to any logged-in session — same bar as
/// browsing the catalog, since this doesn't touch the database.
#[tauri::command]
#[specta::specta]
pub async fn transcribe_voice(
    app: AppHandle,
    state: State<'_, AppState>,
    samples: Vec<f32>,
    lang: String,
) -> Result<String, String> {
    require_session(&state)?;
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    voice::transcribe(&data_dir, &samples, &lang).map_err(String::from)
}
