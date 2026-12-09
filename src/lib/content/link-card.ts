/**
 * 链接卡片（mx 扩展）
 *
 * 触发：**独占一个段落、且整段只有这一条裸链接**。
 *   裸链接 = 链接文字就是 URL 本身（`https://…` 或去掉协议的写法）。
 *   `[看这里](https://…)` 这种带文字的链接永远保持正文下划线，不做卡片——
 *   作者的括注就是他的语气，换成卡片等于替他改口。
 *
 * 数据：`enrichments` 以原文 URL（`href`）为键，形状与 mx core 的
 *   `EnrichmentResult` 一致（`title` / `description` / `thumbnailImage` /
 *   `previewImage` / `attributes` / `category` / `subtype`）。
 *   取不到数据 -> 返回 null，段落退回普通链接，**不产出空壳卡片**。
 *
 * 三种变体（不是十四个组件）——命名对齐上游：默认形态就是 `LinkCard`，
 * 只有 poster 是变体（对应 Yohaku 的 `PosterCard` / `isPosterEnrichment`）：
 *   default  github / arxiv / leetcode / 站内 / 任意网页：kicker + 标题 + 摘要 + 元信息 + 缩略图
 *   poster   电影 / 书 / 音乐：左侧 2:3 竖图 + 标题 + 摘要 + 元信息
 *
 * 站内链接（`category: 'self'`）**也走默认档**：相关阅读是一组卡片，不是一组下划线。
 * 缺图时右侧不占位（`thumbnailImage` 为空就不出 aside），因此站内卡片是纯文字的同一张卡。
 *
 * 颜色：起步版是**单色**的。卡片是正文插图，不参与强调色分配；
 *   只有 hover 时标题取 `--accent-strong`。provider 自带的 `color`
 *   （语言色、评分色）先不入样式，等档位定案后按「≤6% 面积」再议。
 */

import type { EnrichmentImage, EnrichmentResult } from '@/lib/api/domain/enrichment'
import { escapeAttribute, escapeText } from './escape'

/* ---------- 数据形状（来自数据层，与 mx core EnrichmentResult 对齐） ---------- */

export type { EnrichmentImage, EnrichmentResult } from '@/lib/api/domain/enrichment'

export type LinkCardVariant = 'default' | 'poster'

/**
 * 档位 -> 修饰类。
 *
 * 写成字面量表而不是模板拼接：仓库里有两类静态扫描（样式契约、高对比度
 * 「每个类名都要有生产者」）按字符串匹配源码，`md-link-card--${tier}` 它们看不见。
 */
const VARIANT_CLASS = {
  poster: 'md-link-card--poster',
} as const

/* ---------- 档位与种类 ---------- */

const POSTER_SUBTYPES = new Set(['movie', 'tv', 'book', 'music', 'album', 'song'])

/** category / subtype -> 变体。加 provider 只改这张表，不动样式（对应上游的 dispatch） */
export function linkCardVariant(data: EnrichmentResult): LinkCardVariant {
  const category = data.category ?? ''
  const subtype = data.subtype ?? ''

  if (POSTER_SUBTYPES.has(subtype)) return 'poster'
  if (category === 'media' || category === 'book' || category === 'music') return 'poster'
  return 'default'
}

/** 卡片左上角那行小字（English lowercase-ish，跟正文标签同一气质） */
/* ---------- 渲染 ---------- */

/**
 * 卡片 DOM：**两块**，文字列 + 右侧方图。
 *
 * 版式对齐 Kami / Shiro 的 `link-card`：不设 kicker、不设星标、不设属性行——
 * 它们都只有「标题 + 摘要 + 图」。卡片上每多一行，正文就多一份和文章抢注意力的东西。
 */
