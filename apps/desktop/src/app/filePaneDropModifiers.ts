/**
 * 放下时 Shift 检测。
 * dragstart 时不决定操作。部分 WebView 会丢失 drop 的修饰键。
 */

export const SHIFT_MODIFIER_KEY = "Shift";

export type DropModifierSource = {
  shiftKey?: boolean;
  getModifierState?: (key: string) => boolean;
};

export function dropModifierSourceFromEvent(
  event: DropModifierSource & { nativeEvent?: DropModifierSource },
): DropModifierSource {
  return {
    shiftKey: event.shiftKey || event.nativeEvent?.shiftKey,
    getModifierState: (key) =>
      Boolean(
        event.getModifierState?.(key) ||
        event.nativeEvent?.getModifierState?.(key),
      ),
  };
}

/** 以放下时的事件为准，缺少 Shift 信号时参考本次拖动的最近状态。 */
export function isShiftHeldAtDrop(
  event?: DropModifierSource,
  latestShift = false,
): boolean {
  return Boolean(
    event?.shiftKey ||
    event?.getModifierState?.(SHIFT_MODIFIER_KEY) ||
    latestShift,
  );
}
