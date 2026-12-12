// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SubscribeOptions } from '@/features/interactions'

const system = vi.hoisted(() => ({
  getState: vi.fn(() => 'off'),
  enable: vi.fn(async () => 'on'),
  disable: vi.fn(),
  notify: vi.fn(() => true),
}))

vi.mock('@/lib/notifications/system', () => ({
  systemNotifications: system,
}))

import { HomeMore } from '@/components/home/home-more'

/**
 * 首页「更多」
 *
 * 重点：
 * - 两个入口是**内置固定**的（对齐 Shiro 的 Windsock），组件没有 items 入参，
 *   也就没有「靠配置才出现」这条路径；
 * - 订阅点击后打开公有订阅弹窗（SubscribeModal）；
 * - 浏览器通知的权限只在弹窗内用户点那一行时才申请。
 */

afterEach(cleanup)

beforeEach(() => {
  system.getState.mockReset().mockReturnValue('off')
  system.enable.mockReset().mockResolvedValue('on')
  system.disable.mockReset()
  system.notify.mockReset().mockReturnValue(true)
})

const SUBSCRIBE_OPTIONS: SubscribeOptions = {
  enabled: true,
  types: ['post_c', 'note_c'],
  channels: [],
}

describe('首页更多：默认入口', () => {
  it('不传任何配置也渲染「点赞 + 订阅」两个按钮', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)

    const buttons = screen.getAllByRole('button')
    // 只有这两个入口，没有第三条配置带来的按钮
    expect(buttons).toHaveLength(2)
    expect(screen.getByRole('button', { name: /点赞/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: '订阅' })).toBeTruthy()
  })

  it('没有点赞数时不渲染计数占位', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={null} />)
    const button = screen.getByRole('button', { name: /点赞/ })
    expect(button.querySelector('.home-more__count')).toBeNull()
  })

  it('有点赞数时在按钮里显示计数', () => {
    render(<HomeMore siteLikeCount={627} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    expect(screen.getByRole('button', { name: /点赞/ }).textContent).toContain('627')
  })
})

describe('首页更多：订阅入口', () => {
  it('点击之前不渲染 dialog', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)

    // 关闭态必须是「没有节点」，不是「有节点但藏起来」
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('订阅按钮存在，点击后打开弹窗', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)

    const button = screen.getByRole('button', { name: '订阅' })
    expect(button).toBeTruthy()

    fireEvent.click(button)

    // 订阅弹窗是居中浮层（非模态），对齐 Shiro：无遮罩、不锁滚动
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('aria-modal')).toBeNull()
  })

  it('Escape 关闭首页入口打开的弹窗', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('subscribeOptions 的邮件类型与频道被完整传进弹窗', () => {
    render(
      <HomeMore
        siteLikeCount={null}
        subscribeOptions={{
          enabled: true,
          types: ['post_c'],
          channels: [
            {
              id: 'channel:0',
              title: 'Telegram 频道',
              url: 'https://t.me/folio_demo',
              icon: { type: 'builtin', name: 'telegram' },
              color: null,
            },
          ],
        }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    // 只有 post_c → 只出现「新文章」一个勾选项，没有「新日记」
    expect(screen.getByText('新文章')).toBeTruthy()
    expect(screen.queryByText('新日记')).toBeNull()
    expect(screen.getByRole('link', { name: /Telegram 频道/ })).toBeTruthy()
  })

  it('弹窗内有 RSS 链接', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    expect(screen.getByRole('link', { name: '/feed' }).getAttribute('href')).toBe('/feed')
  })

  it('弹窗内有浏览器通知开关', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const notifyToggle = screen.getByRole('button', { name: /未开启/ })
    expect(notifyToggle).toBeTruthy()
    expect(notifyToggle.getAttribute('aria-pressed')).toBe('false')
  })

  it('不支持时通知开关禁用并给出原因', () => {
    system.getState.mockReturnValue('unsupported')
    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const notifyToggle = screen.getByRole('button', { name: /浏览器不支持/ })
    expect((notifyToggle as HTMLButtonElement).disabled).toBe(true)
  })

  it('点击通知开关会申请权限', async () => {
    system.getState.mockReturnValue('off')
    system.enable.mockResolvedValue('blocked')

    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))
    fireEvent.click(screen.getByRole('button', { name: /未开启/ }))

    await waitFor(() => expect(system.enable).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: /浏览器已阻止/ })).toBeTruthy())
  })

  it('已开启时再点是关闭，不再次申请权限', async () => {
    system.getState.mockReturnValue('on')

    render(<HomeMore siteLikeCount={null} subscribeOptions={SUBSCRIBE_OPTIONS} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const notifyToggle = screen.getByRole('button', { name: /已开启/ })
    await waitFor(() => expect(notifyToggle.getAttribute('aria-pressed')).toBe('true'))

    fireEvent.click(notifyToggle)
    expect(system.disable).toHaveBeenCalledTimes(1)
    expect(system.enable).not.toHaveBeenCalled()
  })

  it('subscribeOptions 为 null 时弹窗内无邮件表单', () => {
    render(<HomeMore siteLikeCount={null} subscribeOptions={null} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeTruthy()
    // 无邮件类型时不应渲染邮件输入框
    expect(screen.queryByPlaceholderText('留下你的邮箱哦 *')).toBeNull()
  })
})
