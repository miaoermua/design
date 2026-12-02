/**
 * SDK 接入层集成测试：真实后端 + Mock 响应
 *
 * 与 `sdk-adapter.test.ts` 的分工：
 *   - sdk-adapter.test.ts：拦截 fetch，验证「到达 fetch 的 options」与「错误映射」
 *   - 本文件：不拦截 fetch，让 SDK 真的发到 api.miaoer.net，验证端到端取数
 *
 * 真实后端测试需要网络与 MX_SERVER_URL；CI 无网时自动跳过（skipIf）。
 * 密码保护日记（403 + 14000）线上没有真实样本，**只用 Mock 响应验证**，
 * 不声称已完成真实后端验证。
 */

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const REAL_BACKEND = 'https://api.miaoer.net'
const canReachBackend = await (async () => {
  try {
    const r = await fetch(`${REAL_BACKEND}/api/v2/aggregate`, {
      signal: AbortSignal.timeout(5000),
    })
    return r.ok
  } catch {
    return false
  }
})()

beforeEach(() => {
  vi.stubEnv('MX_SERVER_URL', REAL_BACKEND)
  delete process.env.MX_MOCK
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

/** 加载干净的 repository 模块（sdk.ts 单例随之重建） */
async function loadRepos() {
  vi.resetModules()
  return {
    posts: await import('@/lib/api/repositories/posts'),
    notes: await import('@/lib/api/repositories/notes'),
    site: await import('@/lib/api/repositories/site'),
    comments: await import('@/lib/api/repositories/comments'),
    errors: await import('@/lib/api/errors'),
  }
}

describe.skipIf(!canReachBackend)('真实后端：api.miaoer.net/api/v2', () => {
  it('文章列表：SDK proxy → 线上 v2 → adapter → Domain', async () => {
    const { posts } = await loadRepos()
    const result = await posts.listArticles({ page: 1, size: 3 })
    expect(result.items.length).toBeGreaterThan(0)
    expect(result.items.length).toBeLessThanOrEqual(3)
    const first = result.items[0]
    // Domain 字段已由 adapter 从 snake_case（created_at）归一为 createdAt
    expect(first.id).toBeTruthy()
    expect(first.title).toBeTruthy()
    expect(typeof first.createdAt).toBe('string')
    expect(result.pagination.page).toBe(1)
    expect(result.pagination.total).toBeGreaterThan(0)
  })

  it('日记列表：分页字段 current_page / total_page 被 adapter 正确读取', async () => {
    const { notes } = await loadRepos()
    const result = await notes.listDiaries({ page: 1, size: 2 })
    expect(result.items.length).toBeGreaterThan(0)
    expect(result.pagination.page).toBe(1)
    expect(result.pagination.totalPages).toBeGreaterThanOrEqual(1)
    expect(typeof result.pagination.hasNext).toBe('boolean')
  })

  it('聚合数据：裸对象响应不经 SDK 解包，expectObject 拿到原始 body', async () => {
    const { site } = await loadRepos()
    const identity = await site.getSiteIdentity()
    expect(identity).toBeTruthy()
    expect(identity?.title).toBeTruthy()
    expect(identity?.owner.name).toBeTruthy()
  })

  it('带 tags 与 revalidate 的请求：真实 fetch 收到 next（通过 spy 旁路验证）', async () => {
    const { site } = await loadRepos()
    const realFetch = globalThis.fetch
    const spy = vi.fn((input: RequestInfo | URL, init?: RequestInit) => realFetch(input, init))
    vi.stubGlobal('fetch', spy)
    await site.getSiteIdentity()
    const init = spy.mock.calls[0]?.[1] as RequestInit & { next?: unknown }
    expect(init.next).toEqual({ revalidate: 600, tags: ['site'] })
  })

  it('不存在的 slug：线上 422 "id: Invalid" → NotFoundError（页面出 404）', async () => {
    const { notes, errors } = await loadRepos()
    // 用日记详情触发：线上对 id=0 返回 422 "id: Invalid entity id"
    const error = await notes.getDiary('0').catch((e) => e)
    expect(error).toBeInstanceOf(errors.NotFoundError)
  })
})

describe('Mock 响应：密码保护日记（线上无真实样本）', () => {
  beforeEach(() => {
    vi.stubEnv('MX_SERVER_URL', 'https://mocked.invalid')
    vi.stubGlobal('fetch', vi.fn())
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('403 + code 14000 → PasswordRequiredError，经 repository 冒泡到调用方', async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 14000, message: '需要密码' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }),
    )
    const { notes, errors } = await loadRepos()
    const error = await notes.getDiary('protected-id', 'wrong').catch((e) => e)
    expect(error).toBeInstanceOf(errors.PasswordRequiredError)
    expect(error.status).toBe(403)
    expect(error.code).toBe(14000)
    // 密码进了请求（契约），但不进错误对象
    expect(JSON.stringify(error.body)).not.toContain('wrong')
    expect(error.message).not.toContain('wrong')
    const url = String(fetchMock.mock.calls[0]?.[0])
    expect(url).toContain('password=wrong')
  })

  it('密码正确时 revalidate 为 0（不缓存受保护内容）', async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: 'n1', title: 't', created_at: '2026-01-01', weather: '' }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      ),
    )
    const { notes } = await loadRepos()
    await notes.getDiary('protected-id', 'correct-pw')
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit & { next?: unknown }
    expect(init.next).toMatchObject({ revalidate: 0 })
  })
})

describe('Mock 模式：MX_MOCK=1 下相同业务调用', () => {
  beforeEach(() => {
    vi.stubEnv('MX_MOCK', '1')
    vi.stubGlobal('fetch', vi.fn())
  })

  it('文章列表 / 日记列表 / 聚合 在 Mock 模式下返回 fixture 且不触碰 fetch', async () => {
    const { posts, notes, site } = await loadRepos()
    const articles = await posts.listArticles({ page: 1 })
    expect(articles.items.length).toBeGreaterThan(0)

    const diaries = await notes.listDiaries({ page: 1 })
    expect(diaries.items.length).toBeGreaterThan(0)

    const identity = await site.getSiteIdentity()
    expect(identity?.title).toBeTruthy()

    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('Mock 与真实请求共用同一套 Adapter：Domain 形状一致', async () => {
    const { posts } = await loadRepos()
    const mocked = await posts.listArticles({ page: 1, size: 1 })
    const item = mocked.items[0]
    // 这些是 Domain 层承诺的字段，无论数据来自 fixture 还是线上都必须存在
    expect(item).toHaveProperty('id')
    expect(item).toHaveProperty('title')
    expect(item).toHaveProperty('createdAt')
    expect(item).toHaveProperty('summary')
  })
})
