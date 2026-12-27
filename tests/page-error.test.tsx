// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PageError } from '@/components/ui/page-error'

vi.mock('next/navigation', () => ({ usePathname: () => '/__no_such_page__' }))

afterEach(cleanup)

describe('PageError：整页错误骨架', () => {
  it('渲染 kicker / 标题 / 描述 / 诊断 / 操作', () => {
    render(
      <PageError
        kicker="404 · NOT FOUND"
        title="这一页不在这里"
        description="链接可能已经过期。"
        details={<p>detail</p>}
        actions={<span role="link">回到首页</span>}
      />,
    )
    expect(screen.getByText('404 · NOT FOUND')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('这一页不在这里')
    expect(screen.getByText('链接可能已经过期。')).toBeTruthy()
    expect(screen.getByText('detail')).toBeTruthy()
    expect(screen.getByRole('link', { name: '回到首页' })).toBeTruthy()
  })

  it('居中便签纸：外层居中、便签本身居中排版', () => {
    const { container } = render(<PageError kicker="404" title="missing" />)
    expect(container.querySelector('.page-error')).not.toBeNull()
    expect(container.querySelector('.page-error__note')).not.toBeNull()
  })

  it('可选内容缺失时不渲染空容器', () => {
    const { container } = render(<PageError kicker="404" title="missing" />)
    expect(container.querySelector('.page-error__actions')).toBeNull()
  })
})
