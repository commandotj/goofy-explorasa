//! 原生菜单：id 与前端 `menuActions.ts` 的 MENU_ACTION 保持一致。
//!
//! macOS：根菜单栏只能放 Submenu；**第一个** submenu 并入应用菜单（Goofy）。
//! 文件操作必须出现在 **File** 子菜单（英文标题，系统才稳定显示）+ Goofy 应用菜单内。

use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Wry};

/// 会 emit `menu-action` 的条目 id（Quit 等由系统处理的不在此列）
pub const EMITTED_MENU_IDS: &[&str] = &[
    "new-tab",
    "open",
    "save",
    "create-dir",
    "delete",
    "delete-permanent",
    "reload",
    "toggle-fullscreen",
    "open-settings",
    "remote-connect",
];

pub fn emit_menu_action_if_known(app: &AppHandle<Wry>, action: &str) {
    let canonical = match action {
        "new-tab-app" => "new-tab",
        "open-app" => "open",
        "save-app" => "save",
        "create-dir-app" => "create-dir",
        "delete-app" => "delete",
        "delete-permanent-app" => "delete-permanent",
        other => other,
    };
    if EMITTED_MENU_IDS.contains(&canonical) {
        let _ = app.emit("menu-action", canonical);
    }
}

/// 文件类菜单项（macOS 应用菜单与 File 子菜单各一份，id 相同会冲突，故应用菜单用 `-app` 后缀）
struct FileMenuItems {
    pub new_tab: tauri::menu::MenuItem<Wry>,
    pub open: tauri::menu::MenuItem<Wry>,
    pub save: tauri::menu::MenuItem<Wry>,
    pub mkdir: tauri::menu::MenuItem<Wry>,
    pub delete: tauri::menu::MenuItem<Wry>,
    pub delete_perm: tauri::menu::MenuItem<Wry>,
}

struct FileMenuItemsApp {
    pub new_tab: tauri::menu::MenuItem<Wry>,
    pub open: tauri::menu::MenuItem<Wry>,
    pub save: tauri::menu::MenuItem<Wry>,
    pub mkdir: tauri::menu::MenuItem<Wry>,
    pub delete: tauri::menu::MenuItem<Wry>,
    pub delete_perm: tauri::menu::MenuItem<Wry>,
}

fn build_file_menu_items(app: &AppHandle<Wry>) -> Result<FileMenuItems, tauri::Error> {
    Ok(FileMenuItems {
        new_tab: MenuItemBuilder::with_id("new-tab", "新建标签页")
            .accelerator("CmdOrCtrl+N")
            .build(app)?,
        open: MenuItemBuilder::with_id("open", "打开文件夹…")
            .accelerator("CmdOrCtrl+O")
            .build(app)?,
        save: MenuItemBuilder::with_id("save", "另存为…")
            .accelerator("CmdOrCtrl+S")
            .build(app)?,
        // File 子菜单绑定 F7/F8：应用聚焦时由 NSMenu 处理（比 WebView keydown 可靠）
        mkdir: MenuItemBuilder::with_id("create-dir", "新建文件夹")
            .accelerator("F7")
            .build(app)?,
        delete: MenuItemBuilder::with_id("delete", "删除…")
            .accelerator("F8")
            .build(app)?,
        delete_perm: MenuItemBuilder::with_id("delete-permanent", "永久删除…")
            .accelerator("Shift+F8")
            .build(app)?,
    })
}

fn build_file_menu_items_for_app_menu(
    app: &AppHandle<Wry>,
) -> Result<FileMenuItemsApp, tauri::Error> {
    Ok(FileMenuItemsApp {
        // 应用菜单内不重复绑定 Cmd 快捷键，避免与 File 子菜单冲突导致 File 不显示
        new_tab: MenuItemBuilder::with_id("new-tab-app", "新建标签页").build(app)?,
        open: MenuItemBuilder::with_id("open-app", "打开文件夹…").build(app)?,
        save: MenuItemBuilder::with_id("save-app", "另存为…").build(app)?,
        mkdir: MenuItemBuilder::with_id("create-dir-app", "新建文件夹").build(app)?,
        delete: MenuItemBuilder::with_id("delete-app", "删除…").build(app)?,
        delete_perm: MenuItemBuilder::with_id("delete-permanent-app", "永久删除…").build(app)?,
    })
}

