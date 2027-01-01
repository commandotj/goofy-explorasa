/**
 * 放下时 Shift 检测。
 * 规则：dragstart 不看 Shift；仅在 drop / mouseup（松开）时读修饰键。
 */

export const SHIFT_MODIFIER_KEY = "Shift";

export type DropModifierSource = {
  shiftKey?: boolean;
  getModifierState?: (key: "Shift") => boolean;
};

export function hasShiftModifier(event?: DropModifierSource): boolean {
  if (!event) return false;
  if (event.getModifierState?.(SHIFT_MODIFIER_KEY)) return true;
  if (event.shiftKey) return true;
  return false;
}

export function dropModifierSourceFromEvent(
  event: DropModifierSource & { nativeEvent?: DropModifierSource },
): DropModifierSource {
  const native = event.nativeEvent ?? event;
  return {
    shiftKey: Boolean(native.shiftKey || event.shiftKey),
    getModifierState: (key) =>
      Boolean(native.getModifierState?.(key) || event.getModifierState?.(key)),
  };
}

/** 放下瞬间是否按住 Shift（含 mouseup / dragover 兜底，Tauri drop.shiftKey 常假） */
export function isShiftHeldAtDrop(
  event?: DropModifierSource,
  trackedShiftHeld = false,
): boolean {
  if (trackedShiftHeld) return true;
  return hasShiftModifier(event);
}
