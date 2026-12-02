/**
 * @mx-space/api-client 的请求适配器（仅服务端使用）
 *
 * 职责：把 SDK 的 `IRequestAdapter` 调用翻译成 Folio 的 `fetch` 请求。
 * 只做传输层的四件事，其余全部交给 SDK：
 *   - 请求方法、URL、查询参数、响应解包：SDK 负责（HTTPClient.request / proxy）
 *   - 统一 UA（THEME_USER_AGENT）
 *   - 超时（AbortSignal.timeout，时长来自 getTimeoutMs）
 *   - 响应体读取：JSON 则解析，非 JSON 保留原文（反代返回的 HTML 错误页便于定位）
 *
 * 返回形态遵循 SDK 自带 fetchAdaptor 的契约：成功返回 `{ ...response, data, status, ok }`，
 * 失败 `Promise.reject` 同一形态。SDK 的 `customThrowResponseError` 会把这个对象原样抛给
 * `http.ts` 做错误映射（403+14000 → PasswordRequiredError、404、422 判别等），所以这里
 * 不解释任何错误体。
 *
 * Next.js 的 `next: { revalidate, tags }` 与 `cache` 由 SDK 从调用点原样透传到此处
 * （经 HTTPClient.request → $$get/$$post → adapter），本适配器不做二次加工。
 */

import type { IRequestAdapter } from '@mx-space/api-client'
import { getTimeoutMs, THEME_USER_AGENT } from '../config'

/**
 * SDK 的 `IAdaptorRequestResponseType<P>` 没有公开导出（只在内部 adapter 类型里声明），
 * 这里按其结构本地声明：`Promise<Record<string, any> & { data: P }>`。
 * AdapterResponse 本身已满足这个形态。
 */
type AdapterResponseOf<P> = Promise<Record<string, unknown> & { data: P }>

/** SDK 要求的响应形态：Response 的只读拷贝 + 解析后的 body */
export type AdapterResponse = Record<string, unknown> & {
  data: unknown
  status: number
  statusText: string
  headers: Headers
  url: string
  ok: boolean
}

/** 读取响应体：按 Content-Type 决定解析 JSON 还是保留原文 */
async function readBody(response: Response): Promise<unknown> {
  const type = response.headers.get('content-type')?.split(';')[0].trim() || ''
  if (type === 'application/json') {
    try {
      return await response.json()
    } catch {
      // 声明是 JSON 但实际不是（上游截断等）：退回原文
      return response.text()
    }
  }
  return response.text()
}

/** 把 Response 包装成 SDK 期望的形态；非 2xx 时 reject */
async function wrapResponse(response: Response): Promise<AdapterResponse> {
  const data = await readBody(response)
  const wrapped: AdapterResponse = {
    data,
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    url: response.url,
    ok: response.ok,
    // 保留 Response 上的方法（clone/json/text 等），SDK 的 $raw 会暴露整个对象
    clone: response.clone.bind(response),
    json: response.json.bind(response),
    text: response.text.bind(response),
  }
  return response.ok ? wrapped : Promise.reject(wrapped)
}

/** 把 SDK 的 `{ data, headers, ...rest }` 翻译成 fetch init；JSON body 自动加 content-type */
function toFetchInit(options: Record<string, unknown> = {}): RequestInit {
  const { headers, data, ...rest } = options as {
    headers?: HeadersInit
    data?: unknown
    [key: string]: unknown
  }
  const init: RequestInit & { next?: unknown } = { ...(rest as object) }
  const merged = new Headers(headers)
  merged.set('accept', 'application/json')
  merged.set('user-agent', THEME_USER_AGENT)
  if (data !== undefined) {
    init.body = typeof data === 'object' ? JSON.stringify(data) : String(data)
    if (!merged.has('content-type')) merged.set('content-type', 'application/json')
  }
  init.headers = merged
  init.signal = AbortSignal.timeout(getTimeoutMs())
  return init
}

async function send(url: string, options: Record<string, unknown> = {}): Promise<AdapterResponse> {
  const response = await fetch(url, toFetchInit(options))
  return wrapResponse(response)
}

/**
 * Folio 的 SDK 请求适配器。
 *
 * `default` 必须是完整 fetch 签名（SDK 的 `instance` 暴露它），
 * 五个方法都走同一个 `send`，确保 UA / 超时 / 响应形态一致。
 * 泛型 `P` 按 SDK 的 IAdaptorRequestResponseType 契约声明，运行时形态由 wrapResponse 保证。
 */
export const folioAdapter: IRequestAdapter = Object.preventExtensions({
  default: send,
  get: <P = unknown>(url: string, options?: Record<string, unknown>) =>
    send(url, { ...options, method: 'GET' }) as AdapterResponseOf<P>,
  post: <P = unknown>(url: string, options: Record<string, unknown>) =>
    send(url, { ...options, method: 'POST' }) as AdapterResponseOf<P>,
  patch: <P = unknown>(url: string, options: Record<string, unknown>) =>
    send(url, { ...options, method: 'PATCH' }) as AdapterResponseOf<P>,
  put: <P = unknown>(url: string, options: Record<string, unknown>) =>
    send(url, { ...options, method: 'PUT' }) as AdapterResponseOf<P>,
  delete: <P = unknown>(url: string, options?: Record<string, unknown>) =>
    send(url, { ...options, method: 'DELETE' }) as AdapterResponseOf<P>,
  responseWrapper: {},
})
