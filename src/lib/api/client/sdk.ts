/**
 * @mx-space/api-client 统一 Client（仅服务端使用）
 *
 * 全站唯一一个 SDK Client 实例。Repository 不直接 import 这里，而是经 `http.ts`
 * 的 `requestV2 / postV2` 走 SDK 的通用 proxy —— 这样 42 个调用点的签名、缓存语义、
 * 错误映射全部不变，SDK 只替换掉底层「拼 URL → fetch → 解包」这一段。
 *
 * 三个必须显式覆盖的 SDK 默认行为（默认值都与 Folio 契约冲突）：
 *
 *   transformResponse: (d) => d
 *     SDK 默认递归 camelcaseKeys（`content_format` → `contentFormat`）。
 *     Folio 的 contracts / adapters 按线上 snake_case 实测编写，并以 `readField`
 *     做 snake / camel 双读；保留原始大小写才能让这套兼容继续成立。
 *     注意 SDK 用 `options.transformResponse || 默认值` 判断，传 null 会被覆盖，
 *     必须传一个 truthy 的恒等函数。
 *
 *   getDataFromResponse: (r) => r.data
 *     SDK 默认会解 `{ data, meta.pagination }` 信封并重组为 `{ data, pagination }`。
 *     线上 v2 的 `/posts` 本身就是 `{ data, pagination }`，但 `/aggregate`、
 *     `/notes/:id` 等是裸对象，`unwrapListBody / expectObject` 需要拿到原始 body
 *     自己判断形状，所以这里只取 adapter 已解析好的 `data`。
 *
 *   customThrowResponseError: (e) => e
 *     SDK 默认构造 RequestError 时假设错误体是 `{ error: { code, message } }`
 *     （v3 形态）；线上 v2 是扁平 `{ ok: 0, message }`，SDK 会解析出空 message。
 *     这里把 adapter reject 的原始响应对象原样抛出，由 `http.ts` 的
 *     `throwMappedError` 按 Folio 语义映射（403+14000 / 404 / 422 判别）。
 *     该对象的 `data` 就是解析后的错误体，`status` 是 HTTP 状态码。
 *
 * API 前缀保持 `/api/v2`：SDK 版本与 Core API 版本是两个独立维度，前缀由这里的
 * endpoint 决定，与 `@mx-space/api-client@6.0.0` 无关。
 *
 * 不注入 Controller（源码依据，SDK 6.0.0 `HTTPClient`）：
 *   - `proxy` getter 返回 `this._proxy`，`_proxy` 在构造函数里由 `buildRoute(this)()`
 *     创建，**早于** `injectControllers`，且 `buildRoute` 只引用 `that.endpoint` 与
 *     `that.options`，零 controller 引用。
 *   - `createClient` 对 `controllers` 是 `if (controllers) client.injectControllers(...)`，
 *     `ClientOptions` 是 `Partial<IClientOptions>`，可省略。
 *   - 不注入时 `initGetClient` 只定义 getter，访问 `client.post` 等才抛 ReferenceError；
 *     Folio 只走 `proxy`，不访问任何 Controller。
 *   - Controller 方法逐方法不透传 `next`（PoC 实测），本来也不能用。
 */

import { createClient, type HTTPClient, type IRequestAdapter } from '@mx-space/api-client'
import { API_PREFIX, getServerUrl } from '../config'
import { folioAdapter } from './adapter'

let cached: HTTPClient<IRequestAdapter, unknown> | null = null

/** 仅供测试重置单例 */
export function resetSdkClient(): void {
  cached = null
}

/**
 * 取（惰性创建）全站唯一的 SDK Client。
 *
 * 每次调用都重新读 `getServerUrl()`：环境变量在测试与多租户场景下可能变化，
 * 不能在模块加载时固化。
 */
export function getSdkClient(): HTTPClient<IRequestAdapter, unknown> {
  if (cached) return cached
  const endpoint = `${getServerUrl()}${API_PREFIX}`
  cached = createClient(folioAdapter)(endpoint, {
    transformResponse: (data) => data,
    getDataFromResponse: <T>(response: unknown) =>
      ((response as { data?: unknown } | null | undefined)?.data ?? null) as T,
    customThrowResponseError: (error) => error,
  })
  return cached
}

export type SdkClient = ReturnType<typeof getSdkClient>
