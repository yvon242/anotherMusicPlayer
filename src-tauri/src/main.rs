#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod library;
mod output;
mod playlist;

use library::{Cover, ScanResult};
use playlist::PlaylistEntry;
use std::{collections::HashSet, path::PathBuf};
use tauri::{ipc::Response, AppHandle, Manager};
use tauri_plugin_window_state::StateFlags;

/// Développe fichiers, dossiers et playlists en une liste de pistes, et
/// autorise la webview à lire (uniquement) les dossiers concernés.
#[tauri::command]
async fn scan_paths(app: AppHandle, paths: Vec<PathBuf>) -> Result<ScanResult, String> {
    let result = tauri::async_runtime::spawn_blocking(move || library::scan(&paths))
        .await
        .map_err(|e| e.to_string())?;
    let folders: HashSet<_> = result.tracks.iter().filter_map(|t| t.path.parent()).collect();
    let scope = app.asset_protocol_scope();
    for folder in folders {
        scope.allow_directory(folder, false).map_err(|e| e.to_string())?;
    }
    Ok(result)
}

/// Octets de la pochette ; réponse vide s'il n'y en a pas.
#[tauri::command]
async fn get_cover(path: PathBuf) -> Response {
    let cover: Option<Cover> =
        tauri::async_runtime::spawn_blocking(move || library::cover(&path)).await.ok().flatten();
    Response::new(cover.unwrap_or_default())
}

#[tauri::command]
async fn save_playlist(path: PathBuf, entries: Vec<PlaylistEntry>) -> Result<(), String> {
    std::fs::write(&path, playlist::to_m3u8(&entries, path.parent())).map_err(|e| e.to_string())
}

#[tauri::command]
async fn output_device() -> Option<output::OutputDevice> {
    tauri::async_runtime::spawn_blocking(output::default_device).await.ok().flatten()
}

/// À appeler avant de lister les sorties audio (voir `output::allow_device_names`).
#[tauri::command]
async fn allow_device_names(window: tauri::WebviewWindow) -> Result<(), String> {
    output::allow_device_names(&window).await
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // Retrouve position et taille ; ignorées si l'écran n'est plus branché.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::POSITION | StateFlags::SIZE)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            scan_paths,
            get_cover,
            save_playlist,
            output_device,
            allow_device_names
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
