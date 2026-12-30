/**
 * `enrichments` 原始表 -> 卡片可用表
 *
 * 线上 v2 实测形状（`GET /api/v2/posts/:category/:slug` 根上的 `enrichments`）：
 *
 *   {
 *     "https://www.miaoer.net/posts/network/xxx": {
 *       "url": "/posts/network/xxx",      // self 类是相对路径
 *       "title": "…",
 *       "subtype": "post",
 *       "category": "self",
 *       "fetched_at": "2026-12-09T…",     // 顶层被序列化成 snake_case
 *       "attributes": [{ key, label, value, format }],
 *       "description": "…"
 *     }
 *   }
 *
 * 两个必须处理的不一致：
 *   1. 顶层键被 v2 序列化器转成 snake_case（`fetched_at`），但 core 写入 JSON 列时
 *      内部字段是 camelCase（`thumbnailImage` / `previewImage`），所以一律用
 *      `readField` 双读，不按一种写法硬解。
 *   2. 缺 `title` 的条目直接丢掉：没有标题的卡片只剩一个边框，比不出卡片更糟。
 */

import type { EnrichmentAttribute, EnrichmentImage, EnrichmentResult } from '../domain/enrichment'
import { readArray, readField, readString } from './common'

export type EnrichmentRecord = Record<string, EnrichmentResult>

export function toEnrichments(raw: unknown): EnrichmentRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}

  const out: EnrichmentRecord = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const normalized = toEnrichment(value)
    if (normalized) out[key] = normalized
  }
  return out
}

function toEnrichment(raw: unknown): EnrichmentResult | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>

  const title = readString(row, 'title', 'title')
  if (!title) return null

  return {
    title,
    description: readString(row, 'description', 'description') ?? undefined,
    // self 类的 url 是站内相对路径，链接由调用方用原文 href 覆盖，这里只做兜底
    url: readString(row, 'url', 'url') ?? '',
    category: readString(row, 'category', 'category') ?? undefined,
    subtype: readString(row, 'subtype', 'subtype') ?? undefined,
    thumbnailImage: toImage(readField(row, 'thumbnail_image', 'thumbnailImage')),
    previewImage: toImage(readField(row, 'preview_image', 'previewImage')),
    attributes: toAttributes(readArray(row, 'attributes', 'attributes')),
    color: readString(row, 'color', 'color') ?? undefined,
    icon: pickIcon(readArray(row, 'links', 'links')),
    publishedAt: readString(row, 'published_at', 'publishedAt') ?? undefined,
  }
}

/**
 * 从 `links` 里挑站点图标：rel=icon 优先（小图标，正好是脚注行的尺寸），
 * 没有再退 apple-touch-icon。只收 http(s)，其余（data: / 相对路径）丢掉。
 */
function pickIcon(raw: unknown[]): string | undefined {
  const links: Array<{ rel: string; url: string }> = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const row = item as Record<string, unknown>
    const rel = readString(row, 'rel', 'rel')
    const url = readString(row, 'url', 'url')
    if (rel && url && /^https?:\/\//i.test(url)) links.push({ rel: rel.toLowerCase(), url })
  }
  return (
    links.find((link) => link.rel.split(/\s+/).includes('icon'))?.url ??
    links.find((link) => link.rel === 'apple-touch-icon')?.url
  )
}

function toImage(raw: unknown): EnrichmentImage | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const row = raw as Record<string, unknown>
  const url = readString(row, 'url', 'url')
  if (!url) return undefined
  const width = readField(row, 'width', 'width')
  const height = readField(row, 'height', 'height')
  const alt = readString(row, 'alt', 'alt')
  return {
    url,
    width: typeof width === 'number' ? width : undefined,
    height: typeof height === 'number' ? height : undefined,
    alt: alt ?? undefined,
  }
}

/** 属性表来自 provider，key 是自由字符串（stars / language / rating…） */
function toAttributes(raw: unknown[]): EnrichmentAttribute[] | undefined {
  const out: EnrichmentAttribute[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const row = item as Record<string, unknown>
    const key = readString(row, 'key', 'key')
    if (!key) continue
    const value = readField(row, 'value', 'value')
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      continue
    }
    out.push({
      key,
      value,
      label: readString(row, 'label', 'label') ?? undefined,
      format: readString(row, 'format', 'format') ?? undefined,
    })
  }
  return out.length ? out : undefined
}
