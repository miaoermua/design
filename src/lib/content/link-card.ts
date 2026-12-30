/**
 * 链接卡片（mx 扩展）
 *
 * 触发：**独占一个段落的那条链接**（判定在 markdown.ts，与 Shiro / core 同判据）。
 *
 * 数据：`enrichments` 以原文 URL（`href`）为键，形状与 mx core 的 `EnrichmentResult`
 *   一致。取不到数据 -> 返回 null，段落退回普通链接（或占位卡），不产出空壳卡片。
 *
 * ## 骨架：一块软板，按 provider 换「第二、三行说什么」
 *
 *   [标题（行内可带状态图标） ........ 角标（星标 / 评分）]   [图]
 *   [摘要 或 信息行]
 *   [脚注行：图标 + 站点名 / 语言 / 年份 …]
 *
 * 结构与尺寸对齐 Shiro 的 link-card（32rem 软板、标题两行、摘要两行、右侧 3.5rem 图），
 * 各 provider 的取舍参考 Shiro 插件：repo 标题带星标、issue / PR 把状态与编号放进
 * 摘要位、影视海报在左。Shiro 没有、这里自己补的：
 *   - 普通网页的脚注行：站点图标 + 站点名（上游 OG 数据里的 Site / Locale / Author
 *     原样平铺对读者是噪声）；
 *   - 横版图：OG 图多是 1200×630，塞进 3.5rem 方框只剩一团色块，宽图改用 16:9 图位；
 *   - 降级：数据只有标题时出一条紧凑卡（图标 + 标题 + 域名），不出大空板；
 *   - 发布日期、语言色点、fork / license 等脚注项，统一用「·」分隔的一行。
 *
 * 颜色：卡片整体单色。允许的彩色只有三种、面积都是图标 / 文字级别：
 *   GitHub 状态（开启 / 关闭 / 合并）、仓库语言色点、星标与评分的星。
 */

import type {
  EnrichmentAttribute,
  EnrichmentImage,
  EnrichmentResult,
} from '@/lib/api/domain/enrichment'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { escapeAttribute, escapeText } from './escape'

export type { EnrichmentImage, EnrichmentResult } from '@/lib/api/domain/enrichment'

export type LinkCardVariant = 'default' | 'github' | 'media' | 'academic'

/**
 * 档位 -> 修饰类。写成字面量表：样式契约与强制色测试按字符串扫描源码，
 * 模板拼接出来的类名它们看不见。
 */
const VARIANT_CLASS = {
  github: 'md-link-card--github',
  media: 'md-link-card--media',
  academic: 'md-link-card--academic',
} as const

/** 未知 provider 的通用属性行最多四项：再多就是数据 dumping */
const MAX_ATTRIBUTES = 4

/** 宽图判定：宽高比至少这么大才用 16:9 图位，否则按方图 */
const WIDE_RATIO = 1.3

/**
 * 仓库语言 -> 色点修饰类。上游 repo 的 `color` 字段给的是语言名而不是色值，
 * 颜色由前端映射；色值登记在 tokens.css 的 `--lang-*`（GitHub linguist 的公开配色，
 * 只收常见的一批），这里只给类名。不在表里的语言出中性点。
 * 写成字面量表的理由同 VARIANT_CLASS。
 */
const LANGUAGE_CLASS: Record<string, string> = {
  typescript: 'md-link-card__lang-dot--typescript',
  javascript: 'md-link-card__lang-dot--javascript',
  python: 'md-link-card__lang-dot--python',
  go: 'md-link-card__lang-dot--go',
  rust: 'md-link-card__lang-dot--rust',
  java: 'md-link-card__lang-dot--java',
  kotlin: 'md-link-card__lang-dot--kotlin',
  swift: 'md-link-card__lang-dot--swift',
  c: 'md-link-card__lang-dot--c',
  'c++': 'md-link-card__lang-dot--cpp',
  'c#': 'md-link-card__lang-dot--csharp',
  shell: 'md-link-card__lang-dot--shell',
  vue: 'md-link-card__lang-dot--vue',
  html: 'md-link-card__lang-dot--html',
  css: 'md-link-card__lang-dot--css',
  php: 'md-link-card__lang-dot--php',
  ruby: 'md-link-card__lang-dot--ruby',
  dart: 'md-link-card__lang-dot--dart',
}

