/**
 * 站内路由构造器
 *
 * 所有 URL 形状集中在这里，避免组件里散落模板字符串。
 * 文章详情路由是 `/posts/:category/:slug`——与上游 core 的 `UrlBuilderService`、
 * Shiro / Kami 完全同形，因此 feed 不再需要把 `/posts/...` 改写成本主题的路径。
 * 分类缺失的文章没有可访问地址。
 */

export function articlePath(categorySlug: string | null | undefined, slug: string): string | null {
  if (!categorySlug) return null
  return `/posts/${encodeURIComponent(categorySlug)}/${encodeURIComponent(slug)}`
}

/**
 * 日记详情：`/notes/:nid`。
 *
 * 用**自增 nid** 而不是雪花 id，是为了与 Shiro / Kami 的 `/notes/:nid` 约定
 * 一致——上游 RSS、`UrlBuilderService.build()` 产出的就是这种地址，站点路由
 * 与它同形之后，feed 不再需要维护 `nid → 雪花 id` 的映射表。
 *
 * `nid` 是后端稳定字段（`Diary.nid`），与雪花 `id` 一一对应。雪花 id 仍留在
 * 数据层给点赞/评论用（`ActivityType` 认的是它），只是不再出现在 URL 里。
 */
export function notePath(nid: number | string): string {
  return `/notes/${encodeURIComponent(String(nid))}`
}

/**
 * 日记时间线（全部日记 + 专栏筛选）。
 *
 * `/notes` 是「最新一篇」的入口，不承载列表；列表在这条静态路由上，承接
 * 分页与 `?topic=`。任何「看全部」的地方都必须指向这里——指回 `/notes`
 * 会落到最新一篇，入口语义就断了。
 *
 * `list` 是静态段，优先于 `/notes/[nid]` 匹配；nid 是纯数字，不会与它撞车。
 */
export const NOTE_LIST_PATH = '/notes/list'

/** 时间线地址；传 topic 时带筛选参数 */
export function noteListPath(topicId?: string | null): string {
  return topicId ? `${NOTE_LIST_PATH}?topic=${encodeURIComponent(topicId)}` : NOTE_LIST_PATH
}

/** 日记专栏列表：`/notes/series/:slug`。
 *
 * 专栏在后端有独立 slug（如 `unboxing`），前端应直接用 slug 构造 URL，
 * 而不是把 topic id 暴露在地址栏。进入专栏页后按 topic id 取日记列表：
 * 先按 slug 反查 topic id，再走 `GET /notes/topics/:id`。
 */
export const NOTE_SERIES_PATH = '/notes/series'

export function noteSeriesPath(slug: string): string {
  return `${NOTE_SERIES_PATH}/${encodeURIComponent(slug)}`
}

export function tagPath(name: string): string {
  return `/tags/${encodeURIComponent(name)}`
}

export function categoryPath(slug: string): string {
  return `/categories/${encodeURIComponent(slug)}`
}

/**
 * 独立页面详情（顶层路径）。
 *
 * 所有独立页面（含 slug=about）都走顶层 `/:slug`，不再有 `/pages` 前缀。
 * 旧 `/pages/:slug` 由 next.config.ts 的 308 重定向到顶层，外部链接与收藏
 * 继续有效。顶层动态路由的段优先级低于静态路由，因此 `/articles`、`/feed`
 * 等系统路由不受影响。
 */
export function pagePath(slug: string): string {
  return `/${encodeURIComponent(slug)}`
}

export const THINKING_PATH = '/thinking'

/** 单条思考。地址与 core 评论通知邮件里的链接同形，不能改 */
export function thinkingPath(id: string): string {
  return `${THINKING_PATH}/${encodeURIComponent(id)}`
}

/** 在保留既有查询参数的条件下替换 page */
export function pageHref(
  basePath: string,
  page: number,
  current?: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(current ?? {})) {
    if (value) params.set(key, value)
  }
  if (page > 1) params.set('page', String(page))
  else params.delete('page')
  const query = params.toString()
  return query ? `${basePath}?${query}` : basePath
}
