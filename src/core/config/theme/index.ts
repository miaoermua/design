/**
 * Theme 配置模块
 *
 * 分层（每层只做一件事，互不越界）：
 *   repository.ts   远端读取 → 状态（ok / missing / forbidden / unavailable / invalid）
 *   parser.ts       对象校验 + 字段级降级 → ThemeConfig
 *   css-url.ts      自定义样式表的 URL 校验、去重、截断
 *   social.ts       社交项目与图标（builtin / css / iconify）的校验
 *   subscribe.ts    订阅弹窗的渠道开关、描述与自定义入口校验
 *   defaults.ts     默认值（Snippet 缺失时页面行为与引入前一致）
 *   loader.ts       组合以上三者，对页面暴露「一定可用」的配置
 *   types.ts        类型定义
 *
 * 页面只用 `getThemeConfig()` / `loadThemeConfig()`，不直接碰 repository。
 */

export { getThemeConfig, loadThemeConfig, type LoadedTheme } from './loader'
export { fetchThemeSnippet, type ThemeFetchResult, type ThemeFetchStatus } from './repository'
export {
  footerSinceYear,
  parseFriendAnnouncement,
  parseFriendVisibleStates,
  parseFriends,
  parseHero,
  parseAmbient,
  parseBackground,
  parseDecoration,
  parseMourning,
  isMourningDay,
  AMBIENT_EFFECT_IDS,
  safeBackgroundImageUrl,
  parseThemeConfig,
  parseFooter,
  parseNav,
  parseHomepage,
  parseDonateQrcodes,
  safeFaviconUrl,
  safeHttpUrl,
  safeNavHref,
} from './parser'
export { normalizeCustomCssList, normalizeCssUrl, type CustomCssUrlResult } from './css-url'
export { parseSubscribe, parseSubscribeItems } from './subscribe'
export {
  IMPLEMENTED_ICON_TYPES,
  parseIconStylesheets,
  parseSocialIcon,
  parseSocialItems,
  safeCssIconClass,
  safeSocialColor,
  safeSocialUrl,
} from './social'
export {
  BACKGROUND_OPACITY_MAX,
  CUSTOM_CSS_MAX_URLS,
  CUSTOM_CSS_URL_MAX_LENGTH,
  DEFAULT_FRIEND_VISIBLE_STATES,
  DEFAULT_THEME_CONFIG,
  DONATE_LABEL_MAX,
  DONATE_NAME_MAX,
  DONATE_QRCODE_MAX,
  DONATE_URL_MAX_LENGTH,
  FOOTER_LINK_TITLE_MAX,
  FOOTER_LINK_URL_MAX_LENGTH,
  FOOTER_SECTION_LINK_MAX,
  FOOTER_SECTION_MAX,
  FOOTER_SECTION_NAME_MAX,
  FRIEND_ANNOUNCEMENT_MAX,
  HERO_DESCRIPTION_MAX,
  HERO_TEMPLATE_CLASS_MAX,
  HERO_TEMPLATE_MAX,
  HERO_TEMPLATE_TEXT_MAX,
  HOME_LIMIT_MAX,
  HOME_LIMIT_MIN,
  HOME_MORE_ITEM_MAX,
  HOME_MORE_TITLE_MAX,
  MOURNING_DATES_MAX,
  NAV_MORE_ITEM_MAX,
  NAV_MORE_TITLE_MAX,
  NAV_MORE_URL_MAX_LENGTH,
  SOCIAL_ICON_CLASS_MAX,
  SOCIAL_ICON_CLASS_PARTS_MAX,
  SOCIAL_ICON_STYLESHEET_MAX,
  SOCIAL_ITEM_MAX,
  SOCIAL_TITLE_MAX,
  SOCIAL_URL_MAX_LENGTH,
  SUBSCRIBE_DESCRIPTION_MAX,
  SUBSCRIBE_ITEM_MAX,
  SUBSCRIBE_TITLE_MAX,
  DEFAULT_SUBSCRIBE,
  cloneDefaultThemeConfig,
} from './defaults'
export type {
  FriendLinkVisibleState,
  ThemeAmbient,
  ThemeBackground,
  ThemeDecoration,
  SocialIconType,
  ThemeConfig,
  ThemeCustom,
  ThemeDonate,
  ThemeDonateQrcode,
  ThemeFooter,
  ThemeFooterLink,
  ThemeFooterLinkSection,
  ThemeFriends,
  ThemeHero,
  ThemeHeroTitleElement,
  ThemeHeroTitle,
  ThemeHomepage,
  ThemeHomepageMore,
  ThemeHomepageMoreItem,
  ThemeHomepageSection,
  ThemeIcp,
  ThemeMourning,
  ThemeNav,
  ThemeNavMore,
  ThemeNavMoreItem,
  ThemeSite,
  ThemeSocial,
  ThemeSocialIcon,
  ThemeSocialItem,
  ThemeSubscribe,
  ThemeSubscribeChannelConfig,
  ThemeSubscribeCustomItem,
  ThemeSubscribeLinkConfig,
} from './types'