type PrState = 'open' | 'closed' | 'merged'

/** 状态 -> 图标与修饰类（字面量，理由同 VARIANT_CLASS） */
const STATE_ICON: Record<'issue' | 'pr', Record<PrState, string>> = {
  issue: {
    open: 'i-mingcute-dot-circle-line',
    closed: 'i-mingcute-check-circle-line',
    merged: 'i-mingcute-check-circle-line',
  },
  pr: {
    open: 'i-mingcute-git-pull-request-line',
    closed: 'i-mingcute-git-pull-request-close-line',
    merged: 'i-mingcute-git-merge-line',
  },
}

const STATE_CLASS: Record<PrState, string> = {
  open: 'md-link-card__state--open',
  closed: 'md-link-card__state--closed',
  merged: 'md-link-card__state--merged',
}

/**
 * 状态字固定英文，不随界面语言切换：这是 GitHub 自己的状态名（Open / Closed /
 * Merged），读者在 GitHub 上看到的就是这几个词；译成「已合并 / 已关闭」反而陌生。
 * Shiro 的 issue / PR 卡同样写死英文。
 */
const STATE_LABEL: Record<PrState, string> = {
  open: 'Open',
  closed: 'Closed',
  merged: 'Merged',
}

/* ---------- 档位 ---------- */

/** category / subtype -> 变体。加 provider 只改这张表与下面的「信息怎么说」 */
export function linkCardVariant(data: EnrichmentResult): LinkCardVariant {
  const category = data.category ?? ''
  const subtype = data.subtype ?? ''

  if (category === 'github') return 'github'
  if (category === 'media' || category === 'book') return 'media'
  if (category === 'academic' && subtype === 'paper') return 'academic'
  return 'default'
}

/* ---------- 小工具 ---------- */

function attr(data: EnrichmentResult, key: string): EnrichmentAttribute['value'] | undefined {
  return data.attributes?.find((item) => item.key === key)?.value
}

function attrText(data: EnrichmentResult, key: string): string | undefined {
  const value = attr(data, key)
  if (value === undefined || value === '' || typeof value === 'boolean') return undefined
  return String(value)
}

function attrNumber(data: EnrichmentResult, key: string): number | undefined {
  const value = attr(data, key)
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(number) ? number : undefined
}

