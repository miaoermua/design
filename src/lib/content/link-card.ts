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
 * 四档排版（不是十四个组件）——修饰类对齐 Shiro 插件的 `typeClass`：
 *   default  self / code / 任意网页：标题 + 摘要 + 属性行 + 右缩略图
 *   github   github/repo、github/issue、github/pr：同一骨架，Stars / State 等属性来自数据
 *   media    media/movie、media/tv：摘要不截断，Rating / Votes 属性行
 *   academic academic/paper：Author 等属性行
 *
 * 站内链接（`category: 'self'`）**也走默认档**：相关阅读是一组卡片，不是一组下划线。
 * 缺图时右侧不占位（`thumbnailImage` 为空就不出图），因此站内卡片是纯文字的同一张卡。
 * self 档**不出属性行**：上游的 `attributes` 是通用形状，站内会被填成 `Type: Post`，
 * 而 Shiro 的 self 插件只有 title / desc / image / color 四项。其余 default 档照旧。
 *
 * 颜色：起步版是**单色**的。卡片是正文插图，不参与强调色分配；
 *   只有 hover 时标题取 `--accent-strong`。provider 自带的 `color`
 *   （语言色、评分色）先不入样式，等档位定案后按「≤6% 面积」再议。
 */

import type { EnrichmentImage, EnrichmentResult } from '@/lib/api/domain/enrichment'
import { escapeAttribute, escapeText } from './escape'

/* ---------- 数据形状（来自数据层，与 mx core EnrichmentResult 对齐） ---------- */

export type { EnrichmentImage, EnrichmentResult } from '@/lib/api/domain/enrichment'

export type LinkCardVariant = 'default' | 'github' | 'media' | 'academic'

/**
 * 档位 -> 修饰类。
 *
 * 写成字面量表而不是模板拼接：仓库里有两类静态扫描（样式契约、高对比度
 * 「每个类名都要有生产者」）按字符串匹配源码，`md-link-card--${tier}` 它们看不见。
 * default 对应 Shiro 的 `wide`，是唯一不加修饰类的一档。
 */
const VARIANT_CLASS = {
  github: 'md-link-card--github',
  media: 'md-link-card--media',
  academic: 'md-link-card--academic',
} as const

/** 属性行最多放四项：再多就变成数据 dumping，卡片就该退回正文 */
const MAX_ATTRIBUTES = 4

/* ---------- 档位与种类 ---------- */

/** category / subtype -> 变体。加 provider 只改这张表，不动样式（对应上游的 dispatch） */
export function linkCardVariant(data: EnrichmentResult): LinkCardVariant {
  const category = data.category ?? ''
  const subtype = data.subtype ?? ''

  if (category === 'github') return 'github'
  if (category === 'media' && (subtype === 'movie' || subtype === 'tv')) return 'media'
  if (category === 'academic' && subtype === 'paper') return 'academic'
  return 'default'
}

/* ---------- 渲染 ---------- */

/**
 * 卡片 DOM：所有 provider 共用「标题 + 摘要 + 属性行 + 图」，
 * 差异只靠根节点的修饰类交给 CSS（对齐 Shiro 的 typeClass 分档）。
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
    // 站内 self 卡片不渲染属性行：Shiro 的 self 插件只返回
    // title / desc / image / color 四项，压根没有 attributes 概念。
    // 我们上游给 self 塞的 `Type: Post` 是数据层的通用形状，渲染出来
    // 既不是 Shiro 的形态，也是一行对读者没信息的噪声——只挡 self，
    // 其余 default 档（普通网页）的属性行照旧：那里的属性是真在描述这条网页。
    data.category === 'self'
      ? ''
      : renderAttributes(data.attributes),
    '</span>',
  ].join('')

  // 封面兜底链对齐 Shiro self 插件：`cover || meta.cover || images[0]`。
  // 我们的数据形状里 cover 落在 thumbnailImage，文章首图走 previewImage，
  // media 档优先大图；站内 self 也应能取到封面，所以兜底按同序补齐。
  const image =
    variant === 'media'
      ? (data.previewImage ?? data.thumbnailImage)
      : (data.thumbnailImage ?? data.previewImage)
  const thumb = image?.url ? renderThumb(image) : ''

  return `<a ${linkAttrs}>${body}${thumb}</a>`
}

/**
 * 属性行只由数据驱动：label 缺失时退回 key，值按 format 补单位。
 * key / label / value 都来自上游，进 HTML 前一律走 escapeText；
 * 这里不产出 data-*，正文清洗器的白名单不会放行它们。
 */
function renderAttributes(attributes: EnrichmentResult['attributes']): string {
  const items = (attributes ?? []).slice(0, MAX_ATTRIBUTES)
  if (items.length === 0) return ''

  return [
    '<span class="md-link-card__meta">',
    items
      .map((attribute) => {
        const raw = typeof attribute.value === 'string' ? attribute.value : String(attribute.value)
        const value = attribute.format === 'percent' ? `${raw}%` : raw
        const label = attribute.label || attribute.key

        return [
          '<span class="md-link-card__meta-item">',
          `<span class="md-link-card__meta-label">${escapeText(label)}</span>`,
          `<span class="md-link-card__meta-value">${escapeText(value)}</span>`,
          '</span>',
        ].join('')
      })
      .join(''),
    '</span>',
  ].join('')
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
