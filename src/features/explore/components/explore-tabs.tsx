'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

export type ExploreTab = 'archives' | 'tags' | 'categories'

interface ExploreTabsProps {
  /** 当前激活的 Tab（由服务端按查询参数决定，避免首帧跳变） */
  active: ExploreTab
  /** 分区列表的无障碍名称 */
  label: string
  labels: { archives: string; tags: string; categories: string }
  archives: ReactNode
  tags: ReactNode
  categories: ReactNode
  /** 归档工具并排放在标签线右侧 */
  archiveControls?: ReactNode
  /** 搜索入口固定在标签线最右侧 */
  searchControl?: ReactNode
}

/**
 * 探索页的分区切换
 *
 * 用链接 + 查询参数，而不是纯客户端 state：服务端首帧正确、状态可分享，
 * 两个分区的数据都在服务端取好，切换也不触发额外请求。
 */
export function ExploreTabs({
  active,
  label,
  labels,
  archives,
  tags,
  categories,
  archiveControls,
  searchControl,
}: ExploreTabsProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const buildHref = (tab: ExploreTab) => {
    const params = new URLSearchParams(searchParams.toString())
    if (tab === 'archives') params.delete('tab')
    else params.set('tab', tab)
    const query = params.toString()
    return query ? `${pathname}?${query}` : pathname
  }

  const tabClass = (isActive: boolean) =>
    cn(
      "explore-tabs__tab relative -mb-px border-b-2 border-transparent pb-3 text-small transition-colors duration-[var(--duration-fast)] after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:rounded-[var(--radius-full)] after:bg-[var(--accent)] after:content-['']",
      isActive
        ? 'text-[var(--text-heading)]'
        : 'text-[var(--text-secondary)] after:opacity-0 hover:text-[var(--text-heading)]',
    )

  return (
    <div>
      <div className="explore-tabs__row">
        <div role="tablist" aria-label={label} className="explore-tabs__list">
          {(['archives', 'tags', 'categories'] as const).map((tab) => (
            <Link
              key={tab}
              href={buildHref(tab)}
              role="tab"
              aria-selected={active === tab}
              className={tabClass(active === tab)}
            >
              {labels[tab]}
            </Link>
          ))}
        </div>
        {searchControl ? <div className="explore-tabs__search">{searchControl}</div> : null}
      </div>
      {active === 'archives' && archiveControls ? (
        <div className="explore-tabs__tools">{archiveControls}</div>
      ) : null}

      {/* 三个面板都渲染，用 hidden 控制可见性：切换时不丢滚动位置 */}
      <div role="tabpanel" hidden={active !== 'archives'} className="pt-12">
        {archives}
      </div>
      <div role="tabpanel" hidden={active !== 'tags'} className="pt-10">
        {tags}
      </div>
      <div role="tabpanel" hidden={active !== 'categories'} className="pt-10">
        {categories}
      </div>
    </div>
  )
}
