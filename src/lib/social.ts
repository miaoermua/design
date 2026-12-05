import type { ThemeSocial, ThemeSocialIcon } from '@/core/config/theme'

/**
 * 社交项目的运行时视图：只从 Theme Snippet 的 `social.items` 生成。
 * 后端用户资料中的 `social_ids` 不参与图标或社交入口的选择。
 */
export interface SocialItem {
  /** 稳定的 React key：由主题条目顺序派生 */
  id: string
  title: string
  url: string
  icon: ThemeSocialIcon | null
  color: string | null
}

/**
 * 近黑 / 近白的品牌色在另一套主题纸面上对比度≈1（实测 GitHub 品牌黑
 * 在暗色下整枚图标不可见），等于没配；落回语义次级色。
 * 中间亮度的品牌色保留原值。CSS var 色是语义 Token、自带主题反演，不动。
 */
function readableBrandColor(color: string | null): string | null {
  if (!color || !color.startsWith('#')) return color
  const hex = color.slice(1)
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex
  if (full.length !== 6) return color
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance < 0.05 || luminance > 0.95 ? null : color
}

/**
 * 社交入口严格按主题配置的条目与顺序展示，不从 `/aggregate` 补充或覆盖。
 */
export function toSocialItems(social: Pick<ThemeSocial, 'items'>): SocialItem[] {
  return social.items.map((item, index) => ({
    id: `theme:${index}`,
    title: item.title,
    url: item.url,
    icon: item.icon,
    color: readableBrandColor(item.color),
  }))
}

/**
 * 是否需要加载图标样式表。
 * 只有当真的存在 `css` 类型图标时才为它加载样式表。
 */
export function needsIconStylesheets(
  social: Pick<ThemeSocial, 'items' | 'iconStylesheets'>,
): boolean {
  return social.iconStylesheets.length > 0 && social.items.some((item) => item.icon?.type === 'css')
}
