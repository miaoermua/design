'use client'

import { MingCuteIcon } from '@/components/ui/mingcute-icon'
import { OPEN_SEARCH_EVENT } from '@/lib/search-events'

export function ArticleSearchTrigger({ label }: { label: string }) {
  return (
    <a
      href="/search"
      className="text-small flex w-full items-center gap-3 rounded-[var(--radius-sm)] py-2 text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-strong)]"
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return
        event.preventDefault()
        window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))
      }}
    >
      <MingCuteIcon name="mingcute:search-line" className="size-5 shrink-0" />
      <span>{label}</span>
    </a>
  )
}