function trimZero(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

/** 1284 -> 1.3k：星标 / 票数是「量级」信息，精确到个位没有意义 */
export function compactNumber(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${trimZero(value / 1_000_000)}m`
  if (abs >= 1_000) return `${trimZero(value / 1_000)}k`
  return String(value)
}

/** 只认 ISO 形状的日期，取「年-月-日」；服务端渲染，不随访客时区变 */
function isoDate(value: string | undefined): string | undefined {
  if (!value) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined
}

function icon(name: string, extra = ''): string {
  const classes = extra ? `md-link-card__icon ${name} ${extra}` : `md-link-card__icon ${name}`
  return `<i aria-hidden="true" class="${classes}"></i>`
}

/** 只给读屏的说明（数字旁边的「星标」「评论」），视觉上由图标承担 */
function srOnly(text: string): string {
  return `<span class="sr-only">${escapeText(text)}</span>`
}

function span(className: string, html: string): string {
  return `<span class="${className}">${html}</span>`
}

function time(date: string | undefined, label = date): string {
  if (!date || !label) return ''
  return `<time datetime="${escapeAttribute(date)}">${escapeText(label)}</time>`
}

type Item = string | false | undefined | null | 0

/** 脚注行：空项自动跳过，一项都没有就不出这一行 */
function foot(items: Item[]): string {
  const kept = items.filter((item): item is string => typeof item === 'string' && item !== '')
  if (kept.length === 0) return ''
  return span(
    'md-link-card__foot',
    kept.map((item) => span('md-link-card__foot-item', item)).join(''),
  )
}

/** 摘要位的信息行：同样「·」分隔、空项跳过 */
function info(items: Item[]): string {
  return items
    .filter((item): item is string => typeof item === 'string' && item !== '')
    .map((item) => span('md-link-card__info-item', item))
    .join('')
}

function diff(additions: number | undefined, deletions: number | undefined): string | undefined {
  if (additions === undefined && deletions === undefined) return undefined
  return [
    '<span class="md-link-card__diff">',
    `<span class="md-link-card__add">+${additions ?? 0}</span> `,
    `<span class="md-link-card__del">−${deletions ?? 0}</span>`,
    '</span>',
  ].join('')
}

/** owner/repo：优先属性里的 repo，没有就从链接路径取前两段 */
function repoOf(data: EnrichmentResult, href: string): string | undefined {
  const fromAttr = attrText(data, 'repo')
  if (fromAttr) return fromAttr
  try {
    const url = new URL(href)
    if (url.hostname !== 'github.com') return undefined
    const [owner, repo] = url.pathname.split('/').filter(Boolean)
    return owner && repo ? `${owner}/${repo}` : undefined
  } catch {
    return undefined
  }
}

/** 卡片上用的主机名（占位卡、网页卡的站点名兜底） */
export function hostOf(href: string): string {
  try {
    return new URL(href).host.replace(/^www\./, '')
  } catch {
    return href
  }
}

function prState(data: EnrichmentResult): PrState {
  if (attr(data, 'merged') === true) return 'merged'
  const state = attrText(data, 'state')?.toLowerCase()
  if (state === 'closed' || state === 'merged') return state
  return 'open'
}

/* ---------- 各 provider 的「信息怎么说」 ---------- */

interface CardParts {
  /** 标题内的 HTML（已转义） */
  title: string
  /** 标题行右侧的角标（星标 / 评分） */
  badge?: string
  /** 摘要位：普通摘要或信息行（已转义） */
  desc?: string
  /** 摘要位是信息行而不是自然语言摘要（单行，不截两行） */
  descIsInfo?: boolean
  foot?: string
}

function textDesc(data: EnrichmentResult): string | undefined {
  return data.description ? escapeText(data.description) : undefined
}

function githubParts(data: EnrichmentResult, href: string, locale: Locale): CardParts {
  const subtype = data.subtype ?? ''
  const repo = repoOf(data, href)
  const author = attrText(data, 'author')
  const date = isoDate(data.publishedAt)
  const number = attrNumber(data, 'number')
  const comments = attrNumber(data, 'comments')
  const commentsItem =
    comments !== undefined && comments > 0
      ? `${icon('i-mingcute-comment-line')}${srOnly(t(locale, 'linkCard.comments'))}${comments}`
      : undefined

  if (subtype === 'repo') {
    // 标题只要仓库名（owner 已经在头像里），对齐 Shiro 的 repo 卡
    const name = data.title.split('/').pop() || data.title
    const stars = attrNumber(data, 'stars')
    const forks = attrNumber(data, 'forks')
    const language = attrText(data, 'language')
    const license = attrText(data, 'license')
    const langClass = language ? LANGUAGE_CLASS[language.toLowerCase()] : undefined
    const dot = `<span aria-hidden="true" class="md-link-card__lang-dot${langClass ? ` ${langClass}` : ''}"></span>`
    return {
      title: escapeText(name),
      badge:
        stars !== undefined && stars > 0
          ? span(
              'md-link-card__badge',
              `${icon('i-mingcute-star-line', 'md-link-card__star')}${srOnly(t(locale, 'linkCard.stars'))}${compactNumber(stars)}`,
            )
          : undefined,
      desc: textDesc(data),
      foot: foot([
        language && `${dot}${escapeText(language)}`,
        forks !== undefined &&
          forks > 0 &&
          `${icon('i-mingcute-git-fork-line')}${srOnly(t(locale, 'linkCard.forks'))}${compactNumber(forks)}`,
        license && license !== 'NOASSERTION' && escapeText(license),
      ]),
    }
  }

  if (subtype === 'issue' || subtype === 'pr') {
    const state = prState(data)
    const stateClass = `md-link-card__state ${STATE_CLASS[state]}`
    return {
      // 状态图标挂在标题前（与 GitHub 自己的列表一致），颜色与状态字相同
      title: `${icon(STATE_ICON[subtype][state], stateClass)}${escapeText(data.title)}`,
      // 摘要位放信息行而不是 issue 正文：正文多是模板与 Markdown 源码，截两行读不出东西
      desc: info([
        span(stateClass, STATE_LABEL[state]),
        number !== undefined && escapeText(`#${number}`),
        repo && escapeText(repo),
        subtype === 'pr' && diff(attrNumber(data, 'additions'), attrNumber(data, 'deletions')),
      ]),
      descIsInfo: true,
      foot: foot([author && escapeText(author), commentsItem, time(date)]),
    }
  }

  if (subtype === 'commit') {
    const sha = /\/commit\/([0-9a-f]{7,40})/i.exec(href)?.[1]?.slice(0, 7)
    return {
      title: `${icon('i-mingcute-git-commit-line', 'md-link-card__title-icon')}${escapeText(data.title)}`,
      desc: info([
        repo && escapeText(repo),
        sha && `<span class="md-link-card__sha">${escapeText(sha)}</span>`,
        diff(attrNumber(data, 'additions'), attrNumber(data, 'deletions')),
      ]),
      descIsInfo: true,
      foot: foot([author && escapeText(author), time(date)]),
    }
  }

  // discussion 与其它 GitHub 子类型
  return {
    title: escapeText(data.title),
    desc:
      info([number !== undefined && escapeText(`#${number}`), repo && escapeText(repo)]) ||
      undefined,
    descIsInfo: true,
    foot: foot([author && escapeText(author), commentsItem, time(date)]),
  }
}

