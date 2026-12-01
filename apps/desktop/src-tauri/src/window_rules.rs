//! The window rules (vault/Distribución de pantallas.md, Seba 2026-11-30): Game Access is laid out like a game, for a
//! range of window shapes and a smallest canvas, instead of rearranging itself for any window.
//!
//! - The window cannot be made smaller than 1200 × 660 (tauri.conf.json).
//! - Shapes from 3:2 to 3.8:1 are used whole (16:10 to 32:9, with the taskbar's bite out of them). A taller or wider
//!   window (half a screen, a vertical monitor) keeps the interface inside the nearest of those, centred, and the rest
//!   shows the window's own background.
//! - With less than 1280 × 720 for the interface it shrinks as a whole instead of rearranging.
//!
//! Windows has no setting for a window's shape, and snapping and maximizing skip the resize handles, so the view inside
//! the window is placed after every resize.

use tauri::{Manager, Runtime, Window};

const CANVAS: (f64, f64) = (1280.0, 720.0);
const NARROWEST: f64 = 3.0 / 2.0;
const WIDEST: f64 = 3.8;

/// Where the interface goes inside the window (physical pixels) and how much it shrinks.
#[derive(Clone, Copy, Debug, PartialEq)]
struct View { x: i32, y: i32, width: i32, height: i32, zoom: f64 }

fn view(width: u32, height: u32, scale: f64) -> View {
    let (w, h) = (f64::from(width), f64::from(height));
    let shape = w / h;
    let (used_w, used_h) = if shape < NARROWEST { (w, (w / NARROWEST).round()) }
        else if shape > WIDEST { ((h * WIDEST).round(), h) }
        else { (w, h) };
    let zoom = (used_w / scale / CANVAS.0).min(used_h / scale / CANVAS.1).min(1.0);
    View { x: ((w - used_w) / 2.0) as i32, y: ((h - used_h) / 2.0) as i32, width: used_w as i32, height: used_h as i32, zoom }
}

/// Places the view of the main window by the rules. Called when it is created, resized or moved to another scale.
pub fn apply<R: Runtime>(window: &Window<R>) {
    if window.label() != "main" || window.is_minimized().unwrap_or(false) { return; }
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else { return };
    if size.width == 0 || size.height == 0 { return; }
    let wanted = view(size.width, size.height, scale);
    let Some(webview) = window.app_handle().get_webview_window("main") else { return };
    #[cfg(windows)]
    let _ = webview.with_webview(move |platform| unsafe {
        let controller = platform.controller();
        let _ = controller.SetBounds(windows::Win32::Foundation::RECT { left: wanted.x, top: wanted.y, right: wanted.x + wanted.width, bottom: wanted.y + wanted.height });
        let _ = controller.SetZoomFactor(wanted.zoom);
    });
    #[cfg(not(windows))]
    let _ = (webview, wanted);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wide_screen_is_used_whole() {
        // A 4K screen at 150 %, maximized under the title bar and the taskbar.
        assert_eq!(view(3840, 2088, 1.5), View { x: 0, y: 0, width: 3840, height: 2088, zoom: 1.0 });
    }

    #[test]
    fn half_a_screen_keeps_the_shape_centred_and_shrinks_to_the_canvas() {
        let half = view(1920, 2088, 1.5);
        assert_eq!((half.x, half.width, half.height, half.y), (0, 1920, 1280, 404));
        assert!((half.zoom - 1.0).abs() < 0.001);
        let small = view(1200, 660, 1.0);
        assert!((small.zoom - 660.0 / 720.0).abs() < 0.001);
    }

    #[test]
    fn wider_than_the_widest_gets_side_bands() {
        let strip = view(4000, 800, 1.0);
        assert_eq!((strip.width, strip.height, strip.x), (3040, 800, 480));
    }
}
