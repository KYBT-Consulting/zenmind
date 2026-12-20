//! Crash-safe file saves.
//!
//! Writing straight over a file truncates it first, so a crash, power cut or full disk in the
//! middle of a save can leave it empty or cut short: the old map is gone and the new one is
//! incomplete. Instead, write the new contents to a temporary file in the same folder, flush it
//! to disk, then rename it over the target. A rename within one file system replaces the target
//! in one step, so the file on disk is always either the old version or the new one.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::ipc::{InvokeBody, Request};
use tauri::{Runtime, Webview};
use tauri_plugin_fs::FsExt;

/// Replace `path` with `contents` atomically. A symlink is followed, so the file it points to is
/// replaced and the link kept. On Unix the replaced file's permissions are kept.
pub fn write_atomic(path: &Path, contents: &[u8]) -> io::Result<()> {
  let target = real_path(path)?;
  let dir = match target.parent() {
    Some(dir) if !dir.as_os_str().is_empty() => dir,
    _ => Path::new("."),
  };
  let existing = fs::metadata(&target).ok();
  if existing.as_ref().is_some_and(|m| !m.is_file()) {
    return Err(io::Error::new(io::ErrorKind::InvalidInput, "the save target is not a file"));
  }

  let (tmp_path, mut file) = create_temp(dir)?;
  let result = (|| {
    file.write_all(contents)?;
    #[cfg(unix)]
    if let Some(meta) = &existing {
      file.set_permissions(meta.permissions())?;
    }
    // Flush to disk before the rename, or a crash could leave the renamed file empty.
    // On Apple platforms Rust's sync_all uses F_FULLFSYNC.
    file.sync_all()?;
    drop(file);
    fs::rename(&tmp_path, &target)?;
    sync_dir(dir);
    Ok(())
  })();

  if result.is_err() {
    let _ = fs::remove_file(&tmp_path);
  }
  result
}

/// The path the save replaces: the symlink target when `path` is a symlink, or `path` itself
/// when it does not exist yet.
fn real_path(path: &Path) -> io::Result<PathBuf> {
  match fs::canonicalize(path) {
    Ok(real) => Ok(real),
    Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(path.to_path_buf()),
    Err(e) => Err(e),
  }
}

/// Create a new, empty temporary file in `dir` (the same file system as the target, so the
/// rename stays atomic). The name does not depend on the target's, so it fits any name length.
fn create_temp(dir: &Path) -> io::Result<(PathBuf, File)> {
  static COUNTER: AtomicU32 = AtomicU32::new(0);
  let nanos = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.subsec_nanos())
    .unwrap_or(0);
  for _ in 0..100 {
    let n = COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp = dir.join(format!(".zenmind-save-{}-{nanos}-{n}.tmp", std::process::id()));
    match OpenOptions::new().write(true).create_new(true).open(&tmp) {
      Ok(file) => return Ok((tmp, file)),
      Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
      Err(e) => return Err(e),
    }
  }
  Err(io::Error::new(io::ErrorKind::AlreadyExists, "could not create a temporary file for the save"))
}

/// Persist the rename itself (Unix). Best effort: the data is already safe on disk.
fn sync_dir(dir: &Path) {
  #[cfg(unix)]
  if let Ok(d) = File::open(dir) {
    let _ = d.sync_all();
  }
  #[cfg(not(unix))]
  let _ = dir;
}

/// Why a save failed, for the page to explain in plain words. Serialized as
/// `{ code, message }`; `message` is the underlying error, for logs.
#[derive(Debug, serde::Serialize)]
pub struct SaveError {
  code: &'static str,
  message: String,
}

impl SaveError {
  fn new(code: &'static str, message: impl Into<String>) -> Self {
    Self { code, message: message.into() }
  }
}

impl From<io::Error> for SaveError {
  fn from(e: io::Error) -> Self {
    Self::new(save_error_code(&e), e.to_string())
  }
}

/// A stable code for the kinds of failure a person can do something about.
fn save_error_code(e: &io::Error) -> &'static str {
  // Windows: another program (antivirus, a sync client, an editor) has the file open
  #[cfg(windows)]
  if matches!(e.raw_os_error(), Some(32 | 33)) {
    return "in_use";
  }
  match e.kind() {
    io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => "disk_full",
    io::ErrorKind::ReadOnlyFilesystem => "read_only",
    io::ErrorKind::PermissionDenied => "permission_denied",
    io::ErrorKind::NotFound => "folder_missing",
    io::ErrorKind::InvalidInput => "not_a_file",
    _ => "other",
  }
}

/// `invoke('write_file_atomic', bytes, { headers: { path: encodeURIComponent(path) } })`.
///
/// Only writes paths the fs scope allows, the same check the fs plugin's own write makes: in
/// practice, files the user picked in an open or save dialog, opened from the OS, or restored
/// by the persisted scope from an earlier run.
#[tauri::command]
pub async fn write_file_atomic<R: Runtime>(
  webview: Webview<R>,
  request: Request<'_>,
) -> Result<(), SaveError> {
  let invalid = |message: &str| SaveError::new("invalid_request", message);
  let path = request
    .headers()
    .get("path")
    .ok_or_else(|| invalid("missing file path"))?
    .to_str()
    .map_err(|_| invalid("file path is not valid"))?;
  let path = PathBuf::from(percent_decode(path).ok_or_else(|| invalid("file path is not valid UTF-8"))?);
  if !path.is_absolute() {
    return Err(invalid("file path must be absolute"));
  }

  let scope = webview.fs_scope();
  let real = real_path(&path)?;
  if scope.is_forbidden(&path) || scope.is_forbidden(&real) || !scope.is_allowed(&path) {
    return Err(SaveError::new("forbidden", format!("forbidden path: {}", path.display())));
  }

  let contents = match request.body() {
    InvokeBody::Raw(bytes) => bytes.clone(),
    InvokeBody::Json(_) => return Err(invalid("expected raw bytes")),
  };

  tauri::async_runtime::spawn_blocking(move || write_atomic(&path, &contents))
    .await
    .map_err(|e| SaveError::new("other", e.to_string()))?
    .map_err(SaveError::from)
}

