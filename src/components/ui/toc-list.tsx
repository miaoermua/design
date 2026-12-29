'use client'

import { useEffect, useRef, useState } from 'react'
import type { TocItem } from '@/lib/content/markdown'
import { cn } from '@/lib/utils/cn'

/** 目录列表的滚动容器（`Toc` 的 nav）：active 项跟随滚动时在这里居中 */
function scrollActiveIntoView(list: HTMLUListElement | null, activeId: string | null) {
  if (!list || !activeId) return
  const active = list.querySelector<HTMLElement>(`a[aria-current="location"]`)
  if (!active) return

  // 与 Shiro TocTree 同款：把 active 项滚到容器中间，只在越界时动
  const container = list.parentElement
  if (!container) return
  const itemTop = active.offsetTop - container.scrollTop
  const itemBottom = itemTop + active.offsetHeight
  if (itemTop < 0 || itemBottom > container.clientHeight) {
    container.scrollTop = active.offsetTop - container.clientHeight / 2 + active.offsetHeight / 2
  }
}

interface TocListProps {
  items: TocItem[]
  /** 点击目录项后的回调（例如移动端菜单里点选章节后自动收起菜单） */
  onSelect?: () => void
}

/**
 * 目录列表（客户端增强）
 *
 * 静态 HTML 由服务端输出，滚动监听只是增强：
 *   1. 用 rAF 节流的 scroll 读取标题位置，标出当前位置所在小节；
 *   2. 触底时把最后一节标为当前（短小节在视口底部常常到不了顶部）；
 *   3. active 项越出容器视野时自动滚到中间（长目录内部滚动跟随）；
 *   4. 没有 JS 时列表仍然可点、可读，只是没有高亮。
 */
export function TocList({ items, onSelect }: TocListProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [indicator, setIndicator] = useState<{ top: number; height: number } | null>(null)
  const frame = useRef(0)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((node): node is HTMLElement => node !== null)

    if (headings.length === 0) return

    const update = () => {
      frame.current = 0
      const offset = 96
      let current = headings[0]?.id ?? null

      for (const heading of headings) {
        if (heading.getBoundingClientRect().top - offset > 0) break
        current = heading.id
      }

      const reachedBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8
      if (reachedBottom) current = headings[headings.length - 1]?.id ?? current

      setActiveId(current)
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
  }, [items])

  /*
   * active 项跟随滚动：长目录内部滚动时，高亮跳到视野外等于没有高亮。
   * activeId 一变就把该项滚到容器中间（与 Shiro TocTree 同款逻辑）——
   * 只在越界时动，避免每次滚动都重置 scrollTop。
   * 用户手动滚动目录时不干预：这里只响应 activeId 变化，不监听目录滚动。
   */
  useEffect(() => {
    scrollActiveIntoView(listRef.current, activeId)
  }, [activeId])

  /*
   * 量出当前项在列表里的位置，交给唯一的指示条去滑。`offsetTop` 以最近的
   * 定位祖先 `ul` 为基准，所以 ul 必须带 `relative`。
   */
  useEffect(() => {
    const list = listRef.current
    if (!list) {
      setIndicator(null)
      return
    }

    const measure = () => {
      const active = list.querySelector<HTMLElement>('a[aria-current="location"]')
      const item = active?.parentElement
      // 隐藏容器（如未展开的移动端菜单）里的目录量出来是 0，先不画
      if (!item || item.offsetHeight === 0) {
        setIndicator(null)
        return
      }
      const next = { top: item.offsetTop + 3, height: item.offsetHeight - 6 }
      setIndicator((prev) =>
        prev && prev.top === next.top && prev.height === next.height ? prev : next,
      )
    }

    measure()
    // 侧栏 / 托盘从隐藏变可见、或宽度变化导致折行时重新对齐
    // （jsdom 测试环境没有 ResizeObserver，跳过观察，首次 measure 仍生效）
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [activeId, items])

  return (
    <ul ref={listRef} className="relative flex flex-col gap-1">
      {/*
        对齐 Shiro TocTree 的 `layoutId="active-toc-item"`：整列只有一个
        指示条，换项时在原位平滑滑到新的当前项（transform 平移 + 高度补间），
        不是旧的「消失一个、冒出一个」。Shiro 用 motion/react 的 layout 动画，
        这里按 Folio 的一贯做法用纯 CSS transition 实现，不引依赖。
      */}
      {indicator ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 w-[2px] rounded-[var(--radius-full)] bg-[var(--accent)] transition-[transform,height] duration-[var(--duration-base)] ease-[var(--ease-out-soft)] motion-reduce:transition-none"
          style={{
            height: `${indicator.height}px`,
            transform: `translateY(${indicator.top}px)`,
          }}
        />
      ) : null}
      {items.map((item) => {
        const active = item.id === activeId
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={onSelect}
              aria-current={active ? 'location' : undefined}
              // 单行截断：目录是「定位器」不是正文，长标题不该把栏撑宽或折成两行。
              // 完整文本仍在 DOM 里（读屏按原文朗读），鼠标可经 title 看到全文。
              title={item.text}
              className={cn(
                // 行距与日记侧栏同一密度（14px/21px 行高 + 4px 项间距 = 25px，
                // 对齐 innei.in 目录 24.5px 的实测值）。无上下内边距——常驻导航，
                // 紧凑优先。
                'text-small relative block truncate pr-2 leading-[1.5] transition-colors duration-[var(--duration-fast)]',
                item.depth === 3 ? 'pl-6' : 'pl-4',
                active
                  ? 'text-[var(--text-heading)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-heading)]',
              )}
            >
              {item.text}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
