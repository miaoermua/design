'use client'

import type { ReactNode } from 'react'

/**
 * 底部托盘的顶部拖动区：把手 + 标题栏插槽。
 *
 * 这里**不处理拖拽**：拖动、回弹、吸附与收起判定全部在 VaulSheet 的手势层
 * （`ui/vaul-sheet.tsx`，阈值见 `ui/sheet-gesture.ts`），全站只有那一套。
 * 本组件只做两件事：
 *   1. 给这块区域打上 `data-sheet-drag-zone`——手势层据此把它当作「上下都归
 *      托盘」的拖动区（标题栏空白处也能拖、多档位托盘在这里拉高）；
 *   2. 渲染把手按钮：点一下收起。
 *
 * 拖过把手再松手时，浏览器会补发一次 click。手势层在认领拖拽时把面板标成
 * `data-sheet-dragged`（并在捕获阶段吞掉那次 click）；这里再判一次标记兜底，
 * 拖动永远不会被当成「点把手」而二次关闭。
 */
export interface SheetHandleProps {
  /** 收起：点一下把手 */
  onDismiss: () => void
  /** 无障碍名称（各家语言自己给） */
  label: string
  /**
   * 拖动区内的顶部非滚动内容（标题栏）。放在把手之后、滚动区之前；
   * 这块区域的空白处也能拖，里面的按钮点按照常工作。
   */
  children?: ReactNode
}

export function SheetHandle({ onDismiss, label, children }: SheetHandleProps) {
  return (
    <div className="sheet-drag-zone" data-sheet-drag-zone="">
      <button
        type="button"
        aria-label={label}
        className="sheet-handle"
        onClick={(event) => {
          const panel = event.currentTarget.closest<HTMLElement>('.bottom-sheet')
          if (panel?.dataset.sheetDragged) {
            delete panel.dataset.sheetDragged
            return
          }
          onDismiss()
        }}
      >
        <span aria-hidden="true" className="sheet-handle__grip" />
      </button>
      {children}
    </div>
  )
}
