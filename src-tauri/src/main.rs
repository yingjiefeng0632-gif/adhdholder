mod commands;
mod db;
mod input_monitor;
mod state;

use state::AppState;
use tauri::Manager;

fn main() {
    let db_conn = db::init_db().expect("Failed to initialize database");
    let app_state = AppState::new(db_conn);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::set_focus,
            commands::unset_focus,
            commands::record_episode_cmd,
            commands::get_episodes_cmd,
            commands::update_preference,
            commands::get_preference,
            commands::get_current_focus,
            commands::file_exists,
            commands::read_audio_as_data_url,
        ])
        .setup(|app| {
            let app_handle = app.handle().clone();
            let app_state_ref = app.state::<AppState>();

            let shared_state = AppState {
                focus: std::sync::Arc::clone(&app_state_ref.focus),
                db: std::sync::Arc::clone(&app_state_ref.db),
                last_input_at: std::sync::Arc::clone(&app_state_ref.last_input_at),
                burst_count: std::sync::Arc::clone(&app_state_ref.burst_count),
                burst_window_start: std::sync::Arc::clone(&app_state_ref.burst_window_start),
            };

            input_monitor::start_input_monitor(app_handle, shared_state);

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
