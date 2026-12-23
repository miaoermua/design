import type { ThemeConfig, ThemeSubscribe, ThemeSocial } from '@/core/config/theme'
import type { SubscribeCapability } from '@/lib/api'
import type { SubscribeType } from '@/lib/api/contracts/v2/interaction'
import { renderSubscribeBody } from '@/lib/content/subscribe-body'
import type { Locale } from '@/lib/i18n/config'
import { t, type MessageKey } from '@/lib/i18n/dictionary'

/**
 * 订阅弹窗的选项表
 *
 * 弹窗现在是「一个选择器 + 一块正文 + 右下角按钮」：选择器里每一行对应
 * 这里的一个 `SubscribeOption`，正文是**服务端预渲染**好的 HTML，客户端
 * 只负责选中哪一项。这样 marked / sanitize-html 不会被打进客户端包，
 * 配置里的 markdown 描述也不必在点击后再发一次请求。
 *
 * 三类选项：
 *   - `email`         本站邮件表单（唯一需要用户填写的，按钮是「订阅」）
 *   - `link`          单向跳转（Folo / RSS / 自定义入口），按钮是「前往」
 *   - `notifications` 浏览器通知（开关在正文里，按钮是「开启 / 已开启」）
 *
 * 顺序固定为：本站（邮件）→ RSS → 浏览器通知 → Folo（若配置）→ 自定义项。
 * 前三个是默认就在的，后面几项都是「主题配置里写了才有」。内置项可以被配置关掉，
 * 自定义项只来自 `theme.subscribe.items`（以及已弃用的 `social.items[].channel`）。
 */

export type SubscribeOptionKind = 'email' | 'link' | 'notifications'

export interface SubscribeOption {
  /** 稳定 key：内置项用渠道名，自定义项 `custom:N`，老 channel 兼容项 `channel:N` */
  id: string
  kind: SubscribeOptionKind
  /** 选择器与正文标题（自定义项来自配置，内置项来自配置或 i18n） */
  title: string
  /** 已清洗的正文 HTML；空串表示这一项没有说明（选择器只显示标题） */
  bodyHtml: string
  /**
   * 图标描述：null 表示「没有配置图标」，渲染层据此回落到 URL 的 favicon。
   * email / notifications 没有 URL，调用方应给它们一个内置图标（见 modal）。
   */
  icon: ThemeSubscribe['email']['icon']
  /** 跳转地址；email / notifications 为 null，RSS 指向站内 `/feed` */
  url: string | null
  /** 是否新窗口打开：站内地址为 false */
  external: boolean
  /** 自定义项的品牌色；null 用主题默认 */
  color: string | null
  /**
   * 是否来自已弃用的 `social.items[].channel`。前端据此不把它当「正式配置」，
   * 仅用于排序与测试断言，不改变呈现。
   */
  legacy: boolean
}

export interface SubscribeOptions extends SubscribeCapability {
  /** 站点名（`@站点名字`）：选择器旁那行「在 … 订阅 @站点」要用；缺省时只显示渠道 */
  siteName?: string | null
  /** 选择器里的全部选项，顺序即展示顺序 */
  options: SubscribeOption[]
}

/** 内置渠道的 i18n 键：标题与默认描述 */
const BUILTIN_COPY: Record<
  'email' | 'folo' | 'rss' | 'notifications',
  {
    title: MessageKey
    description: MessageKey
  }
> = {
  email: { title: 'subscribe.title.email', description: 'subscribe.desc.email' },
  folo: { title: 'subscribe.title.folo', description: 'subscribe.desc.folo' },
  rss: { title: 'subscribe.title.rss', description: 'subscribe.desc.rss' },
  notifications: {
    title: 'subscribe.title.notifications',
    description: 'subscribe.desc.notifications',
  },
}

/** 取内置渠道的标题：配置优先，其次 i18n 默认 */
function builtinTitle(
  channel: keyof typeof BUILTIN_COPY,
  configured: string | null,
  locale: Locale,
): string {
  return configured ?? t(locale, BUILTIN_COPY[channel].title)
}

/**
 * 取渠道正文：配置里的 markdown 优先，否则 i18n 默认描述。
 * 两者都走同一个小号渲染器，所以「默认描述」也能用链接与强调。
 */
function builtinBody(
  channel: keyof typeof BUILTIN_COPY,
  configured: string | null,
  locale: Locale,
): string {
  const markdown = configured ?? t(locale, BUILTIN_COPY[channel].description)
  return renderSubscribeBody(markdown, locale)
}

/**
 * 只有 http(s) 自定义入口才需要抓 favicon。站内路径 `/feed` 用内置 RSS 图标。
 * 这里不做网络判断，只是给渲染层一个「能不能探」的标记。
 */
