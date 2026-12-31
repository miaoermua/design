'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type TransitionEvent,
} from 'react'
import { cn } from '@/lib/utils/cn'

/** 收起兜底时长：transitionend 没来（标签页切后台、样式被覆盖）也要卸载 */
const COLLAPSE_FALLBACK_MS = 400

/**
 * 原地展开槽的状态：挂载 → 下一帧展开 → 展开完成后放开裁切；
 * 关闭时先收起，收起动画结束再卸载。评论的回复表单与思考的评论区共用。
 *
 * 为什么分三个状态：
 *   - mounted：内容是否在 DOM 里。收起动画期间必须还在，否则高度瞬间归零，
 *     下面的内容会「跳」上来；
 *   - expanded：动画目标（grid 行 0fr ↔ 1fr）。挂载那一帧必须是收起态，
 *     下一帧再展开，过渡才有起点；
 *   - settled：展开完成。展开过程中槽要裁切（overflow: hidden），完成后放开，
 *     表单里的表情 / 颜文字浮层才不会被裁掉。
 * 状态都在事件里改（点按、transitionend、定时器），不在 effect 里同步 setState。
 */
export function useExpandSlot() {
  const [mounted, setMounted] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [settled, setSettled] = useState(false)
  const frameRef = useRef(0)
  const timerRef = useRef(0)

  useEffect(
    () => () => {
      window.cancelAnimationFrame(frameRef.current)
      window.clearTimeout(timerRef.current)
    },
    [],
  )

  const open = useCallback(() => {
    window.clearTimeout(timerRef.current)
    setMounted(true)
    setSettled(false)
    // 两帧：第一帧让收起态（0fr）真正落到布局上，第二帧再切展开，过渡才有起点
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = window.requestAnimationFrame(() => setExpanded(true))
    })
  }, [])

  const close = useCallback(() => {
    window.cancelAnimationFrame(frameRef.current)
    setSettled(false)
    setExpanded(false)
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setMounted(false), COLLAPSE_FALLBACK_MS)
  }, [])

  const onTransitionEnd = useCallback(
    (event: TransitionEvent<HTMLDivElement>) => {
      // 只认槽自身的行高过渡；内部控件与嵌套的槽会冒泡上来，不能误判
      if (event.target !== event.currentTarget || event.propertyName !== 'grid-template-rows') {
        return
      }
      if (expanded) {
        setSettled(true)
        return
      }
      window.clearTimeout(timerRef.current)
      setMounted(false)
    },
    [expanded],
  )

  const toggle = useCallback(() => {
    if (expanded) close()
    else open()
  }, [expanded, open, close])

  return { mounted, expanded, settled, open, close, toggle, onTransitionEnd }
}

interface ExpandSlotProps {
  slot: ReturnType<typeof useExpandSlot>
  id?: string
  className?: string
  children: ReactNode
}

export function ExpandSlot({ slot, id, className, children }: ExpandSlotProps) {
  if (!slot.mounted) return null

  return (
    <div
      id={id}
      className={cn('expand-slot', className)}
      data-open={slot.expanded ? 'true' : 'false'}
      data-settled={slot.settled ? 'true' : undefined}
      onTransitionEnd={slot.onTransitionEnd}
    >
      <div className="expand-slot__inner">{children}</div>
    </div>
  )
}
