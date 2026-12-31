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
 *
 * ## 松手：动画接着手指的速度走
 *
 * 速度不只用来判定去向，也是收尾动画的起始速度（`settleMotion` / `exitMotion`）。
 * 固定时长的缓动做不到这点：轻甩猛甩播同一段，松手那一帧速度会突变。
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

/** 停靠（回弹 / 吸附）弹簧的角频率，1/ms：越大越紧，100px 约 180ms 走完九成 */
export const SETTLE_OMEGA = 0.022
/** 收起弹簧的角频率：慢拖松手约 190ms 离屏，甩得越快越短 */
export const EXIT_OMEGA = 0.014
/** 收起时瞄准屏幕外更远处，离屏那一刻仍有速度，不会在底边磨蹭 */
export const EXIT_AIM = 4 / 3
/** 采样间隔：WAAPI 在两帧之间线性插值，8ms 对 120Hz 屏也够细 */
const SAMPLE_MS = 8
/** 离终点不足半像素就算到了 */
const REST_PX = 0.5
/** 兜底：异常输入也不会生成没完没了的动画 */
const MAX_MOTION_MS = 800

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
export interface SheetMotion {
  /** 每隔 `SAMPLE_MS` 一个位置，首尾分别是起点与终点 */
  positions: number[]
  duration: number
}

/** 临界阻尼弹簧：`x(t) = target + (x0 + (v + ωx0)t)·e^(-ωt)`，t = 0 时速度恰为 v */
function sampleSpring(
  from: number,
  target: number,
  velocity: number,
  omega: number,
  arrived: (position: number) => boolean,
  end: number,
): SheetMotion {
  const x0 = from - target
  const slope = velocity + omega * x0
  const positions = [from]
  for (let t = SAMPLE_MS; t < MAX_MOTION_MS; t += SAMPLE_MS) {
    const position = target + (x0 + slope * t) * Math.exp(-omega * t)
    if (arrived(position)) break
    positions.push(position)
  }
  positions.push(end)
  return { positions, duration: (positions.length - 1) * SAMPLE_MS }
}

/**
 * 松手后停靠到 `to`：接着手指的速度走，但**绝不越过终点**——面板贴着屏幕底边，
 * 冲过头下面就会露出一条缝。速度快到会冲过头时，把弹簧收紧到刚好不越界，
 * 而不是砍掉速度，松手那一下仍然是连续的。
 *
 * @param velocity 与 `from` / `to` 同一坐标轴，px/ms
 */
export function settleMotion(from: number, to: number, velocity: number): SheetMotion {
  const distance = Math.abs(from - to)
  if (distance < REST_PX) return { positions: [to], duration: 0 }

  const towards = velocity * Math.sign(to - from)
  const omega = Math.max(SETTLE_OMEGA, towards / distance)
  return sampleSpring(from, to, velocity, omega, (p) => Math.abs(p - to) < REST_PX, to)
}

/**
 * 松手后收起：从位移 `from` 滑出 `height`。
 *
 * 向上的速度按 0 算：已经判定收起，面板不该先往上窜一下再下去。
 */
export function exitMotion(from: number, height: number, velocity: number): SheetMotion {
  if (from >= height) return { positions: [height], duration: 0 }

  const target = from + (height - from) * EXIT_AIM
  return sampleSpring(from, target, Math.max(0, velocity), EXIT_OMEGA, (p) => p >= height, height)
}
