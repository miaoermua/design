/**
 * 站点图标探测（仅客户端）
 *
 * 为什么单独抽一层：正文链接前置图标（`components/markdown/link-favicon-enhancer`）
 * 与订阅选择器（`components/ui/subscribe-icon`）要探的是**同一组路径、同一个顺序**。
 * 两处各写一份，迟早会出现「正文探到了、订阅那里探不到」的假 bug，
 * 而根因只是两份清单悄悄走岔。
 *
 * 探测方式只能是 `new Image()`：站点图标没有跨域可读的元信息接口，
 * 也没有 `<link rel="icon">` 能读到外部站点——只有「浏览器能不能画出这张图」
 * 这一个可用信号（能画 → 存在，报错 → 换下一个）。
 *
 * 缓存按 **origin** 存（`https://host`），不是按 URL：同一站点下的不同页面
 * 共用一枚图标，按页面地址缓存只会让同一站点被探 N 次。
 *
 * 边界：
 *   - 只负责「探到返回地址」，不判断该不该探（站内相对地址、非法协议由调用方拦）；
 *   - 全部失败返回 `null`，调用方自己决定降级成什么图形；
 *   - `signal` 只影响**本次等待**：探测任务按 origin 共享，某个订阅者卸载
 *     （例如关掉弹窗）不该把还在等结果的其它使用者一起掐掉。
 */

/** 与 Shiro 同序的 favicon 探测路径 */
export const FAVICON_PROBE_PATHS = [
  '/favicon.ico',
  '/favicon.png',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/apple-touch-icon-precomposed.png',
] as const

export type FaviconProbeResult = string | null

/** 已完成的探测结果（含「全失败」的 null，避免每次重探） */
const results = new Map<string, FaviconProbeResult>()
/** 探测中的任务：同一 origin 只跑一次 */
const inflight = new Map<string, Promise<FaviconProbeResult>>()

/**
 * 能不能把这张图画出来。
 *
 * 不设 `crossOrigin`：图标不需要读取像素，设了反而会把大批没开 CORS 的
 * `/favicon.ico` 变成失败。`referrerPolicy` 同理交给调用方的 `<img>` 决定。
 */
export function probeImage(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(false)
      return
    }
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = src
  })
}

async function runProbe(origin: string): Promise<FaviconProbeResult> {
  for (const path of FAVICON_PROBE_PATHS) {
    const src = `${origin}${path}`
    if (await probeImage(src)) return src
  }
  return null
}

/**
 * 按 `FAVICON_PROBE_PATHS` 的顺序探测一个 origin 的图标。
 *
 * 返回值是**可以直接塞进 `<img src>`** 的绝对地址，或 `null`。
 * 传 `signal` 时，中止只会让本次等待提前结束（返回 null），
 * 共享的探测任务继续跑完并写进缓存——结果对后一个使用它的人仍然有效。
 */
export function probeFavicon(origin: string, signal?: AbortSignal): Promise<FaviconProbeResult> {
  if (signal?.aborted) return Promise.resolve(null)

  const cached = results.get(origin)
  if (cached !== undefined) return Promise.resolve(cached)

  let task = inflight.get(origin)
  if (!task) {
    task = runProbe(origin).then((result) => {
      results.set(origin, result)
      inflight.delete(origin)
      return result
    })
    inflight.set(origin, task)
  }

  if (!signal) return task

  return new Promise<FaviconProbeResult>((resolve) => {
    const onAbort = () => resolve(null)
    signal.addEventListener('abort', onAbort, { once: true })
    void task.then((result) => {
      signal.removeEventListener('abort', onAbort)
      resolve(result)
    })
  })
}

/** 仅测试用：模块级缓存在用例之间会存活，需要能清场 */
export function resetFaviconProbeCache(): void {
  results.clear()
  inflight.clear()
}
