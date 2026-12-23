import type { Locale } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { formatRelativeTime, isOlderThanDays } from '@/lib/utils/date'

interface StaleBannerProps {
  /** 发布时间（ISO 8601） */
  publishedAt: string
  /** 最后修改时间；为 null 时回退到发布时间 */
  modifiedAt: string | null
  /** 站点时区 */
  timeZone: string
  /** 界面语言 */
  locale: Locale
  /** 判定阈值（天），默认 60 */
  thresholdDays?: number
}

/**
 * 文章过时提示横幅
 *
 * 当 `modifiedAt || publishedAt` 距今超过 `thresholdDays`（默认 60）天时渲染。
 * 复用现有的 `.md-banner md-banner--warning` 样式（`containers.css`，Kami / Shiro
 * Banner 外观：浅底 + 描边 + 左侧警告图标），另挂 `.stale-banner` 作用域类：
 * 正文字号与 AI 摘要正文对齐（`--text-small` / lh 1.7）。
 * 文案走 i18n，含相对时间占位符。
 *
 * 位置：标题区之后、正文（Prose）之前。
 */
export function StaleBanner({
  publishedAt,
  modifiedAt,
  timeZone,
  locale,
  thresholdDays = 60,
}: StaleBannerProps) {
  const referenceDate = modifiedAt ?? publishedAt
  if (!isOlderThanDays(referenceDate, thresholdDays, timeZone)) return null

  const relativeTime = formatRelativeTime(referenceDate, timeZone, locale)

  return (
    <aside
      className="stale-banner md-banner md-banner--warning"
      role="note"
      aria-label={t(locale, 'article.aiGen.staleTitle')}
    >
      <i className="md-banner__icon i-mingcute-warning-line" aria-hidden="true" />
      <div className="md-banner__body">
        {tf(locale, 'article.aiGen.staleBody', { relativeTime })}
      </div>
    </aside>
  )
}
