use crate::db::{record_episode, get_episodes, set_preference};
use crate::state::AppState;
use tauri::State;

#[derive(serde::Serialize, serde::Deserialize)]
pub struct SetFocusArgs {
    pub task_id: String,
    pub submodule_id: String,
}

#[tauri::command]
pub fn set_focus(state: State<'_, AppState>, args: SetFocusArgs) -> Result<(), String> {
    let task_id = args.task_id;
    let submodule_id = args.submodule_id;
    *state.focus.lock().unwrap() = Some((task_id.clone(), submodule_id.clone()));
    *state.last_input_at.lock().unwrap() = std::time::Instant::now();

    let db_guard = state.db.lock().unwrap();
    if let Some(ref conn) = *db_guard {
        let ep_payload = serde_json::json!({ "taskId": task_id, "submoduleId": submodule_id }).to_string();
        let _ = record_episode(conn, "anchor", &ep_payload);
    }

    Ok(())
}

#[tauri::command]
pub fn unset_focus(state: State<'_, AppState>) -> Result<(), String> {
    *state.focus.lock().unwrap() = None;
    *state.last_input_at.lock().unwrap() = std::time::Instant::now();

    let db_guard = state.db.lock().unwrap();
    if let Some(ref conn) = *db_guard {
        let _ = record_episode(conn, "snooze", "{}");
    }

    Ok(())
}

#[tauri::command]
pub fn record_episode_cmd(state: State<'_, AppState>, ep_type: String, payload: String) -> Result<i64, String> {
    let db_guard = state.db.lock().unwrap();
    if let Some(ref conn) = *db_guard {
        record_episode(conn, &ep_type, &payload)
            .map_err(|e| e.to_string())
    } else {
        Err("数据库未初始化".into())
    }
}

#[tauri::command]
pub fn get_episodes_cmd(state: State<'_, AppState>, limit: i64) -> Result<Vec<(i64, String, String)>, String> {
    let db_guard = state.db.lock().unwrap();
    if let Some(ref conn) = *db_guard {
        get_episodes(conn, limit).map_err(|e| e.to_string())
    } else {
        Ok(vec![])
    }
}

#[tauri::command]
pub fn update_preference(state: State<'_, AppState>, key: String, value: String) -> Result<(), String> {
    let db_guard = state.db.lock().unwrap();
    if let Some(ref conn) = *db_guard {
        set_preference(conn, &key, &value).map_err(|e| e.to_string())
    } else {
        Err("数据库未初始化".into())
    }
}

#[tauri::command]
pub fn get_preference(state: State<'_, AppState>, key: String) -> Result<Option<String>, String> {
    let db_guard = state.db.lock().unwrap();
    if let Some(ref conn) = *db_guard {
        crate::db::get_preference(conn, &key).map_err(|e| e.to_string())
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn get_current_focus(state: State<'_, AppState>) -> Result<Option<(String, String)>, String> {
    Ok(state.focus.lock().unwrap().clone())
}

#[tauri::command]
pub fn file_exists(path: String) -> bool {
    std::path::Path::new(&path).exists()
}

/// 读取音频文件并返回 data URL（绕过 asset 协议的跨域限制）
#[tauri::command]
pub fn read_audio_as_data_url(path: String) -> Result<String, String> {
    let data = std::fs::read(&path).map_err(|e| format!("读取音频文件失败: {}", e))?;

    let ext = std::path::Path::new(&path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let mime = match ext.as_str() {
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "flac" => "audio/flac",
        "aac" => "audio/aac",
        "m4a" => "audio/mp4",
        "wma" => "audio/x-ms-wma",
        _ => "application/octet-stream",
    };

    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&data);
    Ok(format!("data:{};base64,{}", mime, b64))
}
