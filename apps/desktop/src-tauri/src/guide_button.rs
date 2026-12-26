//! What the app (steam_guide.rs) and the controller's watcher (bin/gameaccess-mando.rs) both need to read the Xbox
//! (Guide) button. It is compiled into the two programs, so it depends on nothing else of the app.

/// Held by Game Access while it runs: the watcher leaves the button to it. A name of its own, not the process list,
/// so the `--mcp-stdio` bridges (the same program) do not count as the app being open.
pub const APP_MUTEX: &str = "Local\\GameAccessOpen\0";
/// The watcher's program, installed next to the app.
pub const WATCHER_EXE: &str = "gameaccess-mando.exe";
pub const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
pub const RUN_VALUE: &str = "GameAccessGuideButton";

/// A running game's id in `reg query` output: the last word of the RunningAppID line, in hexadecimal; 0 is no game.
pub fn running_app(output: &str) -> bool {
    output.lines().find(|line| line.contains("RunningAppID")).and_then(|line| line.split_whitespace().last()).and_then(|value| u32::from_str_radix(value.trim_start_matches("0x"), 16).ok()).is_some_and(|id| id != 0)
}

#[cfg(windows)]
pub fn quiet_reg(args: &[&str]) -> Option<std::process::Output> {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("reg.exe").args(args).creation_flags(0x0800_0000).output().ok()
}

#[cfg(windows)]
pub fn steam_game_running() -> bool {
    quiet_reg(&["query", r"HKCU\Software\Valve\Steam\ActiveProcess", "/v", "RunningAppID"]).is_some_and(|output| running_app(&String::from_utf8_lossy(&output.stdout)))
}
#[cfg(not(windows))]
pub fn steam_game_running() -> bool { false }

/// The player keeps the button working with the app closed: the sign-in entry is there.
#[cfg(windows)]
pub fn resident_on() -> bool { quiet_reg(&["query", RUN_KEY, "/v", RUN_VALUE]).is_some_and(|output| output.status.success()) }

#[cfg(windows)]
mod xinput {
    #[repr(C)]
    #[derive(Default)]
    pub struct Gamepad { pub buttons: u16, left_trigger: u8, right_trigger: u8, thumb_lx: i16, thumb_ly: i16, thumb_rx: i16, thumb_ry: i16 }
    #[repr(C)]
    #[derive(Default)]
    pub struct State { packet_number: u32, pub gamepad: Gamepad }
    pub const GUIDE: u16 = 0x0400;
    #[link(name = "xinput1_4", kind = "raw-dylib")]
    extern "system" {
        #[link_ordinal(100)]
        pub fn XInputGetStateEx(user_index: u32, state: *mut State) -> u32;
    }
}

/// None: no controller in that slot.
#[cfg(windows)]
pub fn guide_pressed(slot: u32) -> Option<bool> {
    let mut state = xinput::State::default();
    (unsafe { xinput::XInputGetStateEx(slot, &mut state) } == 0).then_some(state.gamepad.buttons & xinput::GUIDE != 0)
}
