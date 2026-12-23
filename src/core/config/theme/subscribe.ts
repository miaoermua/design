import {
  DEFAULT_SUBSCRIBE,
  SUBSCRIBE_DESCRIPTION_MAX,
  SUBSCRIBE_ITEM_MAX,
  SUBSCRIBE_TITLE_MAX,
} from './defaults'
import { fallbackTitleFromUrl, parseSocialIcon, safeSocialColor } from './social'
import { safeHttpUrl } from './url'
import type {
  ThemeSubscribe,
  ThemeSubscribeChannelConfig,
  ThemeSubscribeCustomItem,
  ThemeSubscribeLinkConfig,
} from './types'

/**
 * 订阅弹窗配置的解析与校验
 *
 * 拆成独立文件而不是塞进 `parser.ts`，理由与 `social.ts` 相同：这一块有
 * 自己的值域（渠道开关 + 一段 markdown 描述 + 自定义入口），混进总解析器
 * 会让「哪些字段是订阅的」变得难查。
 *
 * 三条贯穿整份文件的规则：
 *
 *   1. **非法只影响自己**。一条写错的自定义入口不影响另外三条内置渠道，
 *      也不影响 `items` 里的其它条目——与其它列表字段一致，单条非法就跳过。
 *   2. **不猜**。地址写成 `t.me/foo`（缺协议）就丢掉，不替你补 `https://`；
 *      协议、主机名最终指向哪里只有配置作者知道。
 *   3. **描述可以截断，入口不能**。标题 / 描述超长按上限截断（后果只是
 *      「话没说完」），而地址非法是跳过整条（后果是「点了会跳到别处」，
 *      比少一个入口更糟）。
 *
 * ⚠️ 本地保留了 `record` / `readBool` / `readString` 三个小工具，而不是从
 * `parser.ts` 导入：`parser.ts` 要 import 本文件的 `parseSubscribe`，
 * 反向 import 会形成 parser ⇄ subscribe 的循环依赖。语义与 `parser.ts`
 * 的实现逐行相同，改动时两边一起看。
 */

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 取嵌套对象；不是对象就返回空对象，让下游的统一降级逻辑接管 */
function record(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {}
}

function readBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function readString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

/**
 * 描述字段：markdown，**不 trim 内容本体**。
 *
 * 前导空格在 Markdown 里是有意义的（缩进代码块、列表缩进），所以这里只做
 * 「是不是一段真的有字的文本」的判定，不改写内容；超长按上限截断。
 */
function readDescription(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.trim()) return null
  return value.slice(0, SUBSCRIBE_DESCRIPTION_MAX)
}

/**
 * 解析一个内置渠道的通用字段。
 *
 * `enabled` 的默认值来自 `fallback`（即 `DEFAULT_SUBSCRIBE` 里对应那一条），
 * 而不是写死 `true`：`folo` 这类「另一套阅读器」的渠道就是靠默认值关闭的，
 * 只需要改默认值一处，不用在解析器里加分支。
 */
function parseChannel(
  value: unknown,
  fallback: ThemeSubscribeChannelConfig,
): ThemeSubscribeChannelConfig {
  const source = record(value)
  return {
    enabled: readBool(source.enabled, fallback.enabled),
    title: readString(source.title, SUBSCRIBE_TITLE_MAX),
    description: readDescription(source.description),
    icon: parseSocialIcon(source.icon),
  }
}

/**
 * Folo 这类「带地址的内置渠道」。
 *
 * 地址非法 / 未配置一律 `null`。与其它内置渠道不同，Folo **没有默认地址**：
 * 它是站长自己选的第三方入口，没写地址就当没配，渲染层也不会补一个默认
 * 链接（详见 `subscribe-options.ts`）。空字符串、`javascript:`、协议相对
 * 地址都算非法，与 `safeHttpUrl` 的拒绝清单完全一致。
 */
function parseLinkChannel(
  value: unknown,
  fallback: ThemeSubscribeLinkConfig,
): ThemeSubscribeLinkConfig {
  const source = record(value)
  const channel = parseChannel(source, fallback)
  const url = safeHttpUrl(source.url) ?? fallback.url
  return { ...channel, url }
}

/**
 * 单条自定义入口。
 *
 * 与 `social.items[]` 的差别只有两处：`title` 必填（缺了用主机名兜底）、
 * 多一个 markdown `description`。其余（地址协议、图标、颜色、标题兜底）
 * 复用社交那一套校验，避免出现「同一个地址在社交里合法、在订阅里非法」。
 *
 * 地址**只接受 http(s)**：`mailto:` 在订阅里的正确形态是站内邮件表单，
 * 而不是一个会拉起邮件客户端的链接；`javascript:` / `data:` / 协议相对
 * 地址则根本没有合法用途。
 */
function parseCustomItem(value: unknown): ThemeSubscribeCustomItem | null {
  if (!isRecord(value)) return null

  const url = safeHttpUrl(value.url)
  if (!url) return null

  const title = readString(value.title, SUBSCRIBE_TITLE_MAX) ?? fallbackTitleFromUrl(url)
  if (!title) return null

  return {
    title,
    url,
    icon: parseSocialIcon(value.icon),
    color: safeSocialColor(value.color),
    description: readDescription(value.description),
  }
}

/**
 * 解析 `subscribe.items`。
 *
 * 去重键是 URL：同一个地址出现两次就是同一个入口，保留第一条。
 * 顺序即展示顺序（排在四个内置渠道之后），不排序——站长写下的顺序
 * 就是他要的顺序。
 */
export function parseSubscribeItems(value: unknown): ThemeSubscribeCustomItem[] {
  if (!Array.isArray(value)) return []

  const items: ThemeSubscribeCustomItem[] = []
  const seen = new Set<string>()

  for (const entry of value) {
    if (items.length >= SUBSCRIBE_ITEM_MAX) break
    const item = parseCustomItem(entry)
    if (!item || seen.has(item.url)) continue
    seen.add(item.url)
    items.push(item)
  }

  return items
}

/**
 * 解析 `subscribe`。
 *
 * 不配置时整块取 `DEFAULT_SUBSCRIBE`：弹窗里就是本站 + RSS + 浏览器通知，
 * 没有自定义入口——订阅是主题的固定能力，没有总开关，不写配置也在。
 *
 * 老配置的迁移（`social.items[].channel: true`）**不在这里**：本函数只认
 * `subscribe` 自己的输入，迁移要同时看到 `social`，放在消费层
 * （`features/interactions/subscribe-options.ts`）做，避免解析结果里出现
 * 「来源不明」的条目——`theme.subscribe.items` 保持「就是配置里写的那几条」。
 */
export function parseSubscribe(value: unknown): ThemeSubscribe {
  const source = record(value)

  return {
    // 没有总开关：老配置里写的 `subscribe.enabled` 会被忽略（订阅不靠开关开）
    email: parseChannel(source.email, DEFAULT_SUBSCRIBE.email),
    folo: parseLinkChannel(source.folo, DEFAULT_SUBSCRIBE.folo),
    rss: parseChannel(source.rss, DEFAULT_SUBSCRIBE.rss),
    notifications: parseChannel(source.notifications, DEFAULT_SUBSCRIBE.notifications),
    items: parseSubscribeItems(source.items),
  }
}
