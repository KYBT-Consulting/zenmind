//! Version history snapshots, stored as one JSON file in ZenMind's data folder.
//!
//! The page used to keep them in the webview's localStorage, which has a small quota (a few
//! megabytes, quickly filled by maps with images) and is lost if the webview's data is cleared.
//! The page owns the format; this only reads and writes the file, replacing it atomically.

use std::path::PathBuf;

use tauri::{AppHandle, Runtime};

use crate::atomic_write::write_atomic;

const FILE_NAME: &str = "snapshots.json";

fn snapshots_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
  Ok(crate::data_dir(app)?.join(FILE_NAME))
}

/// The stored snapshots as JSON, or `None` when nothing has been stored yet.
#[tauri::command]
pub async fn read_snapshots<R: Runtime>(app: AppHandle<R>) -> Result<Option<String>, String> {
  let path = snapshots_path(&app)?;
  tauri::async_runtime::spawn_blocking(move || match std::fs::read_to_string(&path) {
    Ok(json) => Ok(Some(json)),
    Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
    Err(e) => Err(e.to_string()),
  })
  .await
  .map_err(|e| e.to_string())?
}

/// Replace the stored snapshots with `json`.
#[tauri::command]
pub async fn write_snapshots<R: Runtime>(app: AppHandle<R>, json: String) -> Result<(), String> {
  let path = snapshots_path(&app)?;
  tauri::async_runtime::spawn_blocking(move || {
    if let Some(dir) = path.parent() {
      std::fs::create_dir_all(dir)?;
    }
    write_atomic(&path, json.as_bytes())
  })
  .await
  .map_err(|e| e.to_string())?
  .map_err(|e| e.to_string())
}
