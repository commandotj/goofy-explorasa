import { createSlice, PayloadAction, createAsyncThunk } from "@reduxjs/toolkit";
import { loadConfig, saveConfig, resetConfig } from "../api/config-bridge";

// ---------------------------------------------------------------------------
// 类型定义
// ---------------------------------------------------------------------------

/** 单列配置 */
export interface ColumnConfig {
  id: string;
  label: string;
  accessor: string;
  width: number;
  minWidth: number;
  visible: boolean;
  sortable: boolean;
  align: "left" | "center" | "right";
}

/** 列预设方案 */
export interface ColumnPreset {
  id: string;
  name: string;
  columns: ColumnConfig[];
  isBuiltIn: boolean;
}

/** 文件颜色规则 */
export interface ColorRule {
  id: string;
  name: string;
  /** glob 模式，如 "*.exe" */
  pattern: string;
  matchType: "extension" | "pattern" | "attribute";
  attribute?: "hidden" | "system" | "readonly" | "directory" | "symlink";
  foreground: string;
  background?: string;
  bold: boolean;
  italic: boolean;
  priority: number;
}

/** 自定义主题 */
export interface Theme {
  id: string;
  name: string;
  isBuiltIn: boolean;
  colors: Record<string, string>;
}

// ---------------------------------------------------------------------------
// 默认值常量
// ---------------------------------------------------------------------------

const DEFAULT_COLUMN: ColumnConfig = {
  id: "name",
  label: "名称",
  accessor: "name",
  width: 200,
  minWidth: 80,
  visible: true,
  sortable: true,
  align: "left",
};

/** 所有可选列定义 */
export const ALL_COLUMNS: ColumnConfig[] = [
  { ...DEFAULT_COLUMN, id: "name", label: "名称", accessor: "name", width: 200 },
  { ...DEFAULT_COLUMN, id: "size", label: "大小", accessor: "size", width: 100, align: "right" },
  { ...DEFAULT_COLUMN, id: "mtime", label: "修改日期", accessor: "mtime", width: 180 },
  { ...DEFAULT_COLUMN, id: "type", label: "类型", accessor: "isDirectory", width: 100 },
  { ...DEFAULT_COLUMN, id: "ext", label: "扩展名", accessor: "ext", width: 80, visible: false },
  { ...DEFAULT_COLUMN, id: "permissions", label: "权限", accessor: "permissions", width: 100, visible: false },
  { ...DEFAULT_COLUMN, id: "owner", label: "所有者", accessor: "owner", width: 100, visible: false },
];

/** 内置列预设 */
export const BUILT_IN_PRESETS: ColumnPreset[] = [
  {
    id: "default",
    name: "默认",
    isBuiltIn: true,
    columns: ALL_COLUMNS.map((c) =>
      ["name", "size", "mtime", "type"].includes(c.id)
        ? { ...c, visible: true }
        : { ...c, visible: false }
    ),
  },
  {
    id: "detailed",
    name: "详细",
    isBuiltIn: true,
    columns: ALL_COLUMNS.map((c) =>
      ["name", "ext", "size", "mtime", "permissions", "owner"].includes(c.id)
        ? { ...c, visible: true }
        : { ...c, visible: false }
    ),
  },
  {
    id: "compact",
    name: "简洁",
    isBuiltIn: true,
    columns: ALL_COLUMNS.map((c) =>
      ["name", "size"].includes(c.id)
        ? { ...c, visible: true }
        : { ...c, visible: false }
    ),
  },
];

