#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod automation;
mod access_activation;
mod admin_key;
#[allow(dead_code)] // OpenRouter apagado: sus comandos están comentados en el registro (ver src/aiFlags.ts)
mod ai_connection;
mod steamgriddb;
mod parental_lock;
mod access_policy;
mod launch_intent;
mod catalog_cache;
mod catalog_genres;
mod source_index;
mod game_lessons;
mod download_lifecycle;
mod game_uninstall;
mod steam_artwork;
mod collection_designs;
mod picture_library;
mod report_videos;

mod activity_log;
mod visual_debug;
mod steam_commands;
mod download_events;
mod access_commands;
mod dev_activation;
mod launcher_runtime;
mod digital_commands;
mod execution_profiles;
mod plugin_registry;
mod plugin_install;
mod script_plugins;
mod app_update;
mod download_queue;
mod game_controllers;
mod game_focus;
mod webview_rest;
mod window_fit;
mod window_rules;
mod process_control;
mod kid_mode;
mod windows_account;
mod app_shortcuts;
mod antivirus;
mod steam_guide;
mod guide_button;
mod mcp_bridge;
mod mcp_server;
mod mcp_clients;

use std::{env, sync::Mutex};

/// Window events around a game, in the activity log (area WINDOW), to find what freezes the view when a game ends. Repeats within 200 ms are dropped.
fn window_trace<R: tauri::Runtime>(window: &tauri::Window<R>, what: &str) {
    use std::sync::Mutex;
    static LAST: Mutex<Option<(String, std::time::Instant)>> = Mutex::new(None);
    if window.label() != "main" { return; }
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((text, at)) = last.as_ref() { if text == what && at.elapsed().as_millis() < 200 { return; } }
    *last = Some((what.to_string(), std::time::Instant::now()));
    let state = format!("{what}; minimized={} game_running={}", window.is_minimized().unwrap_or(false), webview_rest::game_running());
    let _ = activity_log::append_narration_lines(vec![state], "WINDOW".into(), "INFO".into());
}

