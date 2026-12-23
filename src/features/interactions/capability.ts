import type { ThemeConfig } from '@/core/config/theme'
import { isFeatureEnabled } from '@/core/registry/features'
import { getSubscribeCapability, type SubscribeCapability } from '@/lib/api'
import type { Locale } from '@/lib/i18n/config'
import { DEFAULT_LOCALE } from '@/lib/i18n/config'
import { buildSubscribeOptions, type SubscribeOptions } from './subscribe-options'

/**
 * 交互能力（Like / Subscribe）的总开关
 *
 * Feature Registry 的约定是「关模块 = 改一个布尔值」：关掉 `interactions` 之后
 * 不仅入口要消失，也不能再向 core 发探测请求。这里就是那道闸门——
 * 页面只调用本文件，不直接碰 `getSubscribeCapability()`。
 */
export function isInteractionEnabled(): boolean {
  return isFeatureEnabled('interactions')
}

async function readSubscribeCapability(): Promise<SubscribeCapability> {
  if (!isInteractionEnabled()) return { enabled: false, types: [] }
  return getSubscribeCapability()
}

/**
 * 订阅弹窗需要的东西：订阅能力 + 选择器里的全部选项。
 *
 * 选项来自两处：core 的 `/subscribe/status`（邮件能力）与主题配置
 * （`theme.subscribe` + 已弃用的 `social.channel`）。两者来源不同，
 * 但在页面上是同一个入口，所以在这里合并，而不是让每个页面各拼一次。
 *
 * `locale` 决定内置渠道的默认标题和描述：它们在服务端就被渲染成 HTML
 * （见 `subscribe-body.ts`），所以必须和页面请求的语言一起传进来。
 * `siteName` 是选择器里「订阅到 … @站点」要显示的站点名，空则只显示渠道。
 */
export async function readSubscribeOptions(
  theme: ThemeConfig,
  locale: Locale = DEFAULT_LOCALE,
  siteName: string | null = null,
): Promise<SubscribeOptions> {
  const capability = await readSubscribeCapability()
  // 模块关闭时连配置都不读：入口不渲染，读出来的选项也没有去处
  if (!isInteractionEnabled()) return { ...capability, siteName, options: [] }

  return buildSubscribeOptions(theme, capability, locale, siteName)
}