/** 默认颜色规则 */
export const DEFAULT_COLOR_RULES: ColorRule[] = [
  {
    id: "executable",
    name: "可执行文件",
    pattern: "*.{exe,bat,cmd,sh,ps1}",
    matchType: "extension",
    foreground: "#27633d",
    bold: false,
    italic: false,
    priority: 10,
  },
  {
    id: "archive",
    name: "压缩包",
    pattern: "*.{zip,rar,7z,tar,gz,bz2}",
    matchType: "extension",
    foreground: "#a3262b",
    bold: false,
    italic: false,
    priority: 10,
  },
  {
    id: "image",
    name: "图片",
    pattern: "*.{jpg,jpeg,png,gif,svg,webp}",
    matchType: "extension",
    foreground: "#6b3fa0",
    bold: false,
    italic: false,
    priority: 10,
  },
  {
    id: "document",
    name: "文档",
    pattern: "*.{pdf,doc,docx,xls,xlsx}",
    matchType: "extension",
    foreground: "#1f5e93",
    bold: false,
    italic: false,
    priority: 10,
  },
  {
    id: "hidden",
    name: "隐藏文件",
    pattern: "attribute:hidden",
    matchType: "attribute",
    attribute: "hidden",
    foreground: "#55594f",
    bold: false,
    italic: true,
    priority: 5,
  },
  {
    id: "directory",
    name: "目录",
    pattern: "attribute:directory",
    matchType: "attribute",
    attribute: "directory",
    foreground: "#8a4b08",
    bold: true,
    italic: false,
    priority: 1,
  },
];

/** 内置浅色主题 CSS 变量 */
export const LIGHT_THEME: Theme = {
  id: "light",
  name: "Goofy Paper",
  isBuiltIn: true,
  colors: {
    "--color-bg-primary": "#fbf8f0",
    "--color-bg-secondary": "#f0e9da",
    "--color-bg-panel": "#e8dfcd",
    "--color-text-primary": "#292b26",
    "--color-text-secondary": "#55594f",
    "--color-border": "#b9b19f",
    "--color-accent": "#a84714",
    "--color-accent-hover": "#87380f",
    "--color-selection": "#dbe7d1",
    "--color-scrollbar": "#a69e8e",
    "--color-toolbar-bg": "#244737",
    "--color-statusbar-bg": "#e6ddcc",
    "--color-titlebar-text": "#fbf8f0",
  },
};

/** Goofy 森林深色主题。 */
export const DARK_THEME: Theme = {
  id: "dark",
  name: "Goofy Forest",
  isBuiltIn: true,
  colors: {
    "--color-bg-primary": "#1c2822",
    "--color-bg-secondary": "#26372d",
    "--color-bg-panel": "#2b3d32",
    "--color-text-primary": "#f0e8d6",
    "--color-text-secondary": "#c0c6b8",
    "--color-border": "#536557",
    "--color-accent": "#f0a15b",
    "--color-accent-hover": "#ffc27b",
    "--color-selection": "#405a43",
    "--color-scrollbar": "#738375",
    "--color-toolbar-bg": "#1a3127",
    "--color-statusbar-bg": "#23362b",
    "--color-titlebar-text": "#f0e8d6",
  },
};

const BUILT_IN_THEMES: Theme[] = [LIGHT_THEME, DARK_THEME];

/** 启动目录偏好（RFC-024） */
export type StartupDirMode = "home" | "last" | "custom";

export interface StartupPreferences {
  mode: StartupDirMode;
  customPath: string;
}

/** 文件操作偏好（RFC-016 P1） */
export interface FileOpsPreferences {
  /** 追加 JSONL 审计日志到应用数据目录 */
  auditLogEnabled: boolean;
}

/** 自动更新偏好（RFC-033） */
export interface UpdaterPreferences {
  /** 启动后静默检查更新（有新版时仍弹窗确认） */
  checkOnStartup: boolean;
  /** 上次检查时间戳（ms） */
  lastCheckTimestamp?: number;
}

const DEFAULT_FILE_OPS_PREFERENCES: FileOpsPreferences = {
  auditLogEnabled: false,
};

const DEFAULT_UPDATER_PREFERENCES: UpdaterPreferences = {
  checkOnStartup: false,
};

export const DEFAULT_STARTUP_PREFERENCES: StartupPreferences = {
  mode: "home",
  customPath: "",
};

// ---------------------------------------------------------------------------
// State 类型
// ---------------------------------------------------------------------------

