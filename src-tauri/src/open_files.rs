//! Files the operating system asks ZenMind to open: double-clicking a `.zenmind` file, "Open
//! with", or a path on the command line.
//!
//! Paths arrive at launch (command-line arguments), from a second launch while ZenMind is already
//! running (forwarded by the single-instance plugin), or on macOS as an "open documents" event.
//! Each path is added to the fs scope (the user chose the file in the OS, the same as picking it
//! in an Open dialog), queued, and the page is told to collect the queue. A queue rather than a
//! payload on the event, so paths that arrive before the page is listening are not lost.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, Runtime, State};
use tauri_plugin_fs::FsExt;

/// Emitted when paths were queued; the page then calls `take_pending_open_files`.
pub const OPEN_FILES_EVENT: &str = "zenmind://open-files";

#[derive(Default)]
pub struct PendingOpenFiles(Mutex<Vec<String>>);

/// The existing files among command-line arguments: the program name and flags are skipped,
/// `file://` URLs are converted, and relative paths are resolved against `cwd`.
pub fn paths_from_args<I: IntoIterator<Item = String>>(args: I, cwd: &Path) -> Vec<PathBuf> {
  args
    .into_iter()
    .skip(1)
    .filter(|arg| !arg.starts_with('-'))
    .filter_map(|arg| {
      if arg.starts_with("file://") {
        return tauri::Url::parse(&arg).ok()?.to_file_path().ok();
      }
      let path = PathBuf::from(arg);
      Some(if path.is_absolute() { path } else { cwd.join(path) })
    })
    .filter(|path| path.is_file())
    .collect()
}

/// Allow each path in the fs scope, queue it and tell the page.
pub fn queue<R: Runtime>(app: &AppHandle<R>, paths: Vec<PathBuf>) {
  if paths.is_empty() {
    return;
  }
  let scope = app.fs_scope();
  let accepted: Vec<String> = paths
    .into_iter()
    .filter(|path| match scope.allow_file(path) {
      Ok(()) => true,
      Err(err) => {
        log::warn!("could not allow {}: {err}", path.display());
        false
      }
    })
    .map(|path| path.to_string_lossy().into_owned())
    .collect();
  if accepted.is_empty() {
    return;
  }
  if let Ok(mut pending) = app.state::<PendingOpenFiles>().0.lock() {
    pending.extend(accepted);
  }
  let _ = app.emit(OPEN_FILES_EVENT, ());
}

/// Bring the main window to the front (a second launch or a file opened from the OS).
pub fn focus_main_window<R: Runtime>(app: &AppHandle<R>) {
  if let Some(window) = app.get_webview_window("main") {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
  }
}

/// The queued paths, emptying the queue.
#[tauri::command]
pub fn take_pending_open_files(state: State<'_, PendingOpenFiles>) -> Vec<String> {
  state.0.lock().map(|mut pending| std::mem::take(&mut *pending)).unwrap_or_default()
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn keeps_existing_files_only_and_skips_program_name_and_flags() {
    let dir = std::env::temp_dir().join(format!("zenmind-open-files-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("Plan.zenmind");
    std::fs::write(&file, "{}").unwrap();

    let args = [
      file.to_string_lossy().into_owned(), // program name position: skipped even though it exists
      "--flag".to_string(),
      file.to_string_lossy().into_owned(),
      "Plan.zenmind".to_string(),                          // relative to cwd
      dir.join("missing.zenmind").to_string_lossy().into(), // does not exist
      dir.to_string_lossy().into_owned(),                   // a folder, not a file
    ];
    let paths = paths_from_args(args.map(String::from), &dir);
    assert_eq!(paths, vec![file.clone(), dir.join("Plan.zenmind")]);

    std::fs::remove_dir_all(dir).unwrap();
  }

  #[test]
  fn converts_file_urls() {
    let dir = std::env::temp_dir().join(format!("zenmind-open-urls-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("My Map.zenmind");
    std::fs::write(&file, "{}").unwrap();
    let url = tauri::Url::from_file_path(&file).unwrap().to_string();

    let paths = paths_from_args(["zenmind".to_string(), url], &dir);
    assert_eq!(paths, vec![file]);

    std::fs::remove_dir_all(dir).unwrap();
  }
}
