/**
 * HTTP 客户端（仅服务端使用）
 *
 * 职责边界：
 *   - 拼接 URL、查询参数；统一 UA；超时；错误体解析 —— 已交给 `@mx-space/api-client`
 *     （见 `sdk.ts` 与 `adapter.ts`），这里只保留 Folio 自己的语义层
 *   - Mock 分流（MX_MOCK）
 *   - 错误映射：SDK 抛出的原始响应 → Folio 业务异常
 *   - 不解释业务字段（那是 adapters 的事）
 *   - 不降级：任何非 2xx 都抛错，绝不返回空数组冒充成功
 *
 * 只在 Server Components / Route Handlers / 测试中调用；浏览器永远不直连后端。
 */

import { API_PREFIX, getDefaultRevalidate, getServerUrl, isMockMode } from '../config'
import { ApiError, NetworkError, NotFoundError, PasswordRequiredError } from '../errors'
import { getMockMutation, getMockResponse } from '../mock/handlers'
import { getSdkClient } from './sdk'
import type { V2ErrorBody } from '../contracts/v2/common'

/** 日记密码保护的业务码（core: ErrorCodeEnum.NoteForbidden） */
const NOTE_FORBIDDEN_CODE = 14000

/**
 * 上游对「id / nid 本身不合法」返回 422 时的报文形态（实测 core 12.x）：
 *
 *   GET /api/v2/notes/0    → 422 `{"message":"id: Invalid entity id"}`
 *   GET /api/v2/notes/nid/0 → 422 `{"message":"nid: Invalid input"}`
 *
 * 这类 422 对调用方的语义是「你要的这个实体不存在」，与 404 同义，页面应当
 * 出 404 而不是 500。但**不能把所有 422 都当 404**——`sortBy=publishedAt`
 * 这类参数错误同样返回 422（`sortBy: Invalid input`），那是调用方写错了请求，
 * 必须继续以 ApiError 冒泡，否则会被静默吞成「查无此页」。
 *
 * 因此只认「字段名恰好是 id 或 nid」且「错误性质是 Invalid」的报文。
 */
const INVALID_ENTITY_ID = /^(?:id|nid):\s*Invalid\b/i

/**
 * 去掉 URL 的查询串与片段，只留 origin + path。
 *
 * 为什么需要：NetworkError 的消息里曾拼的是完整 URL（`请求失败：GET ${url}`），
 * 而 `GET /notes/:id?password=…` 正是密码保护的日记详情——一旦网络异常，
 * 这条消息会进 `error.tsx` 的页面、服务器日志与前端控制台，密码就跟着走了。
 *
 * 查询串本身对排障价值很低（上游只接受固定的几个参数），路径已经足够定位，
 * 所以这里一律裁掉，不做「只删 password 参数」这种需要持续维护的白名单。
 *
 * 注：SDK 自己的 RequestError.path 已裁掉 query string；这里保留是因为
 * NetworkError 由本层构造，不经过 SDK 的错误对象。
 */
export function redactUrl(raw: string): string {
  const cut = raw.search(/[?#]/)
  return cut === -1 ? raw : raw.slice(0, cut)
}

export type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions {
  query?: Record<string, QueryValue | QueryValue[]>
  /** 秒；默认 60。0 表示不缓存 */
  revalidate?: number
  /** 用于 on-demand 失效的 cache tag */
  tags?: string[]
}

/**
 * 把 Folio 的 `query` 归一为 SDK 的 `params`。
 *
 * SDK 的 `handleSearchParams` 会跳过 undefined / null，但会把空串与空数组
 * 序列化成 `?key=`；这里提前剔除，保持与迁移前 `buildSearchParams` 一致的行为：
 * 空值不发、数组逗号拼接。
 */
function toSdkParams(query: RequestOptions['query']): Record<string, string> {
  const params: Record<string, string> = {}
  if (!query) return params
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      if (value.length === 0) continue
      params[key] = value.join(',')
      continue
    }
    params[key] = String(value)
  }
  return params
}

/** SDK 透传的 RSC 缓存提示：与迁移前 `fetch(url, { next })` 的字段一一对应 */
/**
 * SDK 的 proxy 以「无前导斜杠的相对路径」寻址（Controller 内部是 `this.base = "posts"`），
 * 其 `resolveFullPath` 会给不以 `/` 开头的 path 补一个 `/` 再拼到 endpoint 后面；
 * 若传入 `/posts` 就会拼成 `//posts`。Folio 的 repository 约定 path 以 `/` 开头
 * （与 Mock handlers、错误对象的 `path` 字段一致），所以只在进入 SDK 时剥掉。
 */
function toSdkPath(path: string): string {
  return path.replace(/^\/+/, '')
}

function toNextOptions(options: RequestOptions): {
  next: { revalidate: number; tags?: string[] }
} {
  return {
    next: {
      revalidate: options.revalidate ?? getDefaultRevalidate(),
      tags: options.tags,
    },
  }
}

function parseErrorBody(body: unknown): { code: number | string | null; message: string | null } {
  if (!body || typeof body !== 'object') return { code: null, message: null }
  const candidate = body as V2ErrorBody
  const code =
    typeof candidate.code === 'number' || typeof candidate.code === 'string' ? candidate.code : null
  const message = typeof candidate.message === 'string' ? candidate.message : null
  return { code, message }
}

