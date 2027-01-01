mod cli_args;
mod commands;
mod macos_window;
mod menu;

use cli_args::{handle_second_instance, parse_cli_paths, take_pending_cli_paths, PendingCliPaths};

use commands::dir_watch_commands::{sync_current_dir_watches, DirWatchHandle};
use commands::archive_commands::{compress_files, extract_archive, list_archive};
use commands::vfs_commands::{execute_vfs_operation, get_vfs_capabilities, list_vfs, plan_vfs_operation};
use commands::bookmark_commands::{
    export_bookmarks, import_bookmarks, load_bookmarks, save_bookmarks, validate_bookmark_path,
};
use commands::config_commands::{load_config, reset_config, save_config};
use commands::drive_commands::list_drives;
use commands::file_ops::{
    cancel_op, copy_files, create_dir, delete_files, move_files, rename_file, resolve_conflict,
    restore_from_trash, CancelRegistry, ConflictWaiter,
};
use commands::fs_commands::{get_home_dir, list_dir};
use commands::remote_commands::{
    connect_remote, disconnect_remote, list_remote_dir, remote_download, remote_upload,
    RemoteSessionStore,
};
use commands::rename_commands::{
    execute_rename, preview_rename, undo_last_rename, RenameUndoStore,
};
use commands::search_commands::{cancel_search, search_files, SearchCancelRegistry};
use commands::shell_commands::{execute_command, kill_process, open_terminal, ProcessTable};
use commands::sync_commands::{compare_directories, compare_files, sync_directories};
use commands::user_commands::{load_user_commands, save_user_commands};
use commands::viewer_commands::{
    get_file_metadata, open_with_default, read_file_hex, read_file_text,
};
use goofy_core_ops::OpStrategyRegistry;
use menu::{build_app_menu, emit_menu_action_if_known, install_file_op_global_shortcuts};
use std::path::Path;
use std::sync::Mutex;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            handle_second_instance(app, args, cwd);
        }));

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder
            .plugin(tauri_plugin_process::init())
            .plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let menu = build_app_menu(app.handle())?;
            app.set_menu(menu)?;

            app.on_menu_event(|app, event| {
                emit_menu_action_if_known(app, event.id().0.as_str());
            });

            if let Err(err) = install_file_op_global_shortcuts(app.handle()) {
                log::warn!("F7/F8 全局快捷键注册失败: {err}");
            }

            macos_window::configure_main_window_title_bar(app);

            app.manage(DirWatchHandle::spawn(app.handle().clone()));

            let cwd = std::env::current_dir().unwrap_or_default();
            let startup_paths =
                parse_cli_paths(&std::env::args().collect::<Vec<_>>(), Path::new(&cwd));
            if let Some(state) = app.try_state::<PendingCliPaths>() {
                if let Ok(mut pending) = state.0.lock() {
                    *pending = startup_paths;
                }
            }

            Ok(())
        })
        .manage(CancelRegistry::new())
        .manage(ConflictWaiter::new())
        .manage(OpStrategyRegistry::new())
        .manage(SearchCancelRegistry::new())
        .manage(ProcessTable::new())
        .manage(RenameUndoStore::new())
        .manage(RemoteSessionStore::new())
        .manage(PendingCliPaths(Mutex::new(Vec::new())))
        .invoke_handler(tauri::generate_handler![
            list_dir,
            list_drives,
            get_home_dir,
            copy_files,
            move_files,
            delete_files,
            rename_file,
            create_dir,
            restore_from_trash,
            cancel_op,
            resolve_conflict,
            load_user_commands,
            save_user_commands,
            search_files,
            cancel_search,
            execute_command,
            kill_process,
            open_terminal,
            load_bookmarks,
            save_bookmarks,
            validate_bookmark_path,
            export_bookmarks,
            import_bookmarks,
            read_file_text,
            read_file_hex,
            get_file_metadata,
            open_with_default,
            list_archive,
            extract_archive,
            compress_files,
            list_vfs,
            get_vfs_capabilities,
            plan_vfs_operation,
            execute_vfs_operation,
            preview_rename,
            execute_rename,
            undo_last_rename,
            load_config,
            save_config,
            reset_config,
            compare_directories,
            sync_directories,
            compare_files,
            connect_remote,
            disconnect_remote,
            list_remote_dir,
            remote_upload,
            remote_download,
            take_pending_cli_paths,
            sync_current_dir_watches,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