export interface ConfigState {
  theme: {
    activeThemeId: string;
    customThemes: Theme[];
  };
  columns: {
    activePresetId: string;
    customPresets: ColumnPreset[];
  };
  colorRules: ColorRule[];
  appearance: {
    fontFamily: string;
    fontSize: number;
    rowHeight: number;
    iconSize: "small" | "medium" | "large";
  };
  layout: {
    showToolbar: boolean;
    showCommandBar: boolean;
    showStatusBar: boolean;
    showDriveButtons: boolean;
    showTabs: boolean;
  };
  sorting: {
    defaultColumn: string;
    defaultDirection: "asc" | "desc";
  };
  startup: StartupPreferences;
  fileOps: FileOpsPreferences;
  updater: UpdaterPreferences;
  isSettingsOpen: boolean;
  /** 标记是否有未保存的变更 */
  isDirty: boolean;
  /** 配置是否已从磁盘加载完成 */
  isLoaded: boolean;
}

const initialState: ConfigState = {
  theme: {
    activeThemeId: "dark",
    customThemes: [],
  },
  columns: {
    activePresetId: "default",
    customPresets: [],
  },
  colorRules: DEFAULT_COLOR_RULES,
  appearance: {
    fontFamily: "system-ui, sans-serif",
    fontSize: 13,
    rowHeight: 28,
    iconSize: "small",
  },
  layout: {
    showToolbar: true,
    showCommandBar: true,
    showStatusBar: true,
    showDriveButtons: true,
    showTabs: true,
  },
  sorting: {
    defaultColumn: "name",
    defaultDirection: "asc",
  },
  startup: { ...DEFAULT_STARTUP_PREFERENCES },
  fileOps: { ...DEFAULT_FILE_OPS_PREFERENCES },
  updater: { ...DEFAULT_UPDATER_PREFERENCES },
  isSettingsOpen: false,
  isDirty: false,
  isLoaded: false,
};

// ---------------------------------------------------------------------------
// Async Thunks
// ---------------------------------------------------------------------------

/** 启动时从磁盘加载配置 → 合并到 Redux */
export const loadAppConfig = createAsyncThunk(
  "config/loadAppConfig",
  async () => {
    const raw = await loadConfig();
    return raw as Partial<ConfigState>;
  }
);

/** 将当前 Redux 配置持久化到磁盘 */
export const saveAppConfig = createAsyncThunk(
  "config/saveAppConfig",
  async (_: void, { getState }) => {
    const state = getState() as { config: ConfigState };
    const { isSettingsOpen, isDirty, isLoaded, ...persistable } = state.config;
    await saveConfig(persistable as unknown as Record<string, unknown>);
  }
);

/** 重置配置到默认值 */
export const resetAppConfig = createAsyncThunk(
  "config/resetAppConfig",
  async () => {
    await resetConfig();
  }
);

// ---------------------------------------------------------------------------
// 辅助函数：获取当前激活的列预设
// ---------------------------------------------------------------------------

export const getActivePreset = (state: ConfigState): ColumnPreset => {
  const all = [...BUILT_IN_PRESETS, ...state.columns.customPresets];
  return all.find((p) => p.id === state.columns.activePresetId) ?? BUILT_IN_PRESETS[0];
};

export const getActiveTheme = (state: ConfigState): Theme => {
  const all = [...BUILT_IN_THEMES, ...state.theme.customThemes];
  return all.find((t) => t.id === state.theme.activeThemeId) ?? DARK_THEME;
};

export const getAllThemes = (state: ConfigState): Theme[] => [
  ...BUILT_IN_THEMES,
  ...state.theme.customThemes,
];

export const getAllPresets = (state: ConfigState): ColumnPreset[] => [
  ...BUILT_IN_PRESETS,
  ...state.columns.customPresets,
];

// ---------------------------------------------------------------------------
// Slice
// ---------------------------------------------------------------------------

