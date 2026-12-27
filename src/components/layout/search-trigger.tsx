'use client'

import { cn } from '@/lib/utils/cn'
import { OPEN_SEARCH_EVENT } from '@/lib/search-events'

/**
 * 搜索入口：打开全局搜索面板。
 *
 * 搜索已全部收敛到面板（独立的 `/search` 页面已删除），因此这里是**按钮**
 * 而不是链接——没有任何可跳转的地址，画成 `<a href>` 只会得到一条死链。
 * 面板本身依赖 JS：脚本不可用时这个入口不出现，读者仍可用导航与归档找内容。
 *
 * `inline`：和文字链接排在同一行时用（404 操作区）。区块里的用法仍是
 * 满宽的一行（侧栏、探索页），所以默认样式保持不变。
 */
export function SearchTrigger({
  label,
  className,
  iconOnly = false,
  inline = false,
}: {
  label: string
  className?: string
  iconOnly?: boolean
  inline?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        'text-small items-center text-left text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-strong)]',
        inline
          ? 'inline-flex gap-2 rounded-[var(--radius-xs)]'
          : 'flex w-full gap-3 rounded-[var(--radius-sm)] py-2',
        className,
      )}
      onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
    >
      <i className={cn(inline ? 'size-4' : 'size-5', 'shrink-0', 'i-mingcute-search-line')} />
      <span className={iconOnly ? 'sr-only' : undefined}>{label}</span>
    </button>
  )
}
