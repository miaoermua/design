'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

export type ArchiveFilterType = 'all' | 'post' | 'note' | 'memory'

interface ArchiveFilterProps {
  active: ArchiveFilterType
  label: string
  labels: Record<ArchiveFilterType, string>
}

/**
 * 时间轴内容类型筛选
 *
 * 与 ExploreTabs 同理：用链接 + 查询参数，服务端决定数据，首帧正确。
 * 筛选条件编码为 `?type=post/note` 或 `?memory=1`，`all` 时删除这些参数。
 */
export function ArchiveFilter({ active, label, labels }: ArchiveFilterProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const buildHref = (filter: ArchiveFilterType) => {
    const params = new URLSearchParams(searchParams.toString())
    // 清除旧的筛选参数
    params.delete('type')
    params.delete('memory')
    // 设置新参数
    if (filter === 'post') params.set('type', 'post')
    else if (filter === 'note') params.set('type', 'note')
    else if (filter === 'memory') params.set('memory', '1')
    const query = params.toString()
    return query ? `${pathname}?${query}` : pathname
  }

  const filters: ArchiveFilterType[] = ['all', 'post', 'note', 'memory']

  return (
    <nav aria-label={label} className="explore-filter">
      {filters.map((filter) => (
        <Link
          key={filter}
          href={buildHref(filter)}
          aria-current={active === filter ? 'page' : undefined}
          /*
           * 只留结构类：纸色、文字色、选中 / 悬停状态全部在 explore.css 里。
           * explore.css 未分层，会盖掉任何 Tailwind 颜色工具类——这里写颜色类是死代码。
           */
          className="explore-filter__option text-small"
        >
          {labels[filter]}
        </Link>
      ))}
    </nav>
  )
}