fn file_submenu(
    app: &AppHandle<Wry>,
    title: &str,
    items: &FileMenuItems,
    with_quit: bool,
) -> Result<tauri::menu::Submenu<Wry>, tauri::Error> {
    if with_quit {
        SubmenuBuilder::new(app, title)
            .items(&[
                &items.new_tab,
                &items.open,
                &items.save,
                &PredefinedMenuItem::separator(app)?,
                &items.mkdir,
                &items.delete,
                &items.delete_perm,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::quit(app, Some("退出"))?,
            ])
            .build()
    } else {
        SubmenuBuilder::new(app, title)
            .items(&[
                &items.new_tab,
                &items.open,
                &items.save,
                &PredefinedMenuItem::separator(app)?,
                &items.mkdir,
                &items.delete,
                &items.delete_perm,
            ])
            .build()
    }
}

pub fn build_app_menu(app: &AppHandle<Wry>) -> Result<tauri::menu::Menu<Wry>, tauri::Error> {
    let file = build_file_menu_items(app)?;

    #[cfg(target_os = "macos")]
    let file_menu = file_submenu(app, "File", &file, false)?;

    #[cfg(not(target_os = "macos"))]
    let file_menu = file_submenu(app, "文件", &file, true)?;

    let edit_menu = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .separator()
        .select_all()
        .build()?;

    let view_reload = MenuItemBuilder::with_id("reload", "重新加载")
        .accelerator("CmdOrCtrl+R")
        .build(app)?;
    let view_fullscreen = MenuItemBuilder::with_id("toggle-fullscreen", "全屏")
        .accelerator("F11")
        .build(app)?;

    let view_menu = SubmenuBuilder::new(app, "View")
        .items(&[&view_reload, &view_fullscreen])
        .build()?;

    let tools_settings = MenuItemBuilder::with_id("open-settings", "设置…")
        .accelerator("CmdOrCtrl+,")
        .build(app)?;

    let tools_menu = SubmenuBuilder::new(app, "Tools")
        .items(&[&tools_settings])
        .build()?;

    let net_connect = MenuItemBuilder::with_id("remote-connect", "连接远程…")
        .accelerator("CmdOrCtrl+Shift+F")
        .build(app)?;

    let net_menu = SubmenuBuilder::new(app, "网络")
        .items(&[&net_connect])
        .build()?;

    #[cfg(target_os = "macos")]
    let menu = {
        let app_file = build_file_menu_items_for_app_menu(app)?;
        let app_submenu = SubmenuBuilder::new(app, "Goofy")
            .about(None)
            .separator()
            .item(&app_file.new_tab)
            .item(&app_file.open)
            .item(&app_file.save)
            .separator()
            .item(&app_file.mkdir)
            .item(&app_file.delete)
            .item(&app_file.delete_perm)
            .separator()
            .services()
            .separator()
            .hide()
            .hide_others()
            .show_all()
            .separator()
            .quit()
            .build()?;

        MenuBuilder::new(app)
            .items(&[
                &app_submenu,
                &file_menu,
                &edit_menu,
                &view_menu,
                &tools_menu,
                &net_menu,
            ])
            .build()?
    };

    #[cfg(not(target_os = "macos"))]
    let menu = MenuBuilder::new(app)
        .items(&[&file_menu, &edit_menu, &view_menu, &tools_menu, &net_menu])
        .build()?;

    Ok(menu)
}

/// macOS 上 WebView 常收不到裸 F 键；MacBook 默认 F7/F8 是媒体键（Rewind/PlayPause）。
/// 注册标准 F 键 + macOS 媒体键变体，失败单项仅 warn 不阻断启动。
pub fn install_file_op_global_shortcuts(
    app: &AppHandle<Wry>,
) -> Result<(), Box<dyn std::error::Error>> {
    use tauri_plugin_global_shortcut::{
        Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
    };

    let register = |shortcut: Shortcut, action: &'static str| {
        let result = app
            .global_shortcut()
            .on_shortcut(shortcut, move |app, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    emit_menu_action_if_known(app, action);
                }
            });
        if let Err(err) = result {
            log::warn!("快捷键 {shortcut:?} → {action} 注册失败: {err}");
        }
    };

    register(Shortcut::new(None, Code::F7), "create-dir");
    register(Shortcut::new(None, Code::F8), "delete");
    register(
        Shortcut::new(Some(Modifiers::SHIFT), Code::F8),
        "delete-permanent",
    );

    // MacBook 默认「F 键作媒体键」：裸 F7 = Rewind，裸 F8 = Play/Pause
    #[cfg(target_os = "macos")]
    {
        register(Shortcut::new(None, Code::MediaRewind), "create-dir");
        register(Shortcut::new(None, Code::MediaPlayPause), "delete");
        register(
            Shortcut::new(Some(Modifiers::SHIFT), Code::MediaPlayPause),
            "delete-permanent",
        );
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::EMITTED_MENU_IDS;

    #[test]
    fn emitted_menu_ids_match_frontend_contract() {
        assert_eq!(EMITTED_MENU_IDS.len(), 10);
    }
}
