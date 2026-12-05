'use client'

import { MingCuteIcon } from '@/components/ui/mingcute-icon'
import { cn } from '@/lib/utils/cn'
import { OPEN_SEARCH_EVENT } from '@/lib/search-events'

/**
 * 搜索入口：打开全局搜索面板。
 *
 * 搜索已全部收敛到面板（独立的 `/search` 页面已删除），因此这里是**按钮**
 * 而不是链接——没有任何可跳转的地址，画成 `<a href>` 只会得到一条死链。
 * 面板本身依赖 JS：脚本不可用时这个入口不出现，读者仍可用导航与归档找内容。
 */
export function SearchTrigger({
  label,
  className,
  iconOnly = false,
}: {
  label: string
  className?: string
  iconOnly?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        'text-small flex w-full items-center gap-3 rounded-[var(--radius-sm)] py-2 text-left text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-strong)]',
        className,
      )}
      onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
    >
      <MingCuteIcon name="mingcute:search-line" className="size-5 shrink-0" />
      <span className={iconOnly ? 'sr-only' : undefined}>{label}</span>
    </button>
  )
}
