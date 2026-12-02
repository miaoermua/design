/**
 * SDK 接入层（`@mx-space/api-client` 6.0.0）的运行时契约
 *
 * 这组测试**不 mock** `http.ts` / `sdk.ts` / `adapter.ts`，只在最底层
 * `globalThis.fetch` 处拦截：验证 SDK 的 proxy 从 `requestV2` 的参数一路透传到
 * 真实 fetch init 的内容，以及错误体回到 Folio 业务异常的映射。
 *
 * 为什么必须在 fetch 层断言：SDK 的 Controller 方法逐方法不透传 `next`（PoC 实测
 * `post.getList` / `note.getList` / `getTimeline` 都丢缓存），而通用 proxy 透传。
 * 走 proxy 这条路是本迁移的核心决定，这里就是它的回归锁。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchSpy = vi.fn()

beforeEach(() => {
  fetchSpy.mockReset()
  vi.stubGlobal('fetch', fetchSpy)
  vi.stubEnv('MX_SERVER_URL', 'https://api.example.com')
  vi.stubEnv('MX_MOCK', '')
  delete process.env.MX_MOCK
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/** 模拟 adapter 收到的 Response（SDK 的 wrapResponse 会读 content-type 决定解析） */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** 取某次调用里真实到达 fetch 的 (url, init) */
function lastFetchCall(): [string, RequestInit & { next?: unknown }] {
  const call = fetchSpy.mock.calls.at(-1)
  if (!call) throw new Error('fetch 未被调用')
  const [url, init] = call as [string, RequestInit & { next?: unknown }]
  return [String(url), init]
}

/** catch 到的值收窄为可断言的错误对象 */
function asErr(error: unknown): { name: string; message: string; status: number; body: unknown } {
  return error as { name: string; message: string; status: number; body: unknown }
}

// 每个用例都用干净的模块实例（sdk.ts 有单例缓存）
async function loadHttp() {
  vi.resetModules()
  return await import('@/lib/api/client/http')
}

describe('SDK client：endpoint 与 Controller', () => {
  it('endpoint 固定为 MX_SERVER_URL + /api/v2，不随 SDK 版本切换前缀', async () => {
    const { getSdkClient } = await loadSdk()
    expect(getSdkClient().endpoint).toBe('https://api.example.com/api/v2')
  })

  it('不注入 Controller，proxy 独立工作，且单例复用', async () => {
    const { getSdkClient, resetSdkClient } = await loadSdk()
    const a = getSdkClient()
    const b = getSdkClient()
    expect(a).toBe(b)
    // 未注入：访问 Controller 抛 SDK 自己的 ReferenceError（证明确实没注入）
    expect(() => a.post).toThrow(ReferenceError)
    // proxy 不依赖 Controller：仍能正常发请求
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    await expect(a.proxy('posts').get()).resolves.toEqual({ data: [] })
    expect(lastFetchCall()[0]).toBe('https://api.example.com/api/v2/posts')
    resetSdkClient()
    expect(getSdkClient()).not.toBe(a)
  })

  it('MX_SERVER_URL 缺失时抛 ConfigurationError，而不是发请求', async () => {
    vi.stubEnv('MX_SERVER_URL', '')
    const { getSdkClient } = await loadSdk()
    await expect(async () => getSdkClient()).rejects.toMatchObject({ name: 'ConfigurationError' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('proxy 路径：通用入口而非 Controller 方法', () => {
  it('GET 的 URL = endpoint + path + 查询串', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    const { requestV2 } = await loadHttp()
    await requestV2('/posts', { query: { page: 2, size: 10, year: 2025 } })
    const [url] = lastFetchCall()
    expect(url).toBe('https://api.example.com/api/v2/posts?page=2&size=10&year=2025')
  })

  it('查询参数：空值不发、数组逗号拼接（与迁移前 buildSearchParams 一致）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    const { requestV2 } = await loadHttp()
    await requestV2('/notes', {
      query: { page: 1, year: undefined, lang: '', tags: ['a', 'b'], size: null },
    })
    const [url] = lastFetchCall()
    const qs = new URL(url).searchParams
    expect(qs.get('page')).toBe('1')
    expect(qs.get('tags')).toBe('a,b')
    expect(qs.has('year')).toBe(false)
    expect(qs.has('lang')).toBe(false)
    expect(qs.has('size')).toBe(false)
  })

  it('带密码的查询串只进 URL，不进任何错误对象', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: 0, message: 'id: Invalid entity id' }, 422))
    const { requestV2 } = await loadHttp()
    const secret = 'SECRET-PASSWORD-123'
    try {
      await requestV2('/notes/some-id', { query: { password: secret } })
      throw new Error('应当抛错')
    } catch (error) {
      const e = error as { path: string; message: string; body: unknown }
      expect(e.path).toBe('/notes/some-id')
      expect(JSON.stringify(e.body)).not.toContain(secret)
      expect(e.message).not.toContain(secret)
    }
    // 密码确实发给了上游（这是契约：与 Shiro / Kami 同形）
    expect(lastFetchCall()[0]).toContain(`password=${secret}`)
  })

  it('POST 的 URL 无查询串，body 为 JSON，content-type 自动设置', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: 1 }))
    const { postV2 } = await loadHttp()
    await postV2('/comments/guest/ref-1', { author: 'a', content: 'hi' })
    const [url, init] = lastFetchCall()
    expect(url).toBe('https://api.example.com/api/v2/comments/guest/ref-1')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ author: 'a', content: 'hi' }))
    expect((init.headers as Headers).get('content-type')).toBe('application/json')
  })
})