function mediaParts(data: EnrichmentResult, locale: Locale): CardParts {
  const rating = attrNumber(data, 'rating')
  const votes = attrNumber(data, 'votes')
  const year = /^\d{4}/.exec(data.publishedAt ?? '')?.[0]
  const genres = attrText(data, 'genres')
  const author = attrText(data, 'author')
  return {
    title: escapeText(data.title),
    badge:
      rating !== undefined && rating > 0
        ? span(
            'md-link-card__badge',
            `${icon('i-mingcute-star-fill', 'md-link-card__star')}${srOnly(t(locale, 'linkCard.rating'))}${rating.toFixed(1)}`,
          )
        : undefined,
    desc: textDesc(data),
    foot: foot([
      year && time(isoDate(data.publishedAt) ?? year, year),
      author && escapeText(author),
      genres && escapeText(genres),
      votes !== undefined &&
        votes > 0 &&
        escapeText(tf(locale, 'linkCard.votes', { count: compactNumber(votes) })),
    ]),
  }
}

function webParts(data: EnrichmentResult, href: string): CardParts {
  const site = attrText(data, 'site') ?? hostOf(href)
  const favicon = data.icon
    ? `<img class="md-link-card__favicon" src="${escapeAttribute(data.icon)}" alt="" loading="lazy" decoding="async" />`
    : icon('i-mingcute-link-line')
  return {
    title: escapeText(data.title),
    desc: textDesc(data),
    foot: foot([`${favicon}${escapeText(site)}`]),
  }
}

