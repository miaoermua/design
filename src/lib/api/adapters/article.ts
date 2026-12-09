import type { V2PostDetail, V2PostRow } from '../contracts/v2/post'
import type { Article, ArticleDetail, ArticleCategoryRef } from '../domain/article'
import { readAiDisclosure } from './disclosure'
import { toEnrichments } from './enrichment'
import {
  readArray,
  readField,
  readNumber,
  readString,
  stringArray,
  stringOrNull,
  toAttachment,
  toAttachments,
} from './common'

function toCategoryRef(row: V2PostRow): ArticleCategoryRef | null {
  const category = row.category
  if (!category || typeof category.slug !== 'string' || category.slug.length === 0) return null
  return {
    id: String(category.id ?? ''),
    name: typeof category.name === 'string' ? category.name : category.slug,
    slug: category.slug,
  }
}

/**
 * 正文取值：`text` 是 Markdown，`content` 是 Lexical JSON。
 * 按 content_format 选择权威来源，仅在一个缺失时用另一个兜底。
 */
function pickContent(row: V2PostRow): string {
  const text = stringOrNull(row.text)
  const content = stringOrNull(row.content)
  if (row.content_format === 'lexical') return content ?? text ?? ''
  return text ?? content ?? ''
}

export function toArticle(row: V2PostRow): Article {
  // 实测封面在 meta.cover（字符串 URL）；没有时才退回 images[0]
  const meta =
    row.meta && typeof row.meta === 'object' ? (row.meta as Record<string, unknown>) : null
  const metaCover = stringOrNull(meta?.cover)
  return {
    id: String(row.id),
    title: row.title,
    slug: row.slug,
    summary: stringOrNull(row.summary),
    // 列表正文：带 truncate=310 时是后端截断后的原始 Markdown/HTML，
    // 概览由 UI 层再清理；这里不加工，避免把正文伪装成官方摘要。
    text: stringOrNull(row.text),
    category: toCategoryRef(row),
    tags: stringArray(row.tags),
    cover: metaCover ? { src: metaCover, kind: 'image' } : toAttachment(row.images?.[0]),
    createdAt: readString(row, 'created_at', 'createdAt') ?? row.created_at,
    modifiedAt: readString(row, 'modified_at', 'modifiedAt'),
    readCount: readNumber(row, 'read_count', 'readCount'),
    likeCount: readNumber(row, 'like_count', 'likeCount'),
    // 实测列表不返回评论数：契约里没有该字段，这里也不造假
    commentCount: null,
    isPinned: Boolean(readString(row, 'pin_at', 'pinAt')),
  }
}

export function toArticleDetail(row: V2PostDetail): ArticleDetail {
  const related = readArray(row, 'related', 'related')
  return {
    ...toArticle(row),
    // 详情正文由 content 承担；不再重复保存一份完整原文
    text: null,
    content: pickContent(row),
    contentFormat: stringOrNull(row.content_format) ?? 'markdown',
    // 正文图尺寸来源：core 的 images 带 width/height，正文里同一张图共用同一地址
    images: toAttachments(row.images),
    copyright: Boolean(row.copyright),
    related: related.map((item) => toArticle(item as V2PostRow)),
    liked: typeof row.liked === 'boolean' ? row.liked : null,
    aiDisclosure: readAiDisclosure(row.meta),
    enrichments: toEnrichments(readField(row, 'enrichments', 'enrichments')),
  }
}