export function renderLinkCard(data: EnrichmentResult, href: string): string | null {
  const title = data.title?.trim()
  if (!title) return null

  const variant = linkCardVariant(data)
  const classes = variant === 'default' ? 'md-link-card' : `md-link-card ${VARIANT_CLASS[variant]}`
  const isExternal = /^https?:\/\//i.test(href)

  const linkAttrs = [
    `class="${classes}"`,
    `href="${escapeAttribute(href)}"`,
    isExternal ? 'target="_blank" rel="noopener noreferrer"' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const body = [
    '<span class="md-link-card__body">',
    `<span class="md-link-card__title">${escapeText(title)}</span>`,
    data.description
      ? `<span class="md-link-card__desc">${escapeText(data.description)}</span>`
      : '',
    '</span>',
  ].join('')

  // poster 把竖图放在左（书封、海报的阅读顺序），其余放右
  const image =
    variant === 'poster' ? (data.previewImage ?? data.thumbnailImage) : data.thumbnailImage
  const thumb = image?.url ? renderThumb(image) : ''

  return variant === 'poster'
    ? `<a ${linkAttrs}>${thumb}${body}</a>`
    : `<a ${linkAttrs}>${body}${thumb}</a>`
}

function renderThumb(image: EnrichmentImage): string {
  const alt = image.alt ?? ''
  // 只给宽高属性会跟 CSS 打架（`.prose img` 强制 height:auto），尺寸一律交给 CSS
  return `<img class="md-link-card__thumb" src="${escapeAttribute(image.url)}" alt="${escapeAttribute(alt)}" loading="lazy" decoding="async" />`
}

/**
 * 从 enrichments 里认领一个 URL。
 *
 * 键对齐 mx core：`meta.enrichments` 用**文档里那条 URL 的原文**做键。
 * 这里再做一次归一化兜底（`new URL().href`），因为作者可能写
 * `https://a.b/c` 而同一条数据是按 `https://a.b/c/` 缓存的。
 */
export function pickEnrichment(
  enrichments: ReadonlyMap<string, EnrichmentResult> | undefined,
  href: string,
): EnrichmentResult | undefined {
  if (!enrichments || enrichments.size === 0) return undefined

  const direct = enrichments.get(href)
  if (direct) return direct

  const normalized = normalizeHref(href)
  if (!normalized) return undefined

  const hit = enrichments.get(normalized)
  if (hit) return hit

  // 尾斜杠不敏感的最后一次尝试（只在键空间不大时线性扫，避免给每段都建索引）
  for (const [key, value] of enrichments) {
    if (normalizeHref(key) === normalized) return value
  }
  return undefined
}

function normalizeHref(href: string): string | null {
  try {
    const url = new URL(href)
    const path = url.pathname.replace(/\/$/, '')
    return `${url.origin}${path}${url.search}`
  } catch {
    return null
  }
}

/* ---------- 占位 / 失败 ---------- */

/** 占位卡里的提示语。走视觉而非 toast：卡片的失败就该长在卡片的位置上 */
export const LINK_CARD_UNAVAILABLE_NOTICE = 'API 存在问题稍后打开也许就能够看到呢～'

/**
 * 需要出卡、但 `enrichments` 里没有这条 URL 时产出的占位卡。
 *
 * 为什么不退回普通链接：一篇文章里的裸链接是**作者声明「这里是一张卡」**，
 * 退成一条下划线等于悄悄把声明抹掉，读者只看到一串又长又丑的 URL。
 * 占位卡保留卡片的位置、形状与可点击性，并把失败说清楚——数据回填后再访问即可。
 *
 * 骨架条是静态的：这**不是**加载中，是失败。会永远转下去的骨架屏正是 0.7 要避免的形态。
 */
export function renderLinkCardPlaceholder(href: string): string | null {
  if (!/^https?:\/\//i.test(href)) return null

  return [
    `<a class="md-link-card md-link-card--missing" href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">`,
    '<span class="md-link-card__body">',
    `<span class="md-link-card__kind">${escapeText(hostOf(href))}</span>`,
    '<span class="md-link-card__skeleton" aria-hidden="true">',
    '<span class="md-link-card__skeleton-bar"></span>',
    '<span class="md-link-card__skeleton-bar md-link-card__skeleton-bar--short"></span>',
    '</span>',
    `<span class="md-link-card__notice">${escapeText(LINK_CARD_UNAVAILABLE_NOTICE)}</span>`,
    '</span>',
    '<span class="md-link-card__skeleton-thumb" aria-hidden="true"></span>',
    '</a>',
  ].join('')
}

/** 卡片标题栏用的主机名（占位卡显示「哪条链接没加载出来」） */
export function hostOf(href: string): string {
  try {
    return new URL(href).host.replace(/^www\./, '')
  } catch {
    return href
  }
}
