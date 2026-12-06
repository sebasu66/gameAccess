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

/// While the edge or corner is dragged, brings the window's rectangle (left, top, right, bottom) back inside the shapes
/// the interface is drawn for (3:2 to 3.8:1). The edge being dragged gives way, so the window never takes a shape the
/// rules would have to hide behind bands (Seba, 2026-12-04). `edge` is the WMSZ_* value of WM_SIZING.
fn keep_shape(edge: u32, (left, top, right, bottom): (i32, i32, i32, i32)) -> (i32, i32, i32, i32) {
    let (w, h) = (f64::from(right - left), f64::from(bottom - top));
    if w <= 0.0 || h <= 0.0 { return (left, top, right, bottom); }
    let shape = w / h;
    if (NARROWEST..=WIDEST).contains(&shape) { return (left, top, right, bottom); }
    let target = shape.clamp(NARROWEST, WIDEST);
    let (mut l, mut t, mut r, mut b) = (left, top, right, bottom);
    // Dragging a side edge: the height follows. Dragging the top or bottom: the width follows. A corner: the height follows.
    let by_width = matches!(edge, 1 | 2 | 4 | 5 | 7 | 8);
    if by_width {
        let height = (w / target).round() as i32;
        if matches!(edge, 3 | 4 | 5) { t = bottom - height; } else { b = top + height; }
    } else {
        let width = (h * target).round() as i32;
        if matches!(edge, 1 | 4 | 7) { l = right - width; } else { r = left + width; }
    }
    (l, t, r, b)
}

#[cfg(windows)]
unsafe extern "system" fn shape_proc(hwnd: windows::Win32::Foundation::HWND, message: u32, wparam: windows::Win32::Foundation::WPARAM, lparam: windows::Win32::Foundation::LPARAM, _id: usize, _data: usize) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::UI::{Shell::DefSubclassProc, WindowsAndMessaging::WM_SIZING};
    if message == WM_SIZING && lparam.0 != 0 {
        let rect = &mut *(lparam.0 as *mut windows::Win32::Foundation::RECT);
        let (l, t, r, b) = keep_shape(wparam.0 as u32, (rect.left, rect.top, rect.right, rect.bottom));
        rect.left = l; rect.top = t; rect.right = r; rect.bottom = b;
    }
    DefSubclassProc(hwnd, message, wparam, lparam)
}

/// Makes dragging the window's edges respect the shapes above. Snapping and maximizing skip the resize handles, so
/// `apply` still keeps the view inside them for those.
pub fn lock_shape<R: Runtime>(window: &Window<R>) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        unsafe { let _ = windows::Win32::UI::Shell::SetWindowSubclass(hwnd, Some(shape_proc), 0x6761, 0); }
    }
    #[cfg(not(windows))]
    let _ = window;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dragging_keeps_the_window_inside_the_shapes() {
        // Too square by dragging the right edge: the height gives way (bottom edge moves).
        assert_eq!(keep_shape(2, (0, 0, 1000, 1000)), (0, 0, 1000, 667));
        // Too square by dragging the bottom edge: the width grows.
        assert_eq!(keep_shape(6, (0, 0, 1000, 1000)), (0, 0, 1500, 1000));
        // Inside the shapes nothing moves.
        assert_eq!(keep_shape(8, (0, 0, 1600, 900)), (0, 0, 1600, 900));
    }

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