fn main() {
    // An AI app set up before gameaccess-mcp.exe existed, or a manual that says so (mcp_bridge.rs): only relays.
    if env::args().any(|arg| arg == "--mcp-stdio") { mcp_bridge::run_stdio_bridge(); return; }
    // The child's desktop (kid_mode.rs): this process only watches the real app.
    if kid_mode::run_shell_if_requested() { return; }
    // An earlier version's sign-in entry for the controller's button: hands over to gameaccess-mando.exe.
    if steam_guide::run_watcher_if_requested() { return; }
    launcher_runtime::configure_launcher_data();
    // Opened from a game's desktop link (it shows the game's icon), the taskbar took that icon for Game Access. With its
    // own identity, the same one the installer's shortcuts carry, Windows keeps showing Game Access.
    #[cfg(windows)]
    unsafe { let _ = windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID(windows::core::w!("com.gameaccess.desktop")); }
    app_update::run_self_test_if_requested();
    let _plugin_guard = plugin_registry::plugin_shutdown_guard();
    let visual_debug_dir = visual_debug::visual_debug_session_dir();
    let automation_state = automation::AutomationState::from_process();
    // A test instance (tools/gameaccess-mcp, debug builds only) runs beside the installed app with its own data,
    // so it must not take over what belongs to the installed one: the single instance, gameaccess:// and updates.
    let test_instance = cfg!(debug_assertions) && env::var_os("GAMEACCESS_TEST_INSTANCE").is_some();
    if !test_instance { steam_guide::mark_app_open(); }
    let builder = tauri::Builder::default();
    let builder = if test_instance { builder } else {
        builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            use tauri::{Emitter,Manager};
            launch_intent::receive(&args);
            plugin_install::receive(&args);
            mcp_server::receive_link(&args);
            if let Some(window) = app.get_webview_window("main") { let _=window.unminimize(); let _=window.show(); let _=window.set_focus(); }
            // The page may be suspended while a game runs: wake it before asking it to launch.
            webview_rest::wake(app);
            let _=app.emit("gameaccess:launch-request",());
        }))
    };
    builder
        // Releases from main update themselves: the app checks GitHub's latest.json and installs signed builds only.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        // Rests while minimized, or while a game runs and Game Access does not have the focus (webview_rest.rs).
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::Focused(focused) => {
                webview_rest::reconcile(window, Some(*focused));
                // Back from a game that changed the resolution: a maximized window fills its screen again (window_fit.rs).
                if *focused { window_fit::refit(window); }
            }
            // The view keeps to the window rules after every resize or change of scale (window_rules.rs).
            tauri::WindowEvent::Resized(size) => { window_trace(window, &format!("resized={}x{}", size.width, size.height)); webview_rest::reconcile(window, None); window_rules::apply(window); }
            tauri::WindowEvent::ScaleFactorChanged { .. } => window_rules::apply(window),
            // In a child's account closing Game Access (Alt+F4 too) signs the child out (kid_mode.rs).
            tauri::WindowEvent::CloseRequested { .. } if kid_mode::kid_account().is_some() => kid_mode::sign_out(),
            // Closing the main window closes Game Access, even with another window still open (the hidden Co-Optimus
            // lookup, the AI steps): otherwise the process stayed and a second start found it holding the single instance.
            tauri::WindowEvent::Destroyed if window.label() == "main" => { use tauri::Manager; window.app_handle().exit(0); }
            _ => {}
        })
        .setup(move |app| {
            let launch_args = env::args().collect::<Vec<_>>();
            launch_intent::receive(&launch_args);
            plugin_install::attach(app.handle().clone());
            { use tauri::Manager; if let Some(main) = app.get_webview_window("main") { window_rules::lock_shape(&main.as_ref().window()); } }
            // The player's own AI, when they turned it on in Settings (mcp_server.rs). Never a test instance's.
            if !test_instance { mcp_server::attach(app.handle().clone()); }
            if !test_instance { plugin_install::register_protocol(); }
            // The AI apps set up before start the bridge's own program from now on (mcp_clients.rs).
            if !test_instance && kid_mode::kid_account().is_none() { std::thread::spawn(mcp_clients::point_at_bridge); }
            plugin_install::receive(&launch_args);
            mcp_server::receive_link(&launch_args);
            access_commands::start_access_watchdog(app.handle().clone());
            // A child's account: what Steam starts outside the child's games is closed (kid_mode.rs).
            kid_mode::start_guard(app.handle().clone());
            // A child's account cannot install updates or plugins: the adult's Game Access does.
            if kid_mode::kid_account().is_none() {
                plugin_registry::start_registered_plugins();
                script_plugins::start(app.handle().clone());
                if !test_instance { app_update::start_watchdog(app.handle().clone()); }
            }
            Ok(())
        })
        .manage(automation_state)
        .manage(visual_debug::VisualDebugState {
            session_dir: Mutex::new(visual_debug_dir),
        })
        .invoke_handler(tauri::generate_handler![
            plugin_registry::get_registered_plugins,
            plugin_registry::uninstall_plugin,
            plugin_registry::set_plugin_enabled,
            script_plugins::script_sources,
            script_plugins::script_resolve,
            script_plugins::script_plugin_forms,
            script_plugins::script_plugin_set,
            script_plugins::script_plugin_refresh,
            app_update::app_frontend_alive,
            game_controllers::game_controllers_connected,
            steam_guide::steam_guide_state,
            steam_guide::steam_guide_release,
            steam_guide::steam_guide_restart,
            steam_guide::steam_guide_default,
            steam_guide::steam_guide_opened_by_button,
            steam_guide::steam_guide_restore,
            steam_guide::steam_guide_listen,
            game_focus::game_focus_watch,
            window_fit::window_toggle_maximize,
            window_fit::window_set_big_screen,
            process_control::folder_lockers,
            process_control::close_explorer_windows,
            download_queue::download_queue_request,
            access_commands::activation_installation_id,
            admin_key::admin_key_state,
            steamgriddb::steamgrid_state,
            steamgriddb::steamgrid_save_key,
            steamgriddb::steamgrid_forget,
            steamgriddb::steamgrid_art,
            steamgriddb::steamgrid_list,
            // OpenRouter apagado (Seba, 2026-12-05; src/aiFlags.ts): la única IA por ahora es el MCP. Para volver, descomentar estas líneas
            // y poner OPENROUTER_ENABLED = true.
            // ai_connection::ai_state,
            // ai_connection::ai_save_key,
            // ai_connection::ai_disconnect,
            // ai_connection::ai_oauth_connect,
            // ai_connection::ai_oauth_cancel,
            // ai_connection::ai_set_model,
            // ai_connection::ai_models,
            // ai_connection::ai_test,
            // ai_connection::ai_chat_json,
            // ai_connection::ai_guide_open,
            // ai_connection::ai_open_keys_in_browser,
            admin_key::admin_key_check,
            admin_key::admin_key_set,
            admin_key::admin_key_clear,
            admin_key::admin_key_word,
            parental_lock::parental_state,
            parental_lock::parental_save,
            parental_lock::parental_check,
            access_commands::activation_check_access,
            access_commands::create_game_shortcut,
            access_commands::repair_game_shortcuts,
            launch_intent::take_launch_request,
            access_commands::activation_read_session,
            access_commands::activation_read_key,
            dev_activation::read_dev_activation_key,
            access_commands::activation_save_session,
            access_commands::activation_clear_session,
            catalog_cache::catalog_cache_sync,
            catalog_cache::catalog_prepare,
            catalog_cache::catalog_cache_read,
            catalog_cache::catalog_cache_read_names,
            catalog_cache::catalog_cache_upsert_game,
            catalog_cache::catalog_cache_read_detail,
            catalog_cache::catalog_cache_store_detail,
            catalog_cache::catalog_cache_query,
            catalog_cache::catalog_cache_get_facets,
            source_index::catalog_sources_apply,
            source_index::catalog_sources_remove_plugin,
            game_lessons::game_lessons_revision,
            game_lessons::game_lessons_apply,
            game_lessons::game_lessons_add_mine,
            game_lessons::game_lessons_query,
            automation::automation_config,
            automation::capture_automation_screenshot,
            automation::finish_automation,
            activity_log::narration_log_path,
            execution_profiles::save_execution_profile,
            execution_profiles::read_execution_profile,
            activity_log::read_activity_console,
            execution_profiles::query_cooptimus,
            execution_profiles::open_web_page,
            activity_log::append_narration_log,
            activity_log::append_narration_log_batch,
            steam_commands::steam_installed,
            steam_commands::runtime_prerequisites,
            steam_commands::open_steam_client,
            steam_commands::open_steam_install,
            steam_commands::open_steam_run,
            steam_commands::open_steam_store,
            steam_commands::open_game_install_folder,
            game_uninstall::uninstall_game,
            // Freeze/thaw commands are intentionally not registered while the feature is disabled.
            steam_commands::steam_download_status,
            steam_commands::steam_download_metrics,
            steam_commands::installed_app_ids,
            steam_commands::steam_store_metadata,
            steam_commands::steam_metadata_worker_start,
            steam_commands::steam_metadata_worker_poll,
            steam_commands::steam_metadata_catalog_cache,
            steam_artwork::steam_library_cover,
            steam_artwork::steam_game_icons,
            steam_artwork::steam_featured_app_ids,
            steam_artwork::own_cover_picture,
            collection_designs::collection_design_list,
            collection_designs::collection_design_read,
            collection_designs::collection_design_write,
            collection_designs::collection_design_delete,
            collection_designs::collection_asset_list,
            collection_designs::collection_asset_save,
            collection_designs::collection_asset_read,
            collection_designs::collection_asset_delete,
            picture_library::collection_library,
            picture_library::read_picture,
            report_videos::report_video_import,
            report_videos::report_videos_prune,
            steam_commands::machine_profile,
            download_events::register_download_job,
            download_events::record_download_completion,
            download_events::pending_download_completions,
            download_events::acknowledge_download_completion,
            download_events::cancel_download_lifecycle,
            visual_debug::visual_debug_config,
            visual_debug::capture_visual_debug,
            visual_debug::finish_visual_debug,
            visual_debug::set_visual_debug_viewport,
            digital_commands::run_digital_process,
            digital_commands::freeze_progress,
            digital_commands::launch_progress,
            digital_commands::freeze_signal,
            digital_commands::import_scan_progress,
            digital_commands::import_scan_stop,
            digital_commands::query_digital_options,
            kid_mode::kid_session,
            kid_mode::kid_play,
            kid_mode::kid_sign_out,
            kid_mode::kid_family,
            kid_mode::kid_live,
            kid_mode::kid_control,
            kid_mode::kid_plus_set,
            kid_mode::kid_apply,
            kid_mode::kid_remove,
            kid_mode::kid_stop_playing,
            kid_mode::kid_game_open,
            windows_account::windows_account_protected,
            app_shortcuts::shortcuts_list,
            app_shortcuts::shortcut_add,
            app_shortcuts::shortcut_remove,
            app_shortcuts::shortcut_open,
            antivirus::antivirus_probe,
            antivirus::antivirus_add_exclusions,
            antivirus::antivirus_open_settings,
            mcp_server::mcp_state,
            mcp_server::mcp_set_enabled,
            mcp_server::mcp_set_confirm,
            mcp_server::mcp_set_developer,
            mcp_server::mcp_screenshot,
            mcp_server::mcp_forget_ai,
            mcp_server::mcp_bridge_ready,
            mcp_server::mcp_show_window,
            mcp_server::mcp_reply,
            mcp_server::mcp_online_identity,
            mcp_server::mcp_online_renew,
            mcp_server::mcp_online_take_link,
            mcp_clients::mcp_clients,
            mcp_clients::mcp_client_setup
        ])
        .build(tauri::generate_context!())
        .expect("error while running gameAccess")
        // Tauri ends the process right after its loop, so what must stop is stopped here, not after `run`.
        .run(move |_app, event| if let tauri::RunEvent::Exit = event {
            // The Download Manager stops its workers without deleting anything; they resume when the app opens again.
            download_queue::shutdown();
            plugin_registry::stop_all_plugins();
            // El botón Guía queda en manos del vigía, que mientras la aplicación estaba abierta no corría (steam_guide.rs).
            if !test_instance { steam_guide::hand_over_to_watcher(); }
        });
}
