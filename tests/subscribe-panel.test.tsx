// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SubscribePanel } from '@/components/reading/subscribe-panel'
import type { SubscribeOption } from '@/features/interactions'

/**
 * 订阅面板（阅读侧栏入口）
 *
 * 点击后打开公有的 SubscribeModal 弹窗。core 的邮件订阅是「发确认邮件」而
 * 不是「立即生效」，所以断言里刻意区分：成功文案只能说已发送确认邮件。
 *
 * 弹窗现在是选择器形态：默认本站（邮件表单），其余渠道点开选择器切换。
 */

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const EMAIL: SubscribeOption = {
  id: 'email',
  kind: 'email',
  title: '本站',
  bodyHtml: '<p>通过邮件订阅本站的更新。</p>',
  icon: null,
  url: null,
  external: false,
  color: null,
  legacy: false,
}

const TELEGRAM: SubscribeOption = {
  id: 'custom:0',
  kind: 'link',
  title: 'Telegram 频道',
  bodyHtml: '<p>在 Telegram 里跟进更新。</p>',
  icon: { type: 'builtin', name: 'telegram' },
  url: 'https://t.me/folio_demo',
  external: true,
  color: '#0088CC',
  legacy: false,
}

function openModal(props: Partial<Parameters<typeof SubscribePanel>[0]> = {}) {
  render(<SubscribePanel types={['post_c', 'note_c']} options={[EMAIL]} {...props} />)
  fireEvent.click(screen.getByRole('button', { name: /订阅/ }))
  return screen.getByRole('dialog')
}

describe('SubscribePanel 选择器与入口', () => {
  it('默认选中本站（邮件表单），选项在菜单里以单选呈现', () => {
    openModal({ options: [EMAIL, TELEGRAM] })

    expect(screen.getByLabelText('留下你的邮箱哦 *')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /选择订阅方式/ }))
    const items = screen.getAllByRole('menuitemradio')
    expect(items).toHaveLength(2)
    expect(items[0].getAttribute('aria-checked')).toBe('true')
    expect(items[1].getAttribute('aria-checked')).toBe('false')
  })

  it('切到 Telegram 后正文换成其说明，右下角是「前往」外链', () => {
    openModal({ options: [EMAIL, TELEGRAM] })
    fireEvent.click(screen.getByRole('button', { name: /选择订阅方式/ }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Telegram 频道/ }))

    expect(screen.queryByLabelText('留下你的邮箱哦 *')).toBeNull()
    expect(screen.getByText('在 Telegram 里跟进更新。')).toBeTruthy()

    const go = screen.getByRole('link', { name: '前往' })
    expect(go.getAttribute('href')).toBe('https://t.me/folio_demo')
    expect(go.getAttribute('target')).toBe('_blank')
    expect(go.getAttribute('rel')).toContain('noopener')
    expect(go.getAttribute('rel')).toContain('noreferrer')
  })

  it('没有配置自定义入口时选择器里只有内置项', () => {
    openModal()

    fireEvent.click(screen.getByRole('button', { name: /选择订阅方式/ }))
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(1)
    expect(screen.queryByRole('menuitemradio', { name: /Telegram 频道/ })).toBeNull()
  })

  it('邮件订阅不可用、只剩自定义入口时，弹窗仍然打开且焦点在面板上', async () => {
    const dialog = openModal({ types: [], options: [TELEGRAM] })

    expect(screen.queryByLabelText('留下你的邮箱哦 *')).toBeNull()
    expect(screen.getByRole('button', { name: /选择订阅方式/ }).textContent).toContain(
      'Telegram 频道',
    )
    await waitFor(() => expect(document.activeElement).toBe(dialog))
  })
})

describe('SubscribePanel 邮件订阅', () => {
  it('展开后焦点落在弹窗面板上', async () => {
    const dialog = openModal()
    await waitFor(() => expect(document.activeElement).toBe(dialog))
    expect((document.activeElement as HTMLElement).tabIndex).toBe(-1)
  })

  it('邮箱输入保留原生 email 校验，同时关掉自动填充提示', () => {
    openModal()
    const input = screen.getByLabelText('留下你的邮箱哦 *') as HTMLInputElement

    expect(input.type).toBe('email')
    expect(input.required).toBe(true)
    expect(input.getAttribute('autocomplete')).toBe('off')
  })

  it('两种订阅类型都以默认勾选呈现', () => {
    openModal()
    expect((screen.getByLabelText('新文章') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('新日记') as HTMLInputElement).checked).toBe(true)
  })

  it('一个类型都不选时本地拦下，不发请求', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    openModal()
    fireEvent.change(screen.getByLabelText('留下你的邮箱哦 *'), {
      target: { value: 'a@example.com' },
    })
    fireEvent.click(screen.getByLabelText('新文章'))
    fireEvent.click(screen.getByLabelText('新日记'))
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement)

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', '至少选择一种订阅内容。')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('成功时只声明「确认邮件已发送」，POST body 与所选类型一致', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    openModal()
    fireEvent.change(screen.getByLabelText('留下你的邮箱哦 *'), {
      target: { value: 'a@example.com' },
    })
    fireEvent.click(screen.getByLabelText('新日记'))
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement)

    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      '确认邮件已发送，请查收后完成订阅。',
    )
    expect(screen.queryByText('订阅成功')).toBeNull()

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/interactions/subscribe')
    expect(JSON.parse(String(init.body))).toEqual({ email: 'a@example.com', types: ['post_c'] })
  })

  it('失败时给出可播报的错误，输入框仍可重试', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 502 })))

    openModal()
    fireEvent.change(screen.getByLabelText('留下你的邮箱哦 *'), {
      target: { value: 'a@example.com' },
    })
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement)

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      '订阅请求失败，请稍后再试。',
    )
    expect((screen.getByLabelText('留下你的邮箱哦 *') as HTMLInputElement).disabled).toBe(false)
  })
})

describe('SubscribePanel 关闭行为', () => {
  it('Escape 关闭并把焦点还给订阅入口', async () => {
    openModal()
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /订阅/ }))
  })
})