function isHttpUrl(url: string | null): boolean {
  return Boolean(url && /^https?:\/\//i.test(url))
}

/** 这是不是一封会被 core 接受的订阅请求 */
function emailAvailable(capability: SubscribeCapability): boolean {
  return capability.enabled && capability.types.length > 0
}

/**
 * 把 `ThemeSubscribe` + 订阅能力 + （已弃用的）social channel 合成选项表。
 *
 * 为什么 social 也要传进来：老站点里 `social.items[].channel: true` 的写法
 * 仍然生效。它们排在 `subscribe.items` 之后，没有描述。
 *
 * 没有「订阅总开关」：订阅入口是主题的固定能力（交互模块开关由
 * `readSubscribeOptions` 在外层处理），所以这里永远至少会返回默认几项。
 */
export function buildSubscribeOptions(
  theme: ThemeConfig,
  capability: SubscribeCapability,
  locale: Locale,
  siteName: string | null = null,
): SubscribeOptions {
  const config = theme.subscribe
  const options: SubscribeOption[] = []
  const emailOn = config.email.enabled && emailAvailable(capability)

  if (emailOn) {
    options.push({
      id: 'email',
      kind: 'email',
      title: builtinTitle('email', config.email.title, locale),
      bodyHtml: builtinBody('email', config.email.description, locale),
      icon: config.email.icon,
      url: null,
      external: false,
      color: null,
      legacy: false,
    })
  }

  if (config.rss.enabled) {
    options.push({
      id: 'rss',
      kind: 'link',
      title: builtinTitle('rss', config.rss.title, locale),
      // RSS 的默认描述里有 `/feed`，指向站内；外链与否由地址决定
      bodyHtml: builtinBody('rss', config.rss.description, locale),
      icon: config.rss.icon,
      url: '/feed',
      external: false,
      color: null,
      legacy: false,
    })
  }

  if (config.notifications.enabled) {
    options.push({
      id: 'notifications',
      kind: 'notifications',
      title: builtinTitle('notifications', config.notifications.title, locale),
      bodyHtml: builtinBody('notifications', config.notifications.description, locale),
      icon: config.notifications.icon,
      url: null,
      external: false,
      color: null,
      legacy: false,
    })
  }

  /**
   * Folo 要「开关 + 地址」都在才出现，排在三个默认渠道之后、`items` 之前。
   *
   * 它不是本站的订阅方式，而是站长为读者选的另一个阅读器：没填地址就没有
   * 可去的地方，只写 `enabled: true` 不给一个凭空编出来的默认链接。
   * 默认配置里 `folo.enabled` 也是 false，不配置就压根没有这一项。
   */
  if (config.folo.enabled && config.folo.url) {
    const url = config.folo.url
    options.push({
      id: 'folo',
      kind: 'link',
      title: builtinTitle('folo', config.folo.title, locale),
      bodyHtml: builtinBody('folo', config.folo.description, locale),
      icon: config.folo.icon,
      url,
      external: isHttpUrl(url),
      color: null,
      legacy: false,
    })
  }

  config.items.forEach((item, index) => {
    options.push({
      id: `custom:${index}`,
      kind: 'link',
      title: item.title,
      bodyHtml: item.description
        ? renderSubscribeBody(item.description, locale)
        : renderSubscribeBody(t(locale, 'subscribe.desc.customFallback'), locale),
      icon: item.icon,
      url: item.url,
      external: isHttpUrl(item.url),
      color: item.color,
      legacy: false,
    })
  })

  legacyChannels(theme.social, config.items.length).forEach((item) => {
    options.push({
      id: item.id,
      kind: 'link',
      title: item.title,
      bodyHtml: renderSubscribeBody(t(locale, 'subscribe.desc.customFallback'), locale),
      icon: item.icon,
      url: item.url,
      external: isHttpUrl(item.url),
      color: item.color,
      legacy: true,
    })
  })

  return {
    enabled: options.length > 0,
    // 邮件类型只在邮件项真的出现时透传：邮件被关掉时前端不该以为还有表单
    types: emailOn ? capability.types : ([] as SubscribeType[]),
    siteName,
    options,
  }
}

/**
 * 已弃用的 `social.items[].channel` 兼容层。
 *
 * 只认 `channel: true` 且是 http(s) 的项（`mailto:` 不算——邮箱订阅是
 * 弹窗里的表单，不该再多一条「拉起邮件客户端」的入口）；`social.enabled`
 * 关闭时仍返回空——模块关闭的语义是这些入口整体不出现。
 * `offset` 用来避免和 `subscribe.items` 的 id 撞车。
 */
function legacyChannels(social: ThemeSocial, offset: number): LegacyChannel[] {
  if (!social.enabled) return []

  return social.items
    .filter((item) => item.channel && /^https?:\/\//i.test(item.url))
    .map((item, index) => ({
      id: `channel:${offset + index}`,
      title: item.title,
      url: item.url,
      icon: item.icon,
      color: item.color,
    }))
}

interface LegacyChannel {
  id: string
  title: string
  url: string
  icon: ThemeSubscribe['email']['icon']
  color: string | null
}
