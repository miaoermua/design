'use client'

import { useEffect, useRef, useState } from 'react'
import { computeReadingProgress, progressPercent } from '@/lib/reading/progress'
import { cn } from '@/lib/utils/cn'

/**
 * 阅读进度（0–100）订阅：以 targetId 元素的顶/底为口径。
 *
 * 环形进度（移动端目录行、桌面端回顶按钮）共用同一条订阅，
 * 滚动与 resize 都经 rAF 合帧，不做插值——数字与图形永远描述同一时刻。
 */
export function useReadingProgress(targetId: string): number {
  const [percent, setPercent] = useState(0)
  const frame = useRef(0)

  useEffect(() => {
    const target = document.getElementById(targetId)
    if (!target) return

    const update = () => {
      frame.current = 0
      const rect = target.getBoundingClientRect()
      const contentTop = window.scrollY + rect.top
      setPercent(
        progressPercent(
          computeReadingProgress({
            scrollY: window.scrollY,
            viewportHeight: window.innerHeight,
            contentTop,
            contentHeight: rect.height,
          }),
        ),
      )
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
  }, [targetId])

  return percent
}

interface ReadingProgressRingProps {
  /** 正文元素 id：环的进度以这段内容的顶部/底部为口径 */
  targetId: string
  className?: string
}

/**
 * 环形阅读进度
 *
 * 尺寸对齐 Shiro 的 ReadIndicator：环 14px、描边 2px——它只是目录标题行
 * 右侧的一点辅助信息，之前 26px 在侧栏里显得笨重、和「目录」两字不成比例。
 * 百分比放在圆圈**右侧**（`items-center` 横向居中对齐），不再压在环心：
 * 小环内径里塞三个字符会让描边与数字互相挤压，移到环外后字号回到 12px
 * （与同行「目录」同级），`tabular-nums` 让数字换位时不抖动。
 *
 * 只读取真实滚动位置，不做插值动画：数字与环永远描述同一时刻。
 * 环本身 `aria-hidden`，百分比以普通文本呈现——它不播报，
 * 否则每滚一行都会打断读屏用户。它**不可点击**：进度是展示，
 * 回顶是动作，两者在 Shiro 里就是分开的两个元素。
 */
const SIZE = 14
const STROKE = 2
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function ReadingProgressRing({ targetId, className }: ReadingProgressRingProps) {
  const percent = useReadingProgress(targetId)

  const offset = CIRCUMFERENCE * (1 - percent / 100)

  return (
    <div
      className={cn('inline-flex shrink-0 items-center gap-2', className)}
      data-reading-progress={percent}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        width={SIZE}
        height={SIZE}
        className="shrink-0 -rotate-90"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--edge)"
          strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-150"
        />
      </svg>
      <span className="text-meta leading-none font-medium tracking-[-0.02em] text-[var(--text-secondary)] tabular-nums">
        {percent}%
      </span>
    </div>
  )
}
