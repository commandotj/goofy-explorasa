type ThemeId = "light" | "dark";

type DefaultRuleColor = {
  legacy: string;
  light: string;
  dark: string;
};

const DEFAULT_RULE_COLORS: Record<string, DefaultRuleColor> = {
  executable: { legacy: "#22c55e", light: "#27633d", dark: "#a5e8b4" },
  archive: { legacy: "#ef4444", light: "#a3262b", dark: "#ffb3b3" },
  image: { legacy: "#a855f7", light: "#6b3fa0", dark: "#d4baff" },
  document: { legacy: "#3b82f6", light: "#1f5e93", dark: "#a8d9ff" },
  hidden: { legacy: "#6b7280", light: "#55594f", dark: "#c0c6b8" },
  directory: { legacy: "#f59e0b", light: "#8a4b08", dark: "#ffc56e" },
};

export function resolveColorRuleForeground(
  id: string,
  foreground: string,
  theme: ThemeId,
): string {
  const colors = DEFAULT_RULE_COLORS[id];
  if (!colors || ![colors.legacy, colors.light, colors.dark].includes(foreground)) {
    return foreground;
  }
  return colors[theme];
}