describe('缓存透传：requestV2 的 revalidate / tags 到达真实 fetch', () => {
  it('显式 revalidate + tags 原样进入 fetch 的 next', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    const { requestV2 } = await loadHttp()
    await requestV2('/posts', { revalidate: 120, tags: ['posts', 'site'] })
    const [, init] = lastFetchCall()
    expect(init.next).toEqual({ revalidate: 120, tags: ['posts', 'site'] })
  })

  it('未指定 revalidate 时用默认 60 秒', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    const { requestV2 } = await loadHttp()
    await requestV2('/aggregate')
    const [, init] = lastFetchCall()
    expect(init.next).toEqual({ revalidate: 60, tags: undefined })
  })

  it('revalidate: 0 表示不缓存，必须原样传递而不是被默认值覆盖', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    const { requestV2 } = await loadHttp()
    await requestV2('/like_this', { revalidate: 0 })
    const [, init] = lastFetchCall()
    expect(init.next).toEqual({ revalidate: 0, tags: undefined })
  })

  it('POST 写操作使用 cache: no-store', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: 1 }))
    const { postV2 } = await loadHttp()
    await postV2('/like_this', {})
    const [, init] = lastFetchCall()
    expect(init.cache).toBe('no-store')
  })

  it('Repository 层的实际调用：posts / notes / timeline / aggregate 都带缓存', async () => {
    vi.resetModules()
    const posts = await import('@/lib/api/repositories/posts')
    const notes = await import('@/lib/api/repositories/notes')
    const site = await import('@/lib/api/repositories/site')
    const ok = () => jsonResponse({ data: [], pagination: {} })
    // 每次调用返回新的 Response：同一个 Response 对象只能读一次 body
    fetchSpy.mockImplementation(async () => ok())

    await posts.listArticles({ page: 1 })
    expect(lastFetchCall()[1].next).toMatchObject({ revalidate: expect.any(Number) })
    expect(lastFetchCall()[0]).toMatch(/\/api\/v2\/posts\?/)

    await notes.listDiaries({ page: 1 })
    expect(lastFetchCall()[0]).toMatch(/\/api\/v2\/notes\?/)
    expect(lastFetchCall()[1].next).toMatchObject({ tags: ['notes'] })

    await site.getTimeline({ year: 2026 })
    expect(lastFetchCall()[0]).toMatch(/\/api\/v2\/aggregate\/timeline\?/)

    await site.getSiteIdentity()
    expect(lastFetchCall()[0]).toBe('https://api.example.com/api/v2/aggregate')
    expect(lastFetchCall()[1].next).toEqual({ revalidate: 600, tags: ['site'] })
  })
})

