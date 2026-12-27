'use client'

import { useEffect, useRef, useState } from 'react'

interface YearIndexItem {
  year: string
  /** 已格式化的年份计数（如「(12)」），服务端按语言拼好再传入 */
  count: string
}

interface YearIndexProps {
  items: YearIndexItem[]
  /** 年份分节锚点前缀，对应 `#${idPrefix}-${year}` */
  idPrefix: string
  label: string
}

/**
 * 年份索引（客户端增强）
 *
 * 和文章目录（TocList）同一套滚动监听：静态 HTML 由服务端输出，
 * 这里只标出当前所在年份（aria-current="location"），让索引胶囊在
 * 滚动到某一年时显示为「选中」。没有 JS 时索引仍然可点、可读。
 */
export function YearIndex({ items, idPrefix, label }: YearIndexProps) {
  const [active, setActive] = useState<string | null>(null)
  const frame = useRef(0)
  const key = items.map((item) => item.year).join(',')

  useEffect(() => {
    const years = key.split(',').filter(Boolean)
    const sections = years
      .map((year) => document.getElementById(`${idPrefix}-${year}`))
      .filter((node): node is HTMLElement => node !== null)

    if (sections.length === 0) return

    const update = () => {
      frame.current = 0
      // 面板隐藏（非归档 Tab）时几何全是 0，会把最后一节误标为当前
      if (sections[0]?.offsetParent === null) return

      const offset = 96
      let current = sections[0]?.id ?? null

      for (const section of sections) {
        if (section.getBoundingClientRect().top - offset > 0) break
        current = section.id
      }

      // 触底时最后一节常常到不了顶部：直接标为当前
      const reachedBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8
      if (reachedBottom) current = sections[sections.length - 1]?.id ?? current

      setActive(current)
    }

    const schedule = () => {
      if (frame.current) return
      frame.current = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame.current) window.cancelAnimationFrame(frame.current)
    }
  }, [key, idPrefix])

  return (
    <nav aria-label={label} className="archive-year-index">
      {items.map((item) => {
        const id = `${idPrefix}-${item.year}`
        return (
          <a
            key={item.year}
            href={`#${id}`}
            aria-current={active === id ? 'location' : undefined}
            onClick={() => setActive(id)}
            className="archive-year-pill"
          >
            <span>{item.year}</span>
            <span className="meta tabular-nums">{item.count}</span>
          </a>
        )
      })}
    </nav>
  )
}
