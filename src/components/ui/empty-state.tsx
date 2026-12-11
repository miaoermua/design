import type { ReactNode } from 'react'
import { iconClass } from '@/components/ui/icons'

interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="border-line flex flex-col items-start gap-3 border border-dashed px-6 py-12">
      <i
        aria-hidden="true"
        className={iconClass('empty', 'size-6 text-[var(--text-tertiary)]')}
      />
      <p className="font-sans text-[1.0625rem] text-[var(--text-secondary)]">{title}</p>
      {description ? <p className="text-meta text-[var(--text-secondary)]">{description}</p> : null}
      {action}
    </div>
  )
}