describe('请求头与超时', () => {
  it('统一 UA 与 accept 由 adapter 注入', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({}))
    const { requestV2 } = await loadHttp()
    await requestV2('/aggregate')
    const headers = lastFetchCall()[1].headers as Headers
    expect(headers.get('user-agent')).toMatch(/^folio-theme\//)
    expect(headers.get('accept')).toBe('application/json')
  })

  it('带 AbortSignal（超时）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({}))
    const { requestV2 } = await loadHttp()
    await requestV2('/aggregate')
    expect(lastFetchCall()[1].signal).toBeInstanceOf(AbortSignal)
  })
})

describe('错误映射：SDK 直通的原始响应 → Folio 业务异常', () => {
  it('403 + code 14000 → PasswordRequiredError（Mock 响应，非真实后端）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ code: 14000, message: '需要密码' }, 403))
    const { requestV2 } = await loadHttp()
    const { PasswordRequiredError } = await import('@/lib/api/errors')
    await expect(requestV2('/notes/protected-id')).rejects.toBeInstanceOf(PasswordRequiredError)
  })

  it('403 但 code 不是 14000 → 普通 ApiError', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ code: 1, message: 'forbidden' }, 403))
    const { requestV2 } = await loadHttp()
    const { ApiError, PasswordRequiredError } = await import('@/lib/api/errors')
    const error = asErr(await requestV2('/notes/x').catch((e) => e))
    expect(error).toBeInstanceOf(ApiError)
    expect(error).not.toBeInstanceOf(PasswordRequiredError)
  })

  it('404 → NotFoundError', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ message: 'not found' }, 404))
    const { requestV2 } = await loadHttp()
    const { NotFoundError } = await import('@/lib/api/errors')
    await expect(requestV2('/posts/nope')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('422 + "id: Invalid" → NotFoundError（实体不存在，页面出 404）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: 0, message: 'id: Invalid entity id' }, 422))
    const { requestV2 } = await loadHttp()
    const { NotFoundError } = await import('@/lib/api/errors')
    await expect(requestV2('/notes/0')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('422 + "nid: Invalid" → NotFoundError', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: 0, message: 'nid: Invalid input' }, 422))
    const { requestV2 } = await loadHttp()
    const { NotFoundError } = await import('@/lib/api/errors')
    await expect(requestV2('/notes/nid/0')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('其他 422（参数错误）→ ApiError 继续冒泡，不被吞成 404', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ message: 'sortBy: Invalid input' }, 422))
    const { requestV2 } = await loadHttp()
    const { ApiError, NotFoundError } = await import('@/lib/api/errors')
    const error = asErr(await requestV2('/posts', { query: { sortBy: 'bogus' } }).catch((e) => e))
    expect(error).toBeInstanceOf(ApiError)
    expect(error).not.toBeInstanceOf(NotFoundError)
    expect(error.message).toBe('sortBy: Invalid input')
    expect(error.status).toBe(422)
  })

  it('扁平 { ok, message } 错误体的 message 被正确读出（SDK 默认会解析成空串）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ ok: 0, message: '服务不可用' }, 500))
    const { requestV2 } = await loadHttp()
    const error = asErr(await requestV2('/aggregate').catch((e) => e))
    expect(error.message).toBe('服务不可用')
    expect(error.status).toBe(500)
  })

  it('非 JSON 错误体（反代 HTML 页）保留原文前 200 字', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response('<html><body>502 Bad Gateway</body></html>', {
        status: 502,
        headers: { 'content-type': 'text/html' },
      }),
    )
    const { requestV2 } = await loadHttp()
    const error = asErr(await requestV2('/aggregate').catch((e) => e))
    expect(error.message).toContain('502 Bad Gateway')
    expect(error.status).toBe(502)
  })

  it('传输层失败（fetch 抛 TypeError）→ NetworkError，URL 裁掉查询串', async () => {
    fetchSpy.mockRejectedValueOnce(new TypeError('fetch failed'))
    const { requestV2 } = await loadHttp()
    const { NetworkError } = await import('@/lib/api/errors')
    const error = asErr(
      await requestV2('/notes/abc', { query: { password: 'SECRET' } }).catch((e) => e),
    )
    expect(error).toBeInstanceOf(NetworkError)
    expect(error.message).toContain('/notes/abc')
    expect(error.message).not.toContain('SECRET')
    expect(error.message).not.toContain('?')
  })
})