/**
 * 剥掉 SDK 挂在响应对象上的不可枚举元数据（`$raw` / `$request` / `$meta` / `$serialized`）。
 *
 * 为什么要剥：实测 SDK 的 `$request.options.params` **原样保留请求参数**，包括
 * `GET /notes/:id?password=…` 的密码。它是不可枚举 getter，`JSON.stringify` / `console.log`
 * / 展开拷贝都不会带出来，所以没有被动泄漏；但只要有人写一句
 * `console.log(res.$request)` 就会把密码送进服务端日志。
 * Folio 没有任何代码读这些元数据，所以在接入层出口统一剥掉，让这条路径不存在。
 *
 * 浅拷贝与 SDK 自己的包装方式一致（对象 `{ ...obj }`、数组 `[...arr]`），可见字段不变。
 */
function stripSdkMeta<T>(value: T): T {
  if (Array.isArray(value)) return [...value] as T
  if (value && typeof value === 'object') return { ...value } as T
  return value
}

/**
 * 请求 `GET /api/v2<path>`
 *
 * @throws {ConfigurationError} 部署配置缺失
 * @throws {NotFoundError} 404
 * @throws {PasswordRequiredError} 日记密码保护（403 + code 14000）
 * @throws {ApiError} 其余非 2xx
 * @throws {NetworkError} 连接/超时/DNS
 */
export async function requestV2<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const params = toSdkParams(options.query)

  if (isMockMode()) {
    const mocked = getMockResponse(path, new URLSearchParams(params))
    if (!mocked) {
      throw new ApiError(`Mock 未覆盖该接口：GET ${path}`, {
        status: 404,
        path,
        body: { source: 'mock' },
      })
    }
    if (mocked.status >= 400) throwMappedError(path, mocked.status, mocked.body)
    return mocked.body as T
  }

  const url = `${getServerUrl()}${API_PREFIX}${path}`
  let response: unknown
  try {
    response = await getSdkClient()
      .proxy(toSdkPath(path))
      .get({
        params,
        ...toNextOptions(options),
      })
  } catch (error) {
    throwToMappedOrNetwork(path, url, error)
  }
  return stripSdkMeta(response) as T
}

/**
 * 请求 `POST /api/v2<path>`
 *
 * 写操作只允许在 Route Handler 里调用：浏览器不直连后端，主题的网络边界不变。
 * 写操作不缓存（`no-store`），失败语义与 `requestV2` 一致。
 */
export async function postV2<T>(path: string, body: unknown): Promise<T> {
  if (isMockMode()) {
    const mocked = getMockMutation(path, body)
    if (!mocked) {
      throw new ApiError(`Mock 未覆盖该接口：POST ${path}`, {
        status: 404,
        path,
        body: { source: 'mock' },
      })
    }
    if (mocked.status >= 400) throwMappedError(path, mocked.status, mocked.body)
    return mocked.body as T
  }

  const url = `${getServerUrl()}${API_PREFIX}${path}`
  let response: unknown
  try {
    response = await getSdkClient()
      .proxy(toSdkPath(path))
      .post({
        data: body as Record<string, unknown>,
        cache: 'no-store',
      })
  } catch (error) {
    throwToMappedOrNetwork(path, url, error)
  }
  return stripSdkMeta(response) as T
}

/**
 * SDK 的 `customThrowResponseError` 把 adapter reject 的对象原样抛出：
 *   - HTTP 层错误：`{ status, data: <解析后的错误体>, ok: false, ... }`
 *   - 传输层错误：fetch 自身抛的 TypeError / AbortError（无 status）
 * 前者交给 `throwMappedError`，后者包成 `NetworkError`。
 */
function throwToMappedOrNetwork(path: string, url: string, error: unknown): never {
  if (isTransportError(error)) {
    throw new NetworkError(`请求失败：${redactUrl(url)}`, { path, cause: error })
  }
  const { status, data } = error as { status: number; data: unknown }
  throwMappedError(path, status, data)
}

/** 有数字 status 的是 HTTP 响应；其余（TypeError、AbortError 等）是传输层失败 */
function isTransportError(error: unknown): boolean {
  return (
    !error ||
    typeof error !== 'object' ||
    typeof (error as { status?: unknown }).status !== 'number'
  )
}

function throwMappedError(path: string, status: number, body: unknown): never {
  const { code, message } = parseErrorBody(body)

  if (status === 403 && code === NOTE_FORBIDDEN_CODE) {
    throw new PasswordRequiredError({ path, body })
  }

  if (status === 404) {
    throw new NotFoundError(message ?? `资源不存在：${path}`, { path, body })
  }

  /*
   * 422 只在「id / nid 非法」时转为 NotFoundError，其余 422 原样冒泡。
   * 判断依据是报文前缀，见 INVALID_ENTITY_ID 的注释。
   */
  if (status === 422 && message && INVALID_ENTITY_ID.test(message)) {
    throw new NotFoundError(message, { path, body })
  }

  if (!message && typeof body === 'string' && body.trim()) {
    throw new ApiError(body.slice(0, 200), { status, code, path, body })
  }

  throw new ApiError(message ?? `接口返回 ${status}`, { status, code, path, body })
}
