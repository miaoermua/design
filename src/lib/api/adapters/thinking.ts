import type { V2Recently } from '../contracts/v2/recently'
import type { Thinking, ThinkingRef } from '../domain/thinking'
import { readField, readNumber, readString } from './common'
import { toEnrichments } from './enrichment'

/** 只收站内根相对路径：`//host` 会被浏览器当成外站 */
function toRef(raw: V2Recently['ref']): ThinkingRef | null {
  if (!raw || typeof raw !== 'object') return null
  const href = readString(raw, 'url', 'url')
  if (!href || !/^\/(?!\/)/.test(href)) return null
  return { title: readString(raw, 'title', 'title'), href }
}

export function adaptThinking(raw: V2Recently): Thinking {
  return {
    id: String(raw.id),
    content: raw.content ?? '',
    createdAt: readString(raw, 'created_at', 'createdAt') ?? '',
    likes: Math.max(0, readNumber(raw, 'up', 'up') ?? 0),
    commentCount: Math.max(0, readNumber(raw, 'comments_index', 'commentsIndex') ?? 0),
    allowComment: readField(raw, 'allow_comment', 'allowComment') !== false,
    ref: toRef(raw.ref),
    enrichments: toEnrichments(raw.enrichments),
  }
}
