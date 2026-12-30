/**
 * 底部托盘的手势判定（全站唯一一套）
 *
 * VaulSheet 的手势层只从这里取阈值与测速，不在组件里各写一份常量。
 *
 * ## 起拖：先当候选，越过 slop 才认领
 *
 * 按下那一刻只记一个「候选」，不抢指针、不改样式：轻点链接 / 按钮 /
 * 折叠头照常生效。手指移动超过 `DRAG_START_SLOP` 后才判方向：
 *   - 横向为主 → 放弃（表格、代码块、tab 的横滑不会误拖托盘）；
 *   - 纵向 → 按区域规则决定是否认领（见 VaulSheet 的 `onPointerMove`）。
 * 认领之后才 `setPointerCapture`，并吞掉随后那次补发的 click——
 * 拖过链接不会跳转，点按与拖拽互不误伤。
 *
 * ## 收起：距离随托盘高度走，甩出要有真实位移
 *
 *   dy > dismissDistance(高度)  ||  (velocity > FLING_VELOCITY && dy > FLING_MIN_DISTANCE)
 *
 * 距离取托盘高度的 25%，夹在 96–160px：矮托盘（订阅、选择器）不至于
 * 拔不出来，高托盘（精读、展开的导航）不会被顺手一划带走。
 */

/** 收起距离占托盘高度的比例 */
export const DISMISS_RATIO = 0.25
/** 收起距离下限：矮托盘也至少要拖这么远 */
export const DISMISS_MIN = 96
/** 收起距离上限：高托盘不必拖半屏 */
export const DISMISS_MAX = 160
/** 甩出速度阈值：px/ms，向下为正（0.6 ≈ 600 px/s，明确有意的轻甩） */
export const FLING_VELOCITY = 0.6
/** 速度判定的最小位移：顺手一划、点按抖动都到不了 */
export const FLING_MIN_DISTANCE = 48
/** 向上甩直接到顶的速度 */
export const FLING_TO_TOP_VELOCITY = 1.1
/** 速度采样窗口：只看最近 100ms，不看整段拖拽 */
export const VELOCITY_WINDOW_MS = 100
/** 松手前手指停住超过这个时长，速度按 0 算 */
export const STALL_MS = 80
/**
 * 认领拖拽的最小位移。比常见的 8px 略大：链接与按钮现在也能发起拖拽，
 * 手指按住轻微抖动不该被当成拖。
 */
export const DRAG_START_SLOP = 10

export const SPRING_BACK_MS = 220
export const SNAP_SETTLE_MS = 240
export const EXIT_MS = 180
/** 甩出去的收起更快：手指已经给了速度，再按 180ms 收会慢半拍 */
export const FLING_EXIT_MS = 120

export interface DragSample {
  t: number
  y: number
}

/** 收起所需的拖动距离（px） */
export function dismissDistance(height: number): number {
  if (!Number.isFinite(height) || height <= 0) return DISMISS_MIN
  return Math.min(DISMISS_MAX, Math.max(DISMISS_MIN, Math.round(height * DISMISS_RATIO)))
}

/** 是否满足收起条件 */
export function shouldDismiss(dy: number, velocity: number, height: number): boolean {
  if (dy <= 0) return false
  return dy > dismissDistance(height) || (velocity > FLING_VELOCITY && dy > FLING_MIN_DISTANCE)
}

/**
 * 松手时的速度（px/ms，向下为正）。
 *
 * 只取最近 `VELOCITY_WINDOW_MS` 内的首尾两个采样点，窗口里凑不出两点就算 0。
 * 采样点只来自 move：松手事件自己的位置不参与——手指停住时它和最后一个
 * move 重合，混进来会把窗口拉短、把速度稀释成 0。
 */
export function measureVelocity(
  samples: readonly DragSample[],
  lastMoveT: number,
  upT: number,
): number {
  if (upT - lastMoveT > STALL_MS) return 0

  const last = samples[samples.length - 1]
  if (!last) return 0

  const first = samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS)
  if (!first || first === last) return 0

  const dt = last.t - first.t
  if (dt <= 0) return 0

  return (last.y - first.y) / dt
}

/**
 * 按下的元素能不能成为拖拽候选。
 *
 * 只排除「按住本身就有意义」的控件：输入框、文本域、下拉框、可编辑区
 * （选字、移光标）。链接与按钮**不再排除**——它们只在越过 slop 后才被
 * 认领，轻点不受影响。个别区域可用 `data-sheet-no-drag` 退出（如轮播）。
 */
export function canStartDrag(target: Element | null): boolean {
  if (!target) return false
  if (target.closest('input, select, textarea, [contenteditable=""], [contenteditable="true"]')) {
    return false
  }
  if (target.closest('[data-sheet-no-drag]')) return false
  return true
}