describe('响应形态：原始 body 不被 SDK 改写', () => {
  it('返回原始 snake_case（SDK 的默认 camelcaseKeys 被禁用）', async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        data: [{ id: '1', content_format: 'markdown', created_at: '2026-01-01' }],
        pagination: { current_page: 1, total_page: 3, has_next_page: true },
      }),
    )
    const { requestV2 } = await loadHttp()
    const body = await requestV2<{
      data: Record<string, unknown>[]
      pagination: Record<string, unknown>
    }>('/posts')
    expect(body.data[0]).toEqual({ id: '1', content_format: 'markdown', created_at: '2026-01-01' })
    expect(body.pagination).toEqual({ current_page: 1, total_page: 3, has_next_page: true })
    // 不应出现 camelCase 形态
    expect(body.data[0]).not.toHaveProperty('contentFormat')
    expect(body.pagination).not.toHaveProperty('currentPage')
  })

  it('裸对象响应（/aggregate）原样返回，不被 SDK 解包', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ user: { name: 'x' }, seo: {} }))
    const { requestV2 } = await loadHttp()
    const body = await requestV2<Record<string, unknown>>('/aggregate')
    expect(body).toEqual({ user: { name: 'x' }, seo: {} })
  })

  it('SDK 挂的 $raw / $meta 不可枚举，不影响 Object.keys / JSON 序列化', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [] }))
    const { requestV2 } = await loadHttp()
    const body = await requestV2<Record<string, unknown>>('/posts')
    expect(Object.keys(body)).toEqual(['data'])
    expect(JSON.stringify(body)).toBe('{"data":[]}')
  })

  it('出口剥离 SDK 元数据：$request / $raw / $meta / $serialized 全部不存在（含不可枚举）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ data: [{ id: '1' }] }))
    const { requestV2 } = await loadHttp()
    const body = await requestV2<Record<string, unknown>>('/posts', {
      query: { password: 'SECRET' },
    })
    // getOwnPropertyNames 连不可枚举属性一起查：SDK 的 $ 元数据是 defineProperty 挂的不可枚举 getter
    expect(Object.getOwnPropertyNames(body)).toEqual(['data'])
    for (const key of ['$request', '$raw', '$meta', '$serialized']) {
      expect((body as Record<string, unknown>)[key]).toBeUndefined()
      expect(Object.prototype.hasOwnProperty.call(body, key)).toBe(false)
    }
    // 可见数据完整保留
    expect((body.data as unknown[])[0]).toEqual({ id: '1' })
  })

  it('出口剥离对数组响应同样生效（SDK 对数组也挂 $ 元数据）', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse([{ id: 'a' }, { id: 'b' }]))
    const { requestV2 } = await loadHttp()
    const body = await requestV2<unknown[]>('/says')
    expect(Array.isArray(body)).toBe(true)
    expect(body).toHaveLength(2)
    for (const key of ['$request', '$raw', '$meta', '$serialized']) {
      expect(Object.prototype.hasOwnProperty.call(body, key)).toBe(false)
    }
  })
})

describe('Mock 分流：MX_MOCK=1 不经过 SDK', () => {
  beforeEach(() => {
    vi.stubEnv('MX_MOCK', '1')
  })

  it('Mock 命中时返回 fixture，且不触碰 fetch', async () => {
    const { requestV2 } = await loadHttp()
    const body = await requestV2<{ data?: unknown[] }>('/posts', { query: { page: 1 } })
    expect(Array.isArray(body.data)).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('Mock 未覆盖的接口抛 ApiError(404, source: mock)，不回退到真实请求', async () => {
    const { requestV2 } = await loadHttp()
    const error = asErr(await requestV2('/definitely/not/mocked').catch((e) => e))
    expect(error.name).toBe('ApiError')
    expect(error.status).toBe(404)
    expect(error.body).toEqual({ source: 'mock' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('Mock 模式下 MX_SERVER_URL 缺失也能工作（离线预览）', async () => {
    vi.stubEnv('MX_SERVER_URL', '')
    const { requestV2 } = await loadHttp()
    await expect(requestV2('/posts')).resolves.toBeTruthy()
  })
})

async function loadSdk() {
  vi.resetModules()
  return await import('@/lib/api/client/sdk')
}
