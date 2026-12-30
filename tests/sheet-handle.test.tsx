// @vitest-environment jsdom
/**
 * 托盘的顶部拖动区（SheetHandle）
 *
 * 拖拽判定已整体归 VaulSheet 的手势层（见 vaul-sheet-gesture.test.tsx），
 * 这里只剩两件事：拖动区标记照常输出；点一下把手收起，拖过再松手补发的
 * click 不算「点把手」。
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SheetHandle } from '@/components/ui/sheet-handle'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const onDismiss = vi.fn()
  render(
    <div className="bottom-sheet">
      <SheetHandle onDismiss={onDismiss} label="收起托盘">
        <header>标题栏</header>
      </SheetHandle>
    </div>,
  )
  return {
    onDismiss,
    handle: screen.getByRole('button', { name: '收起托盘' }),
    panel: document.querySelector('.bottom-sheet') as HTMLElement,
  }
}

describe('SheetHandle', () => {
  it('渲染拖动区标记、把手与顶部插槽', () => {
    setup()
    const zone = document.querySelector('.sheet-drag-zone') as HTMLElement
    expect(zone).not.toBeNull()
    expect(zone.hasAttribute('data-sheet-drag-zone')).toBe(true)
    expect(zone.textContent).toContain('标题栏')
  })

  it('点一下把手：收起', () => {
    const { handle, onDismiss } = setup()
    fireEvent.click(handle)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('拖过之后补发的 click：不当作点把手，不收起', () => {
    const { handle, onDismiss, panel } = setup()
    // 手势层认领拖拽时会给面板打上标记
    panel.dataset.sheetDragged = 'true'
    fireEvent.click(handle)
    expect(onDismiss).not.toHaveBeenCalled()
    expect(panel.dataset.sheetDragged).toBeUndefined()
  })
})
