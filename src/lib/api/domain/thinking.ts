import type { EnrichmentResult } from './enrichment'

/** 思考关联的一篇内容 */
export interface ThinkingRef {
  /** 关联到另一条思考时没有标题 */
  title: string | null
  href: string
}

/** 思考 — 前端领域模型（core 的 recently） */
export interface Thinking {
  id: string
  /** Markdown 源码 */
  content: string
  createdAt: string
  likes: number
  commentCount: number
  allowComment: boolean
  ref: ThinkingRef | null
  /** 独占一行的链接用它出卡片 */
  enrichments: Record<string, EnrichmentResult>
}

export interface ThinkingPage {
  items: Thinking[]
  /** 下一页的 `before` 游标；null = 已经到底 */
  nextCursor: string | null
}