function partsFor(data: EnrichmentResult, href: string, locale: Locale): CardParts {
  const category = data.category ?? ''
  if (category === 'github') return githubParts(data, href, locale)
  if (category === 'media' || category === 'book') return mediaParts(data, locale)
  // 站内卡片只有标题 / 摘要 / 图：上游给 self 的 `Type: Post` 对读者没有信息
  if (category === 'self') return { title: escapeText(data.title), desc: textDesc(data) }
  if (category === 'academic') {
    const id = /arxiv\.org\/(?:abs|pdf)\/([^\s?#]+)/i.exec(href)?.[1]?.replace(/\.pdf$/i, '')
    const author = attrText(data, 'author')
    return {
      title: escapeText(data.title),
      desc: textDesc(data),
      foot: foot([
        id && `${icon('i-mingcute-paper-line')}arXiv:${escapeText(id)}`,
        author && escapeText(author),
      ]),
    }
  }
  if (category === 'music') {
    const artist = attrText(data, 'artist')
    const album = attrText(data, 'album')
    return {
      title: escapeText(data.title),
      desc: textDesc(data),
      foot: foot([
        artist && `${icon('i-mingcute-music-2-line')}${escapeText(artist)}`,
        album && escapeText(album),
      ]),
    }
  }
  if (category === 'code') {
    const difficulty = attrText(data, 'difficulty')
    const acceptance = attrNumber(data, 'acceptance')
    const tags = attrText(data, 'tags')
    return {
      title: escapeText(data.title),
      desc: textDesc(data),
      foot: foot([
        difficulty && `${icon('i-mingcute-code-line')}${escapeText(difficulty)}`,
        acceptance !== undefined && `${trimZero(acceptance)}%`,
        tags && escapeText(tags),
      ]),
    }
  }
  if (category === 'web' || category === '') return webParts(data, href)
  // 未知 provider：通用「标签 值」属性行（数据驱动，最多四项）
  return {
    title: escapeText(data.title),
    desc: textDesc(data),
    foot: renderAttributes(data.attributes),
  }
}

/* ---------- 图 ---------- */

type ThumbShape = 'square' | 'wide' | 'poster'

const THUMB_CLASS: Record<ThumbShape, string> = {
  square: 'md-link-card__thumb',
  wide: 'md-link-card__thumb md-link-card__thumb--wide',
  poster: 'md-link-card__thumb md-link-card__thumb--poster',
}

function pickImage(
  data: EnrichmentResult,
  variant: LinkCardVariant,
): { image: EnrichmentImage; shape: ThumbShape } | null {
  if (variant === 'media') {
    // 影视 / 图书：上游把海报放在 thumbnailImage（2:3），没有再退大图
    const image = data.thumbnailImage ?? data.previewImage
    return image?.url ? { image, shape: 'poster' } : null
  }
  if (variant === 'github') {
    // 只用头像：previewImage 是 GitHub 生成的 OG 大图，缩到卡片里文字糊成一团
    const image = data.thumbnailImage
    return image?.url ? { image, shape: 'square' } : null
  }
  const image = data.thumbnailImage ?? data.previewImage
  if (!image?.url) return null
  const ratio = image.width && image.height ? image.width / image.height : 1
  return { image, shape: ratio >= WIDE_RATIO ? 'wide' : 'square' }
}

function renderThumb(image: EnrichmentImage, shape: ThumbShape): string {
  const alt = image.alt ?? ''
  // 尺寸一律交给 CSS（`.prose img` 会强制 height:auto，只给宽高属性会打架）
  return `<img class="${THUMB_CLASS[shape]}" src="${escapeAttribute(image.url)}" alt="${escapeAttribute(alt)}" loading="lazy" decoding="async" />`
}

/* ---------- 渲染 ---------- */

/**
 * 卡片 DOM。差异只在「标题行 / 摘要位 / 脚注行 / 图的形状」四处，
 * 骨架与尺寸全部共用（CSS 见 link-card.css）。
 */
export function renderLinkCard(
  data: EnrichmentResult,
  href: string,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  const title = data.title?.trim()
  if (!title) return null

  const variant = linkCardVariant(data)
  const parts = partsFor({ ...data, title }, href, locale)
  const picked = pickImage(data, variant)
  // 降级：只有标题（没有摘要、没有图）时出紧凑卡，不出一块大空板
  const compact = variant === 'default' && !parts.desc && !picked

  const classes = ['md-link-card']
  if (variant !== 'default') classes.push(VARIANT_CLASS[variant])
  if (compact) classes.push('md-link-card--compact')

  const isExternal = /^https?:\/\//i.test(href)
  const linkAttrs = [
    `class="${classes.join(' ')}"`,
    `href="${escapeAttribute(href)}"`,
    isExternal ? 'target="_blank" rel="noopener noreferrer"' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const titleHtml = span('md-link-card__title', parts.title)
  const head = parts.badge ? span('md-link-card__head', titleHtml + parts.badge) : titleHtml
  const desc = parts.desc
    ? span(parts.descIsInfo ? 'md-link-card__info' : 'md-link-card__desc', parts.desc)
    : ''
  const body = span('md-link-card__body', head + desc + (parts.foot ?? ''))
  const thumb = picked ? renderThumb(picked.image, picked.shape) : ''

  return `<a ${linkAttrs}>${body}${thumb}</a>`
}

/**
 * 通用属性行：label 缺失时退回 key，值按 format 补单位。
 * key / label / value 都来自上游，进 HTML 前一律走 escapeText；不产出 data-*。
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

/* ---------- 认领 ---------- */

/**
 * 从 enrichments 里认领一个 URL。键对齐 mx core：文档里那条 URL 的原文；
 * 再做一次归一化兜底（作者写 `https://a.b/c`、数据按 `https://a.b/c/` 缓存）。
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

  // 尾斜杠不敏感的最后一次尝试（只在键空间不大时线性扫）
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
 * 裸链接是作者声明「这里是一张卡」，退成下划线等于悄悄抹掉声明；
 * 骨架条是静态的——这不是加载中，是失败。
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
