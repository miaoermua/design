import { tagTone } from '@/features/taxonomy/components/tag-note-list'
import type { Say } from '@/lib/api/domain/say'
import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'

/**
 * 一言：便利贴墙
 *
 * 与探索页的标签索引签同一套纸色（`--note-sage / blue / clay / ochre / cream`），
 * 颜色由 id 的稳定哈希决定（复用 `tagTone`，同一条一言永远同一张纸色），
 * 相邻条目自然被「打乱」，但刷新与分页都不会换色。
 *
 * 之前的版本用 `hsl(hash, 45%, 65%)` 拼出任意色相的左竖线——那是组件层的
 * 硬编码颜色，暗色下也没有对应值；现在全部走 Token，暗色自动切换。
 *
 * 瀑布流（CSS columns）而不是网格：一言长短差别很大，网格会按最长那条撑高整行。
 */

function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate)
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays < 1) return '今天'
  if (diffDays < 2) return '昨天'
  if (diffDays < 30) return `${diffDays} 天前`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} 个月前`
  return `${Math.floor(diffDays / 365)} 年前`
}

interface SayGridProps {
  items: Say[]
  locale: Locale
}

export function SayGrid({ items, locale }: SayGridProps) {
  return (
    <ul className="say-wall columns-1 gap-4 sm:columns-2 lg:columns-3">
      {items.map((say) => {
        const hasSource = say.source.length > 0
        const hasAuthor = say.author.length > 0

        return (
          <li key={say.id} className="mb-4 break-inside-avoid">
            <blockquote className={cn('say-note', `say-note--${tagTone(say.id)}`)}>
              <p className="text-body text-[var(--text-heading)]">{say.text}</p>
              <footer className="say-note__foot">
                <span>
                  {hasSource && hasAuthor
                    ? `${say.source}，${say.author}`
                    : hasSource
                      ? say.source
                      : hasAuthor
                        ? say.author
                        : t(locale, 'says.ownerSays')}
                </span>
                <time dateTime={say.createdAt}>{formatRelativeDate(say.createdAt)}</time>
              </footer>
            </blockquote>
          </li>
        )
      })}
    </ul>
  )
}