const configSlice = createSlice({
  name: "config",
  initialState,
  reducers: {
    /** 打开/关闭设置对话框 */
    setSettingsOpen(state, action: PayloadAction<boolean>) {
      state.isSettingsOpen = action.payload;
    },

    // ---- 主题 ----
    setActiveTheme(state, action: PayloadAction<string>) {
      state.theme.activeThemeId = action.payload;
      state.isDirty = true;
    },
    addCustomTheme(state, action: PayloadAction<Theme>) {
      state.theme.customThemes.push(action.payload);
      state.isDirty = true;
    },
    updateCustomTheme(state, action: PayloadAction<Theme>) {
      const idx = state.theme.customThemes.findIndex(
        (t) => t.id === action.payload.id
      );
      if (idx >= 0) state.theme.customThemes[idx] = action.payload;
      state.isDirty = true;
    },
    removeCustomTheme(state, action: PayloadAction<string>) {
      state.theme.customThemes = state.theme.customThemes.filter(
        (t) => t.id !== action.payload
      );
      if (state.theme.activeThemeId === action.payload) {
        state.theme.activeThemeId = "dark";
      }
      state.isDirty = true;
    },

    // ---- 列预设 ----
    setActivePreset(state, action: PayloadAction<string>) {
      state.columns.activePresetId = action.payload;
      state.isDirty = true;
    },
    addCustomPreset(state, action: PayloadAction<ColumnPreset>) {
      state.columns.customPresets.push(action.payload);
      state.isDirty = true;
    },
    removeCustomPreset(state, action: PayloadAction<string>) {
      state.columns.customPresets = state.columns.customPresets.filter(
        (p) => p.id !== action.payload
      );
      if (state.columns.activePresetId === action.payload) {
        state.columns.activePresetId = "default";
      }
      state.isDirty = true;
    },
    /** 更新当前活跃预设中某一列的可见性 */
    toggleColumnVisibility(state, action: PayloadAction<string>) {
      const preset = [...BUILT_IN_PRESETS, ...state.columns.customPresets].find(
        (p) => p.id === state.columns.activePresetId
      );
      if (!preset) return;
      const col = preset.columns.find((c) => c.id === action.payload);
      if (col) col.visible = !col.visible;
      state.isDirty = true;
    },
    /** 更新列顺序（拖拽排序） */
    reorderColumns(
      state,
      action: PayloadAction<{ presetId: string; fromIndex: number; toIndex: number }>
    ) {
      const { presetId, fromIndex, toIndex } = action.payload;
      const all = [...BUILT_IN_PRESETS, ...state.columns.customPresets];
      const preset = all.find((p) => p.id === presetId);
      if (!preset) return;
      const [moved] = preset.columns.splice(fromIndex, 1);
      preset.columns.splice(toIndex, 0, moved);
      state.isDirty = true;
    },

    // ---- 颜色规则 ----
    addColorRule(state, action: PayloadAction<ColorRule>) {
      state.colorRules.push(action.payload);
      state.isDirty = true;
    },
    updateColorRule(state, action: PayloadAction<ColorRule>) {
      const idx = state.colorRules.findIndex((r) => r.id === action.payload.id);
      if (idx >= 0) state.colorRules[idx] = action.payload;
      state.isDirty = true;
    },
    removeColorRule(state, action: PayloadAction<string>) {
      state.colorRules = state.colorRules.filter(
        (r) => r.id !== action.payload
      );
      state.isDirty = true;
    },

    // ---- 外观 ----
    setFontFamily(state, action: PayloadAction<string>) {
      state.appearance.fontFamily = action.payload;
      state.isDirty = true;
    },
    setFontSize(state, action: PayloadAction<number>) {
      state.appearance.fontSize = action.payload;
      state.isDirty = true;
    },
    setRowHeight(state, action: PayloadAction<number>) {
      state.appearance.rowHeight = action.payload;
      state.isDirty = true;
    },
    setIconSize(state, action: PayloadAction<"small" | "medium" | "large">) {
      state.appearance.iconSize = action.payload;
      state.isDirty = true;
    },

    // ---- 布局 ----
    toggleToolbar(state) {
      state.layout.showToolbar = !state.layout.showToolbar;
      state.isDirty = true;
    },
    toggleCommandBar(state) {
      state.layout.showCommandBar = !state.layout.showCommandBar;
      state.isDirty = true;
    },
    toggleStatusBar(state) {
      state.layout.showStatusBar = !state.layout.showStatusBar;
      state.isDirty = true;
    },
    toggleDriveButtons(state) {
      state.layout.showDriveButtons = !state.layout.showDriveButtons;
      state.isDirty = true;
    },
    toggleTabsBar(state) {
      state.layout.showTabs = !state.layout.showTabs;
      state.isDirty = true;
    },

    // ---- 排序 ----
    setDefaultSort(
      state,
      action: PayloadAction<{ column: string; direction: "asc" | "desc" }>
    ) {
      state.sorting.defaultColumn = action.payload.column;
      state.sorting.defaultDirection = action.payload.direction;
      state.isDirty = true;
    },

    // ---- 启动目录（RFC-024）----
    setStartupMode(state, action: PayloadAction<StartupDirMode>) {
      state.startup.mode = action.payload;
      state.isDirty = true;
    },
    setCustomStartupPath(state, action: PayloadAction<string>) {
      state.startup.customPath = action.payload;
      state.isDirty = true;
    },

    setFileOpsAuditLogEnabled(state, action: PayloadAction<boolean>) {
      state.fileOps.auditLogEnabled = action.payload;
      state.isDirty = true;
    },

    setUpdaterCheckOnStartup(state, action: PayloadAction<boolean>) {
      state.updater.checkOnStartup = action.payload;
      state.isDirty = true;
    },
    setUpdaterLastCheckTimestamp(state, action: PayloadAction<number>) {
      state.updater.lastCheckTimestamp = action.payload;
      state.isDirty = true;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(loadAppConfig.fulfilled, (state, action) => {
      const loaded = action.payload;
      if (loaded && typeof loaded === "object" && Object.keys(loaded).length > 0) {
        // 深度合并已保存的配置到 state（保留未保存字段的默认值）
        if (loaded.theme) Object.assign(state.theme, loaded.theme);
        if (loaded.columns) Object.assign(state.columns, loaded.columns);
        if (loaded.colorRules) state.colorRules = loaded.colorRules as ColorRule[];
        if (loaded.appearance) Object.assign(state.appearance, loaded.appearance);
        if (loaded.layout) Object.assign(state.layout, loaded.layout);
        if (loaded.sorting) Object.assign(state.sorting, loaded.sorting);
        if (loaded.startup) Object.assign(state.startup, loaded.startup);
        if (loaded.fileOps) Object.assign(state.fileOps, loaded.fileOps);
        if (loaded.updater) Object.assign(state.updater, loaded.updater);
      }
      state.isLoaded = true;
      state.isDirty = false;
    });
    builder.addCase(resetAppConfig.fulfilled, (state) => {
      Object.assign(state, initialState);
      state.isLoaded = true;
    });
  },
});

export const {
  setSettingsOpen,
  setActiveTheme,
  addCustomTheme,
  updateCustomTheme,
  removeCustomTheme,
  setActivePreset,
  addCustomPreset,
  removeCustomPreset,
  toggleColumnVisibility,
  reorderColumns,
  addColorRule,
  updateColorRule,
  removeColorRule,
  setFontFamily,
  setFontSize,
  setRowHeight,
  setIconSize,
  toggleToolbar,
  toggleCommandBar,
  toggleStatusBar,
  toggleDriveButtons,
  toggleTabsBar,
  setDefaultSort,
  setStartupMode,
  setCustomStartupPath,
  setFileOpsAuditLogEnabled,
  setUpdaterCheckOnStartup,
  setUpdaterLastCheckTimestamp,
} = configSlice.actions;

export default configSlice.reducer;
