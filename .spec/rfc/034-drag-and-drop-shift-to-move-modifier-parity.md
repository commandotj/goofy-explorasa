# RFC-034: Drag-and-Drop Shift-to-Move Modifier Parity

| 字段         | 值                                                |
| ------------ | ------------------------------------------------- |
| **编号**     | RFC-034                                           |
| **标题**     | Drag-and-Drop Shift-to-Move Modifier Parity       |
| **状态**     | 🔨 进行中                                         |
| **阶段**     | Phase 6 — TC Parity Closure                       |
| **作者**     | Explorasa Core Team                               |
| **创建日期** | 2026-07-31                                        |
| **最后更新** | 2026-12-27                                        |
| **依赖**     | RFC-022 (Drag & Drop), RFC-001, RFC-016           |

---

## Summary

解决在 Explorasa 桌面应用（Tauri v2 Shell / Webview）中，双窗格间使用 HTML5 Drag & Drop 拖拽文件时，**修饰键（Shift）判定不准、拖放语义错误（本应移动却触发复制）以及特定手势下阻断拖放**的交互缺陷。

具体包含两个子问题：
1. **Scenario A (先按 Shift 再拖拽)**: HTML5 `draggable` 机制在按住 Shift 瞬间被 Webview 核心识别为“文本选择/范围选择”手势，导致无法触发 `dragstart` 进行拖拽。
2. **Scenario B (先拖拽再按 Shift 放下)**: Tauri OS 窗口在 drag-loop 激活时拦截了全局的 `mouseup` 和 `pointerup` 捕获阶段事件，导致松开鼠标时的 `shiftKey` 检测丢失，从而无法在 drop 瞬间正确执行 **F6 (Move)**，仍然错误地退化成 **F5 (Copy)**。

---

## Goals

### P0 (必须优先关闭)

1. **拖拽开启修复**: 支持“先按住 Shift，再点击并拖拽文件”手势，正确启动 HTML5 drag-and-drop，不应被识别为文本选择而完全阻断拖拽。
2. **Drop 瞬间修饰键精确判定**: 支持“先拖拽，再按住 Shift 并在对侧释放”手势，精确识别到 Drop 瞬间的 Shift 状态，执行 `doMove` 动作而非 `doCopy`。
3. **回归测试锁死**: 编写 Jest 与集成测试用例，覆盖 DropModifier 状态及生命周期。

---

## Implementation Details

### 1. 为什么“先按住 Shift 无法拖拽” (Scenario A)
* **原因**: 在 `ResizableTable` 的文件行容器上，当用户按住 `Shift` 时，`mousedown` 和随后的划动会被系统和浏览器渲染引擎默认当成 `Text Selection` (区间选择) 动作，从而抑制了 `dragstart` 的分发。
* **解决**: 在 Chrome 和 WebKit 中，清空选区或拦截 `selectstart` 仍可能收不到 `dragstart`。按住 Shift 在文件行按下左键时跟踪本次手势。原生拖放一旦启动就交还控制权，否则移动满 5 像素才显示拖动预览，放下时走相同的 `commitFilePaneDrop` 校验与提交路径。Shift 单击保留区间选择，Esc 或窗口失焦取消拖动。

### 2. 为什么“拖拽中途按住 Shift，Drop 丢失 Shift” (Scenario B)
* **原因**: Tauri UI 线程或 Webview 底层在操作系统 Drag-loop (拖拽循环) 期间，直接吞掉了标准的 window `mouseup`/`pointerup` 事件。已有的 `onPointerReleaseDuringDrag` 监听器根本收不到回调。
* **解决**:
  * 弃用依赖 `mouseup` 延迟写入 `pointerReleaseShiftHeld` 的黑客策略（这在 OS 拦截时非常不稳）。
  * 充分提取 `dragover` and `drop` 事件自带的 `event.shiftKey` and `event.getModifierState("Shift")` 属性。
  * 若 native Webview 丢失，利用 `Tauri drag-drop` 自定义事件或直接在 `onHtml5DragOver` 与 `onHtml5Drop` 中同步更新全局的修饰键上下文，确保 Drop 执行时读到最新的状态。

---

## Implementation Checklist

- [x] **`ResizableTable.tsx`**: 将按下手势交给文件窗格，支持按住 Shift 起拖。
- [x] **`filePaneDropAction.ts`**: 优先读取放下事件，自带修饰键缺失时参考本次拖动的最近状态，原生拖放无需等待 `mouseup`。
- [x] 补充修饰键和提交生命周期单元测试，以及真实鼠标手势的 Playwright 用例。
- [x] 全套测试 `pnpm --filter @explorasa/desktop test` 通过。
- [ ] 在 Tauri 真壳中手动验收两种手势及取消操作。
