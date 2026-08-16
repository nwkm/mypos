//! Offline speech-to-text for voice cart entry, via `whisper-rs`
//! (whisper.cpp bindings). Fully local — no network call, no cloud STT.
//!
//! The ggml model itself is NOT bundled with the app (models range from
//! ~75MB to 1.5GB+). An admin drops one at `<app_data_dir>/models/whisper.bin`
//! — mirrors the existing `supabase.toml` "admin provides a file" pattern
//! used for Supabase sync (`crate::admin_data::config`). If the file is
//! missing, `transcribe` returns `VoiceError::ModelMissing` rather than
//! panicking, so the frontend can show an actionable error.

use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use thiserror::Error;
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

#[derive(Debug, Error)]
pub enum VoiceError {
    #[error("VOICE_MODEL_MISSING: expected a whisper model at {0}")]
    ModelMissing(PathBuf),
    #[error("failed to load whisper model: {0}")]
    ModelLoad(String),
    #[error("transcription failed: {0}")]
    Transcribe(String),
}

impl From<VoiceError> for String {
    fn from(err: VoiceError) -> Self {
        err.to_string()
    }
}

/// Where the admin-provided model file is expected to live.
pub fn model_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("models").join("whisper.bin")
}

/// Loaded once and reused across calls — loading the model is the slow
/// part (hundreds of ms to seconds depending on size), running inference
/// on a few seconds of push-to-talk audio is not.
static CONTEXT: OnceLock<WhisperContext> = OnceLock::new();

fn context(app_data_dir: &Path) -> Result<&'static WhisperContext, VoiceError> {
    if let Some(ctx) = CONTEXT.get() {
        return Ok(ctx);
    }

    let path = model_path(app_data_dir);
    if !path.is_file() {
        return Err(VoiceError::ModelMissing(path));
    }

    let ctx = WhisperContext::new_with_params(
        path.to_str().ok_or_else(|| {
            VoiceError::ModelLoad("model path is not valid UTF-8".to_string())
        })?,
        WhisperContextParameters::default(),
    )
    .map_err(|e| VoiceError::ModelLoad(e.to_string()))?;

    Ok(CONTEXT.get_or_init(|| ctx))
}

/// Transcribes 16kHz mono f32 PCM `samples` into text, forcing the given
/// whisper language code (`"en"` or `"km"`) rather than relying on
/// auto-detection — faster and more accurate for a known UI locale.
pub fn transcribe(app_data_dir: &Path, samples: &[f32], lang: &str) -> Result<String, VoiceError> {
    let ctx = context(app_data_dir)?;
    let mut state = ctx
        .create_state()
        .map_err(|e| VoiceError::Transcribe(e.to_string()))?;

    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_language(Some(lang));
    params.set_print_special(false);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    params.set_single_segment(true);
    params.set_suppress_blank(true);

    state
        .full(params, samples)
        .map_err(|e| VoiceError::Transcribe(e.to_string()))?;

    let num_segments = state
        .full_n_segments()
        .map_err(|e| VoiceError::Transcribe(e.to_string()))?;

    let mut text = String::new();
    for i in 0..num_segments {
        let segment = state
            .full_get_segment_text(i)
            .map_err(|e| VoiceError::Transcribe(e.to_string()))?;
        text.push_str(&segment);
    }

    Ok(text.trim().to_string())
}
