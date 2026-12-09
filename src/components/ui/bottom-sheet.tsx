'use client'

import { type HTMLAttributes, type ReactNode, type Ref } from 'react'

import { cn } from '@/lib/utils/cn'

export interface BottomSheetProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * 托盘身份：决定垫在哪一层、和谁共用一套形态。
   *
   *   - `nav`    导航抽屉：垫在底部胶囊之下（--z-base）
   *   - `donate` 赞赏托盘：模态层级（--z-modal）
   */
  variant: 'nav' | 'donate'
  /** 正在播放收起动画（此时仍在 DOM 里，收起态已对辅助技术生效） */
  closing?: boolean
  /** 追加的业务类名（如 `.nav-panel` 的内部排布钩子） */
  className?: string
  /** 面板节点 ref：拖拽手势、焦点管理由调用方持有 */
  panelRef?: Ref<HTMLDivElement>
  children: ReactNode
}

/**
 * 通用底部托盘。
 *
 * 全站只有一份贴底形态：满宽、贴视口底边、上缘大圆角、实色不透明、
 * 高度按内容自适应（长到 `--nav-panel-max` 才封顶）、自下而上入场。
 * 视觉全部在 `design-system/styles/bottom-sheet.css`，组件只负责
 * 把「身份（variant）+ 动效状态（closing）」映射成类名。
 *
 * 它不是弹层管理器：焦点圈定、滚动锁、Esc、遮罩点击这些交互
 * 仍由各托盘自己实现（导航抽屉根本不是模态；赞赏托盘的模态行为
 * 与浮卡分流逻辑都在 donate-action 里），组件不做假设、不加钩子。
 *
 * 目前两个消费方：`site-nav-menu`（导航抽屉）与 `donate-action`（赞赏托盘）。
 */
export function BottomSheet({
  variant,
  closing = false,
  className,
  panelRef,
  children,
  ...rest
}: BottomSheetProps) {
  return (
    <div
      ref={panelRef}
      className={cn('bottom-sheet', `bottom-sheet--${variant}`, className)}
      data-motion={closing ? 'leave' : 'enter'}
      {...rest}
    >
      {children}
    </div>
  )
}