/// Decode `encodeURIComponent` output.
fn percent_decode(s: &str) -> Option<String> {
  let bytes = s.as_bytes();
  let mut out = Vec::with_capacity(bytes.len());
  let mut i = 0;
  while i < bytes.len() {
    if bytes[i] == b'%' {
      let hex = bytes.get(i + 1..i + 3)?;
      out.push(u8::from_str_radix(std::str::from_utf8(hex).ok()?, 16).ok()?);
      i += 3;
    } else {
      out.push(bytes[i]);
      i += 1;
    }
  }
  String::from_utf8(out).ok()
}

#[cfg(test)]
mod tests {
  use super::*;

  fn temp_dir() -> PathBuf {
    static N: AtomicU32 = AtomicU32::new(0);
    let dir = std::env::temp_dir().join(format!(
      "zenmind-atomic-test-{}-{}",
      std::process::id(),
      N.fetch_add(1, Ordering::Relaxed)
    ));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
  }

  fn leftover_temps(dir: &Path) -> Vec<PathBuf> {
    fs::read_dir(dir)
      .unwrap()
      .map(|e| e.unwrap().path())
      .filter(|p| p.extension().is_some_and(|e| e == "tmp"))
      .collect()
  }

  #[test]
  fn creates_a_new_file() {
    let dir = temp_dir();
    let path = dir.join("map.zenmind");
    write_atomic(&path, b"new").unwrap();
    assert_eq!(fs::read(&path).unwrap(), b"new");
    assert!(leftover_temps(&dir).is_empty());
    fs::remove_dir_all(dir).unwrap();
  }

  #[test]
  fn replaces_an_existing_file() {
    let dir = temp_dir();
    let path = dir.join("map.zenmind");
    fs::write(&path, b"old contents that are longer").unwrap();
    write_atomic(&path, b"new").unwrap();
    assert_eq!(fs::read(&path).unwrap(), b"new");
    assert!(leftover_temps(&dir).is_empty());
    fs::remove_dir_all(dir).unwrap();
  }

  #[test]
  fn refuses_a_directory_and_cleans_up() {
    let dir = temp_dir();
    let target = dir.join("folder");
    fs::create_dir(&target).unwrap();
    assert!(write_atomic(&target, b"x").is_err());
    assert!(target.is_dir());
    assert!(leftover_temps(&dir).is_empty());
    fs::remove_dir_all(dir).unwrap();
  }

  #[test]
  fn fails_without_touching_anything_when_the_folder_is_missing() {
    let dir = temp_dir();
    assert!(write_atomic(&dir.join("missing").join("map.zenmind"), b"x").is_err());
    assert!(leftover_temps(&dir).is_empty());
    fs::remove_dir_all(dir).unwrap();
  }

  #[cfg(unix)]
  #[test]
  fn keeps_permissions() {
    use std::os::unix::fs::PermissionsExt;
    let dir = temp_dir();
    let path = dir.join("map.zenmind");
    fs::write(&path, b"old").unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o640)).unwrap();
    write_atomic(&path, b"new").unwrap();
    assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o640);
    fs::remove_dir_all(dir).unwrap();
  }

  #[cfg(unix)]
  #[test]
  fn replaces_the_symlink_target_and_keeps_the_link() {
    let dir = temp_dir();
    let real = dir.join("real.zenmind");
    let link = dir.join("link.zenmind");
    fs::write(&real, b"old").unwrap();
    std::os::unix::fs::symlink(&real, &link).unwrap();
    write_atomic(&link, b"new").unwrap();
    assert!(fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
    assert_eq!(fs::read(&real).unwrap(), b"new");
    fs::remove_dir_all(dir).unwrap();
  }

  #[test]
  fn names_the_failures_a_person_can_fix() {
    let code = |kind| save_error_code(&io::Error::from(kind));
    assert_eq!(code(io::ErrorKind::StorageFull), "disk_full");
    assert_eq!(code(io::ErrorKind::PermissionDenied), "permission_denied");
    assert_eq!(code(io::ErrorKind::ReadOnlyFilesystem), "read_only");
    assert_eq!(code(io::ErrorKind::NotFound), "folder_missing");
    assert_eq!(code(io::ErrorKind::Other), "other");
    let missing_folder = std::env::temp_dir().join("zenmind-no-such-folder").join("map.zenmind");
    assert_eq!(SaveError::from(write_atomic(&missing_folder, b"x").unwrap_err()).code, "folder_missing");
  }

  #[test]
  fn decodes_encode_uri_component() {
    assert_eq!(
      percent_decode("%2Fhome%2Fme%2FMy%20Map%20%C3%A9.zenmind").as_deref(),
      Some("/home/me/My Map é.zenmind")
    );
    assert_eq!(percent_decode("%ZZ"), None);
    assert_eq!(percent_decode("%2"), None);
  }
}
