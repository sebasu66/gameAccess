//! The controller's Xbox button with Game Access closed (steam_guide.rs): a small program without a window that only
//! reads the button and starts the app with `--big-picture`. It has its own name on purpose: while it was the app
//! itself (`--guide-watch`), other programs saw `gameaccess-desktop.exe` running and took Game Access to be open.
//!
//! Started at sign-in (HKCU Run) and by the app when it closes. It leaves as soon as the app is open (the app reads
//! the button then), or on a press once the choice is off. The installer stops it before replacing it.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
#[allow(dead_code)]
#[path = "../guide_button.rs"]
mod guide_button;

#[cfg(windows)]
mod watch {
    use super::guide_button::{guide_pressed, resident_on, steam_game_running, APP_MUTEX};
    use std::ffi::c_void;
    use std::time::{Duration, Instant};

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(attributes: *const c_void, owner: i32, name: *const u16) -> *mut c_void;
        fn OpenMutexW(access: u32, inherit: i32, name: *const u16) -> *mut c_void;
        fn CloseHandle(handle: *mut c_void) -> i32;
        fn GetLastError() -> u32;
    }
    const ERROR_ACCESS_DENIED: u32 = 5;
    const ERROR_ALREADY_EXISTS: u32 = 183;
    const SYNCHRONIZE: u32 = 0x0010_0000;

    fn wide(text: &str) -> Vec<u16> { text.encode_utf16().collect() }

    /// One watcher per Windows session; the mutex lives as long as the process.
    fn first_watcher() -> bool {
        let name = wide("Local\\GameAccessGuideWatch\0");
        let mutex = unsafe { CreateMutexW(std::ptr::null(), 0, name.as_ptr()) };
        !mutex.is_null() && unsafe { GetLastError() } != ERROR_ALREADY_EXISTS
    }

    /// The handle is closed at once: keeping it would keep the app's mutex alive after the app.
    fn app_open() -> bool {
        let name = wide(APP_MUTEX);
        let mutex = unsafe { OpenMutexW(SYNCHRONIZE, 0, name.as_ptr()) };
        if mutex.is_null() { return unsafe { GetLastError() } == ERROR_ACCESS_DENIED; }
        unsafe { CloseHandle(mutex) };
        true
    }

    pub fn run() {
        if !first_watcher() { return; }
        let Ok(watcher) = std::env::current_exe() else { return };
        let app = watcher.with_file_name("gameaccess-desktop.exe");
        let mut held = [false; 4];
        // Born while the app is closing (hand_over_to_watcher): gives it time to leave before looking.
        for _ in 0..40 {
            if !app_open() { break; }
            std::thread::sleep(Duration::from_millis(250));
        }
        let mut looked = Instant::now();
        loop {
            if looked.elapsed() >= Duration::from_secs(2) {
                looked = Instant::now();
                if app_open() { return; }
            }
            let mut connected = false;
            for slot in 0..4usize {
                let Some(pressed) = guide_pressed(slot as u32) else { held[slot] = false; continue };
                connected = true;
                if pressed && !held[slot] && !app_open() && !steam_game_running() {
                    if !resident_on() { return; }
                    let _ = std::process::Command::new(&app).arg("--big-picture").spawn();
                }
                held[slot] = pressed;
            }
            std::thread::sleep(Duration::from_millis(if connected { 60 } else { 1500 }));
        }
    }
}

fn main() {
    #[cfg(windows)]
    watch::run();
}
