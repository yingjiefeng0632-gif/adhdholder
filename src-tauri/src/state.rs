use rusqlite::Connection;
use std::sync::{Arc, Mutex};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

#[derive(Clone)]
pub struct AppState {
    pub focus: Arc<Mutex<Option<(String, String)>>>,
    pub db: Arc<Mutex<Option<Connection>>>,
    pub last_input_at: Arc<Mutex<Instant>>,
    pub burst_count: Arc<Mutex<u32>>,
    pub burst_window_start: Arc<Mutex<Instant>>,
}

impl AppState {
    pub fn new(db_conn: Connection) -> Self {
        let now = Instant::now();
        Self {
            focus: Arc::new(Mutex::new(None)),
            db: Arc::new(Mutex::new(Some(db_conn))),
            last_input_at: Arc::new(Mutex::new(now)),
            burst_count: Arc::new(Mutex::new(0)),
            burst_window_start: Arc::new(Mutex::new(now)),
        }
    }
}

#[derive(Clone, serde::Serialize)]
pub struct ActivitySignal {
    pub idle_seconds: f64,
    pub burst_rate: f64,
    pub last_input_at: i64,
}

impl AppState {
    pub fn compute_signal(&self) -> ActivitySignal {
        // ⚠️ 使用 Instant::elapsed() 计算时间差，永远不会因系统时间回拨崩溃
        let last_input = *self.last_input_at.lock().unwrap_or_else(|e| e.into_inner());
        let idle_seconds = last_input.elapsed().as_secs_f64();

        let burst_window = *self.burst_window_start.lock().unwrap_or_else(|e| e.into_inner());
        let elapsed_secs = burst_window.elapsed().as_secs_f64();

        let count = *self.burst_count.lock().unwrap_or_else(|e| e.into_inner());
        let burst_rate = if elapsed_secs > 0.0 {
            (count as f64) / (elapsed_secs / 10.0)
        } else {
            0.0
        };

        // last_input_at 仅作参考，用 SystemTime::now() 取当前时间戳
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);

        ActivitySignal {
            idle_seconds,
            burst_rate,
            last_input_at: ts,
        }
    }

    pub fn reset_burst_window(&self) {
        let now = Instant::now();
        *self.burst_window_start.lock().unwrap_or_else(|e| e.into_inner()) = now;
        *self.burst_count.lock().unwrap_or_else(|e| e.into_inner()) = 0;
    }

    pub fn on_input_event(&self) {
        // 使用 Instant::now()，不受系统时间调整影响
        *self.last_input_at.lock().unwrap_or_else(|e| e.into_inner()) = Instant::now();
        *self.burst_count.lock().unwrap_or_else(|e| e.into_inner()) += 1;
    }
}
