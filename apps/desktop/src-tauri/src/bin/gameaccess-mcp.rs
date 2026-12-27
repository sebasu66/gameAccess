//! What an AI app starts to talk to Game Access (mcp_clients.rs writes it in their settings): a small program without a
//! window that only relays between its stdin/stdout and the open app. It has its own name on purpose: while it was the
//! app itself (`--mcp-stdio`), other programs saw `gameaccess-desktop.exe` running and took Game Access to be open.
//! The installer stops it before replacing it.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../mcp_bridge.rs"]
mod mcp_bridge;

fn main() {
    mcp_bridge::run_stdio_bridge();
}
