/**
 * Mock 路由（仅 MX_MOCK=1）
 *
 * 在 HTTP 客户端的 fetch 之前拦截，用与线上完全相同的响应形状返回，
 * 因此 adapters / repositories / 页面 / 测试走的是同一条代码路径。
 */

import type { V2Pagination } from '../contracts/v2/common'
import type { V2CategoryDetail } from '../contracts/v2/taxonomy'
import {
  mockAggregate,
  mockCategories,
  mockLinks,
  mockNoteDetail,
  mockNotes,
  mockPages,
  mockPostDetail,
  mockPosts,
  mockProjects,
  mockRecently,
  mockSays,
  mockTagSums,
  mockThemeSnippet,
  mockTopics,
} from './fixtures'

interface MockResponse {
  status: number
  body: unknown
}

function toPositiveInt(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function paginate<T>(
  rows: T[],
  page: number,
  size: number,
): { data: T[]; pagination: V2Pagination } {
  const safeSize = Math.min(50, Math.max(1, size))
  const total = rows.length
  const total_page = Math.max(1, Math.ceil(total / safeSize))
  const current_page = Math.min(Math.max(1, page), total_page)
  const start = (current_page - 1) * safeSize
  return {
    data: rows.slice(start, start + safeSize),
    pagination: {
      current_page,
      total_page,
      total,
      size: safeSize,
      has_next_page: current_page < total_page,
      has_prev_page: current_page > 1,
    },
  }
}

function notFound(path: string): MockResponse {
  return { status: 404, body: { ok: 0, message: `Mock 未覆盖：${path}` } }
}

function filterByYear<T extends { created_at: string }>(rows: T[], year: string | null): T[] {
  if (!year) return rows
  return rows.filter((row) => row.created_at.slice(0, 4) === year)
}

export function getMockResponse(path: string, params: URLSearchParams): MockResponse | null {
  const page = toPositiveInt(params.get('page'), 1)
  const size = toPositiveInt(params.get('size'), 10)
  const year = params.get('year')

  if (path === '/aggregate') return { status: 200, body: mockAggregate }

  if (path === '/aggregate/timeline') {
    const type = params.get('type')
    return {
      status: 200,
      body: {
        data: {
          posts: type === '1' ? [] : filterByYear(mockPosts, year),
          notes: type === '0' ? [] : filterByYear(mockNotes, year),
        },
      },
    }
  }

  if (path === '/posts') {
    // 线上 v2 只认 year / categoryIds（tag 会被忽略），mock 保持一致
    const categoryIds = (params.get('categoryIds') ?? '').split(',').filter(Boolean)
    const rows = filterByYear(mockPosts, year).filter(
      (row) =>
        categoryIds.length === 0 || (row.category ? categoryIds.includes(row.category.id) : false),
    )
    // 与 Core v12.10.0 的 truncate 行为一致：按字符截断 text，并丢弃 lexical content。
    // 离线预览因此和真实后端一样，不会把整篇正文塞进列表 DOM。
    const truncate = Number.parseInt(params.get('truncate') ?? '', 10)
    const trimmed =
      Number.isFinite(truncate) && truncate > 0
        ? rows.map((row) => ({
            ...row,
            text: row.text ? row.text.slice(0, truncate) : row.text,
            content: null,
          }))
        : rows
    return { status: 200, body: paginate(trimmed, page, size) }
  }

  const postMatch = /^\/posts\/([^/]+)\/([^/]+)$/.exec(path)
  if (postMatch) {
    const row = mockPostDetail(
      decodeURIComponent(postMatch[1] ?? ''),
      decodeURIComponent(postMatch[2] ?? ''),
    )
    return row
      ? { status: 200, body: row }
      : { status: 404, body: { ok: 0, message: '文章不存在' } }
  }

  if (path === '/notes') {
    const rows = filterByYear(mockNotes, year).map((row) => ({
      ...row,
      text: row.has_password ? '' : row.text,
    }))
    return { status: 200, body: paginate(rows, page, size) }
  }

  const nidMatch = /^\/notes\/nid\/(\d+)$/.exec(path)
  if (nidMatch) {
    const result = mockNoteDetail(String(nidMatch[1]))
    if (!result) return notFound(path)
    // 错误响应（403 密码保护等）原样透传，不包 data
    if (result.status >= 400) return result
    /*
     * ⚠️ 线上这个端点是 `{ data: 日记, next: … }`，而 `/notes/:id` 返回裸对象。
     * mock 必须复制这个差异——本文件开头的承诺就是「与线上完全相同的响应形状」。
     * 之前 mock 返回裸对象，于是「真实端点多包了一层」在离线预览里完全看不出来，
     * 直到接真后端才发现详情页读不到字段。
     */
    return { status: 200, body: { data: result.body, next: null } }
  }

  // 专栏：列表与「按专栏取日记」（线上只认 entity id）
  if (path === '/topics/all') return { status: 200, body: { data: mockTopics } }

  /*
   * `/notes/list/:id` —— 当前日记的「上下各 n/2 篇」（详情页左侧的历史日记）。
   *
   * 必须排在下面通用的 `/notes/:id` **之前**：`list` 不是 id，
   * 落到通用分支会按 id 查单篇，返回 404。
   *
   * 形状照抄 core 的 `getNoteList`：只回标题级字段（不含正文），
   * 结果里**包含当前这篇**，按 created_at 倒序。
   */
  const noteListMatch = /^\/notes\/list\/([^/]+)$/.exec(path)
  if (noteListMatch) {
    const id = decodeURIComponent(noteListMatch[1] ?? '')
    const current = mockNotes.find((row) => String(row.id) === id || String(row.nid) === id)
    // core：当前日记不存在 / 未发布 / 受密码保护时返回空数组（200），不是 404
    if (!current || current.has_password) return { status: 200, body: { data: [] } }

    const half = size >> 1
    const ordered = [...mockNotes]
      .filter((row) => !row.has_password && row.is_published !== false)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    const index = ordered.findIndex((row) => row.id === current.id)
    const from = Math.max(0, index - (half - 1))
    const rows = ordered.slice(from, from + Math.max(1, half * 2 - 1)).map((row) => ({
      id: row.id,
      title: row.title,
      nid: row.nid,
      slug: row.slug,
      is_published: row.is_published,
      created_at: row.created_at,
    }))
    return { status: 200, body: { data: rows } }
  }

  const topicNotesMatch = /^\/notes\/topics\/([^/]+)$/.exec(path)
  if (topicNotesMatch) {
    const topicId = decodeURIComponent(topicNotesMatch[1] ?? '')
    const rows = mockNotes.filter((row) => row.topic_id === topicId || row.topic?.id === topicId)
    return { status: 200, body: paginate(rows, page, size) }
  }

  if (path === '/subscribe/status') {
    return {
      status: 200,
      body: {
        enable: true,
        bit_map: { post_c: 2, note_c: 1 },
        allow_bits: [2, 1],
        allow_types: ['note_c', 'post_c'],
      },
    }
  }

  const noteMatch = /^\/notes\/([^/]+)$/.exec(path)
  if (noteMatch) return mockNoteDetail(String(noteMatch[1])) ?? notFound(path)

  if (path === '/categories') {
    if (params.get('type') === '1') return { status: 200, body: { data: mockTagSums } }
    return { status: 200, body: { data: mockCategories } }
  }

  const categoryMatch = /^\/categories\/([^/]+)$/.exec(path)
  if (categoryMatch) {
    const key = decodeURIComponent(categoryMatch[1] ?? '')

    if (params.get('tag') === 'true') {
      const rows = mockPosts.filter((row) => (row.tags ?? []).includes(key))
      return { status: 200, body: { tag: key, data: rows } }
    }

    const category = mockCategories.find((item) => item.slug === key || item.id === key)
    if (!category) return { status: 404, body: { ok: 0, message: '分类不存在' } }

    const children = mockPosts.filter((row) => row.category?.slug === category.slug)
    const detail: V2CategoryDetail = {
      ...category,
      count: children.length,
      children,
    }
    return { status: 200, body: { data: detail } }
  }

  if (path === '/search') {
    const keyword = (params.get('keyword') ?? '').trim()
    if (!keyword) return { status: 200, body: paginate([], page, size) }

    const hits = mockPosts
      .filter((row) => row.title.includes(keyword) || (row.text ?? '').includes(keyword))
      .map((row) => ({
        id: row.id,
        type: 'post' as const,
        slug: row.slug,
        title: row.title,
        category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
        created_at: row.created_at,
        highlight: {
          snippet: buildSnippet(toPlainText(row.text ?? ''), keyword),
          title: row.title,
        },
      }))
    return { status: 200, body: paginate(hits, page, size) }
  }

  if (path === '/links/audit') return { status: 200, body: { can: true } }

  if (path === '/links/all') return { status: 200, body: { data: mockLinks } }

  /*
   * 房间人数（页脚预览的数据源）。
   *
   * mock 没有真实网关，任何房间都不可能有人：返回**空房间**而不是编造访客，
   * 预览于是走「暂无其他访客」这条真实分支。形状与线上一致：单数 `activity`，
   * 人数键名已完成 snake_case（`article_<id>`）。
   */
  if (path === '/activity/rooms') {
    return {
      status: 200,
      body: {
        rooms: [],
        room_count: {},
        objects: { posts: [], notes: [], pages: [], recentlies: [] },
      },
    }
  }

  // 主题 Snippet：真实后端返回 js-yaml 解析后的对象，mock 直接返回同形状对象。
  // 只有 folio / kami 之外的名字才 404，用来在测试里验证降级路径。
  const themeSnippetMatch = /^\/snippets\/theme\/([^/]+)$/.exec(path)
  if (themeSnippetMatch) {
    const themeName = decodeURIComponent(themeSnippetMatch[1] ?? '')
    if (themeName === 'folio' || themeName === 'kami') {
      return { status: 200, body: mockThemeSnippet }
    }
    return { status: 404, body: { ok: 0, code: 11003, message: 'Snippet 不存在' } }
  }

  // 独立页面列表：线上是 { data, pagination }，mock 保持同一形状。
  // 主题不渲染索引页，但导航里「页面」目录的子项要读这个端点。
  if (path === '/pages') {
    const rows = [...mockPages].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    return { status: 200, body: paginate(rows, page, size) }
  }

  const pageMatch = /^\/pages\/slug\/([^/]+)$/.exec(path)
  if (pageMatch) {
    const slug = decodeURIComponent(pageMatch[1] ?? '')
    const row = mockPages.find((item) => item.slug === slug)
    return row ? { status: 200, body: row } : notFound(path)
  }

  if (path === '/says') return { status: 200, body: paginate(mockSays, page, size) }

  if (path === '/recently') {
    const before = params.get('before')
    const start = before ? mockRecently.findIndex((row) => row.id === before) + 1 : 0
    return { status: 200, body: { data: mockRecently.slice(start, start + size) } }
  }

  if (/^\/recently\/attitude\/[^/]+$/.test(path)) return { status: 200, body: { code: 1 } }

  const recentlyMatch = /^\/recently\/([^/]+)$/.exec(path)
  if (recentlyMatch) {
    // 与 core 一致：不存在时是 200 + null，不是 404
    return { status: 200, body: mockRecently.find((row) => row.id === recentlyMatch[1]) ?? null }
  }

  if (path === '/projects') return { status: 200, body: paginate(mockProjects, page, size) }

  return null
}

/**
 * 写操作 mock（仅 `MX_MOCK=1`）
 *
 * 与读接口一样只回放真实形状：core 的 `POST /activity/like` 与 `POST /subscribe`
 * 成功时都是 `{ ok: 1, data: ... }`，失败时 `ok: 0` + message。
 */
export function getMockMutation(path: string, body: unknown): MockResponse | null {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>

  if (path === '/links/audit') {
    const author = typeof payload.author === 'string' ? payload.author.trim() : ''
    const name = typeof payload.name === 'string' ? payload.name.trim() : ''
    const url = typeof payload.url === 'string' ? payload.url.trim() : ''
    let parsedUrl: URL | null = null
    try {
      parsedUrl = new URL(url)
    } catch {
      parsedUrl = null
    }

    const validOptionalUrl = (value: unknown, maxLength: number) => {
      if (value === undefined || value === null || value === '') return true
      if (typeof value !== 'string' || value.length > maxLength) return false
      try {
        return new URL(value).protocol === 'https:'
      } catch {
        return false
      }
    }
    const email = payload.email
    const description = payload.description
    const validEmail =
      email === undefined ||
      email === null ||
      email === '' ||
      (typeof email === 'string' && email.length <= 50 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    const validDescription =
      description === undefined ||
      description === null ||
      (typeof description === 'string' && description.length <= 50)

    if (
      !author ||
      author.length > 20 ||
      !name ||
      name.length > 20 ||
      !url ||
      url.length === 0 ||
      !parsedUrl ||
      parsedUrl.protocol !== 'https:' ||
      !validOptionalUrl(payload.avatar, 200) ||
      !validEmail ||
      !validDescription
    ) {
      return { status: 400, body: { ok: 0, message: '友链申请字段不合法' } }
    }
    return { status: 200, body: { ok: 1, data: null } }
  }

  if (path === '/activity/like') {
    const id = typeof payload.id === 'string' ? payload.id.trim() : ''
    const type = payload.type
    if (!id || (type !== 'Post' && type !== 'Note')) {
      return { status: 400, body: { ok: 0, message: 'id 与 type 不合法' } }
    }
    return { status: 200, body: { ok: 1, data: true } }
  }

  if (path === '/subscribe') {
    const email = typeof payload.email === 'string' ? payload.email.trim() : ''
    const types = Array.isArray(payload.types) ? payload.types : []
    if (!email.includes('@') || types.length === 0) {
      return { status: 400, body: { ok: 0, message: '邮箱或订阅类型不合法' } }
    }
    return { status: 200, body: { ok: 1, data: true } }
  }

  return null
}

/** 与后端一致：命中片段用 <mark> 包裹 */
function buildSnippet(text: string, keyword: string): string | undefined {
  const index = text.indexOf(keyword)
  if (index < 0) return undefined
  const start = Math.max(0, index - 40)
  const end = Math.min(text.length, index + keyword.length + 60)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < text.length ? '…' : ''
  return `${prefix}${escapeHtml(text.slice(start, index))}<mark>${escapeHtml(keyword)}</mark>${escapeHtml(text.slice(index + keyword.length, end))}${suffix}`
}

/**
 * 搜索片段用的纯文本：真实后端返回的是正文切片，mock 的正文是 Markdown，
 * 直接切会把 `##`、`**`、图片语法一起带进结果里。先在纯文本副本上定位，
 * 再回原文切片，保留可读的上下文。
 */
function toPlainText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\n', ' ')
}
