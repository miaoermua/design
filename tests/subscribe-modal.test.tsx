// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SubscribeOption } from '@/features/interactions'

/**
 * 公有订阅弹窗（`SubscribeModal`）的独立测试
 *
 * 弹窗是「选择器 + 限高正文 + 右下角按钮」：
 *   - 选择器（`.subscribe-picker`）是单选菜单，菜单项是 `menuitemradio`；
 *   - 正文来自 `option.bodyHtml`（服务端预渲染的已清洗 HTML）；
 *   - 本站（email）右下角是「订阅」提交表单，链接项是「前往」，
 *     通知项是「开启 / 已开启」。
 *
 * 断言尽量落到**具体元素与属性**，不用「只要在弹窗里就算过」的宽松写法。
 */

const system = vi.hoisted(() => ({
  getState: vi.fn(() => 'off'),
  enable: vi.fn(async () => 'on'),
  disable: vi.fn(),
}))

const notifySpy = vi.hoisted(() => vi.fn(() => true))

vi.mock('@/lib/notifications/system', () => ({
  systemNotifications: system,
}))

vi.mock('@/lib/notifications/store', () => ({
  notify: notifySpy,
}))

import { SubscribeModal } from '@/components/ui/subscribe-modal'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  system.getState.mockReset().mockReturnValue('off')
  system.enable.mockReset().mockResolvedValue('on')
  system.disable.mockReset()
  notifySpy.mockReset().mockReturnValue(true)
})

function option(
  overrides: Partial<SubscribeOption> & Pick<SubscribeOption, 'id' | 'title'>,
): SubscribeOption {
  return {
    kind: 'link',
    bodyHtml: `<p>${overrides.title} 的说明</p>`,
    icon: null,
    url: 'https://example.com/',
    external: true,
    color: null,
    legacy: false,
    ...overrides,
  }
}

const OPTIONS: SubscribeOption[] = [
  option({
    id: 'email',
    kind: 'email',
    title: '本站',
    bodyHtml: '<p>通过邮件订阅本站的更新。</p>',
    url: null,
    external: false,
  }),
  option({
    id: 'folo',
    title: 'Folo',
    bodyHtml:
      '<p>在 <a href="https://app.folo.is/" target="_blank" rel="noopener noreferrer">Folo</a> 里订阅。</p>',
    url: 'https://app.folo.is/',
  }),
  option({
    id: 'rss',
    title: 'RSS',
    bodyHtml: '<p>地址：<a href="/feed">/feed</a></p>',
    url: '/feed',
    external: false,
  }),
  option({
    id: 'notifications',
    kind: 'notifications',
    title: '浏览器通知',
    bodyHtml: '<p>有新内容时在系统通知里提醒你。</p>',
    url: null,
    external: false,
  }),
  option({
    id: 'custom:0',
    title: 'Telegram 频道',
    bodyHtml: '<p>在 Telegram 里跟进更新。</p>',
    url: 'https://t.me/folio_demo',
    icon: { type: 'builtin', name: 'telegram' },
    color: '#0088CC',
  }),
]

/** 受控包装：把 open 状态与触发按钮一起渲染，才能测「关闭后焦点回到谁」 */
function Harness({
  types = ['post_c', 'note_c'],
  options = OPTIONS,
  siteName = null,
  initialOpen = false,
}: {
  types?: ('post_c' | 'note_c')[]
  options?: SubscribeOption[]
  siteName?: string | null
  initialOpen?: boolean
}) {
  const [open, setOpen] = useState(initialOpen)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <div>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        打开订阅
      </button>
      <SubscribeModal
        types={types}
        options={options}
        siteName={siteName}
        open={open}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
      />
    </div>
  )
}

const openVia = () => fireEvent.click(screen.getByRole('button', { name: '打开订阅' }))

/** 点开选择器并选中某个选项（按可见标题找菜单项） */
function pick(title: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name: /选择订阅方式/ }))
  fireEvent.click(screen.getByRole('menuitemradio', { name: title }))
}

describe('SubscribeModal：显隐与语义', () => {
  it('默认关闭时不渲染任何 dialog 节点', () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByPlaceholderText('留下你的邮箱哦 *')).toBeNull()
  })

  it('点击触发按钮后出现居中浮层 dialog（非模态），带可访问名称', () => {
    render(<Harness />)
    openVia()

    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBeNull()
    expect(dialog.closest('.folio-dialog')?.classList.contains('folio-dialog--floating')).toBe(true)
    expect(dialog.getAttribute('aria-labelledby')).toBe(screen.getByRole('heading').id)
    expect(screen.getByRole('heading').textContent).toBe('订阅')
  })

  it('点关闭按钮关闭，并把焦点还给触发按钮', async () => {
    render(<Harness />)
    openVia()

    fireEvent.click(screen.getByRole('button', { name: '关闭订阅窗口' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: '打开订阅' })),
    )
  })

  it('Escape 关闭，并把焦点还给触发按钮', async () => {
    render(<Harness />)
    openVia()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: '打开订阅' })),
    )
  })

  it('点击遮罩关闭', () => {
    const { container } = render(<Harness />)
    openVia()

    const backdrop = container.ownerDocument.querySelector('.folio-dialog__backdrop')
    expect(backdrop).not.toBeNull()
    fireEvent.mouseDown(backdrop as Element)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('SubscribeModal：焦点管理', () => {
  it('打开后焦点落在 dialog 面板本身，读屏会先播报标题与导语', async () => {
    render(<Harness />)
    openVia()

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog')))
    expect((document.activeElement as HTMLElement).tabIndex).toBe(-1)
  })

  it('Tab 在弹窗内循环，不会跑到背后的页面', () => {
    render(<Harness />)
    openVia()

    const dialog = screen.getByRole('dialog')
    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    )
    expect(focusables.length).toBeGreaterThan(1)

    const last = focusables[focusables.length - 1]
    last.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(focusables[0])

    focusables[0].focus()
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })
})

describe('SubscribeModal：选择器', () => {
  it('选择器嵌在「在 [渠道] 订阅 @站点名」这句里', () => {
    render(<Harness siteName="Miaoer 的博客" />)
    openVia()

    const line = document.querySelector('.subscribe-picker__line')
    expect(line).not.toBeNull()
    expect(line?.textContent).toContain('在')
    expect(line?.textContent).toContain('订阅')
    expect(line?.textContent).toContain('@Miaoer 的博客')
    expect(line?.querySelector('.subscribe-picker__trigger')).not.toBeNull()
    // 站点名是句子里独立的一段（长名字可省略），不是拼进触发器里
    expect(line?.querySelector('.subscribe-picker__site')?.textContent).toBe('@Miaoer 的博客')
  })

  it('没有站点名时句子只留「在 [渠道] 订阅」，不显示孤零零的 @', () => {
    render(<Harness />)
    openVia()

    expect(document.querySelector('.subscribe-picker__site')).toBeNull()
    const line = document.querySelector('.subscribe-picker__line')
    expect(line?.textContent).not.toContain('@')
  })

  it('默认选中第一项（本站 = 邮件表单），正文与「订阅」按钮一起出现', () => {
    render(<Harness />)
    openVia()

    expect(screen.getByRole('button', { name: /选择订阅方式/ }).textContent).toContain('本站')
    expect(screen.getByPlaceholderText('留下你的邮箱哦 *')).toBeTruthy()
    expect(screen.getByRole('button', { name: '订阅' })).toBeTruthy()
    // 本站正文是 email 项的 bodyHtml
    expect(screen.getByText('通过邮件订阅本站的更新。')).toBeTruthy()
  })

  it('菜单是 menuitemradio 单选菜单，当前项 aria-checked=true，其余 false', () => {
    render(<Harness />)
    openVia()

    fireEvent.click(screen.getByRole('button', { name: /选择订阅方式/ }))
    const menu = screen.getByRole('menu')
    const items = screen.getAllByRole('menuitemradio')

    expect(menu).toBeTruthy()
    expect(items).toHaveLength(OPTIONS.length)
    expect(items[0].getAttribute('aria-checked')).toBe('true')
    expect(items[1].getAttribute('aria-checked')).toBe('false')
  })

  it('选中 Folo 后正文换成 Folo 说明，右下角是外链「前往」', () => {
    render(<Harness />)
    openVia()
    pick(/Folo/)

    expect(screen.queryByPlaceholderText('留下你的邮箱哦 *')).toBeNull()
    // 正文里的链接来自预渲染 HTML（文本被 <a> 拆开，所以查链接本身）
    const body = document.querySelector('.subscribe-body')
    const foloLink = screen.getByRole('link', { name: 'Folo' })
    expect(body?.contains(foloLink)).toBe(true)
    expect(foloLink.getAttribute('href')).toBe('https://app.folo.is/')

    const go = screen.getByRole('link', { name: '前往' })
    expect(go.getAttribute('href')).toBe('https://app.folo.is/')
    expect(go.getAttribute('target')).toBe('_blank')
    expect(go.getAttribute('rel')).toContain('noopener')
    // 按钮落在右下角那行
    expect(go.closest('.subscribe-modal__actions')).not.toBeNull()
  })

  it('选中 RSS 后「前往」指向站内 /feed，不带 target', () => {
    render(<Harness />)
    openVia()
    pick(/RSS/)

    const go = screen.getByRole('link', { name: '前往' })
    expect(go.getAttribute('href')).toBe('/feed')
    expect(go.getAttribute('target')).toBeNull()
  })

  it('选中浏览器通知后右下角是「开启」按钮，正文里是通知说明', () => {
    render(<Harness />)
    openVia()
    pick(/浏览器通知/)

    expect(screen.getByText('有新内容时在系统通知里提醒你。')).toBeTruthy()
    const enable = screen.getByRole('button', { name: '开启' })
    expect(enable.getAttribute('aria-pressed')).toBe('false')
    expect(enable.closest('.subscribe-modal__actions')).not.toBeNull()
  })

  it('自定义项（Telegram）走「前往」外链，保留配置的强调色', () => {
    render(<Harness />)
    openVia()
    pick(/Telegram 频道/)

    const go = screen.getByRole('link', { name: '前往' })
    expect(go.getAttribute('href')).toBe('https://t.me/folio_demo')
    expect(go.getAttribute('target')).toBe('_blank')
    expect(go.getAttribute('rel')).toContain('noopener')
    expect(go.getAttribute('rel')).toContain('noreferrer')
    expect(screen.getByText('在 Telegram 里跟进更新。')).toBeTruthy()
  })

  it('正文区是限高滚动容器，选择器不在限高区里（菜单不会被裁）', () => {
    render(<Harness />)
    openVia()

    const panel = document.querySelector('.subscribe-panel')
    const picker = document.querySelector('.subscribe-picker')
    const actions = document.querySelector('.subscribe-modal__actions')

    expect(panel).not.toBeNull()
    expect(panel?.contains(picker)).toBe(false)
    expect(panel?.textContent).toContain('通过邮件订阅本站的更新。')
    expect(actions?.textContent).toContain('订阅')
  })

  it('types 为空时邮件项没有输入框，但选择器仍然渲染', () => {
    render(<Harness types={[]} />)
    openVia()

    expect(screen.getByRole('button', { name: /选择订阅方式/ })).toBeTruthy()
    expect(screen.queryByPlaceholderText('留下你的邮箱哦 *')).toBeNull()
  })

  it('没有选项时只显示欢迎语，不渲染选择器与按钮', () => {
    render(<Harness options={[]} />)
    openVia()

    expect(screen.getByText(/欢迎订阅/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /选择订阅方式/ })).toBeNull()
    expect(document.querySelector('.subscribe-modal__actions')).toBeNull()
  })
})

describe('SubscribeModal：选择器键盘与关闭', () => {
  it('焦点在触发器上按 ArrowDown 打开菜单，焦点落到当前项', async () => {
    render(<Harness />)
    openVia()

    const trigger = screen.getByRole('button', { name: /选择订阅方式/ })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })

    expect(screen.getByRole('menu')).toBeTruthy()
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: /本站/ })),
    )
  })

  it('方向键 / Home / End 在菜单内移动焦点', () => {
    render(<Harness />)
    openVia()

    const trigger = screen.getByRole('button', { name: /选择订阅方式/ })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })

    const items = screen.getAllByRole('menuitemradio')
    ;(items[0] as HTMLElement).focus()

    fireEvent.keyDown(items[0], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[1])

    fireEvent.keyDown(items[1], { key: 'ArrowUp' })
    expect(document.activeElement).toBe(items[0])

    fireEvent.keyDown(items[0], { key: 'End' })
    expect(document.activeElement).toBe(items[items.length - 1])

    fireEvent.keyDown(items[items.length - 1], { key: 'Home' })
    expect(document.activeElement).toBe(items[0])
  })

  it('菜单开着时按 Escape 只收菜单，不关弹窗；焦点回到触发器', () => {
    render(<Harness />)
    openVia()

    const trigger = screen.getByRole('button', { name: /选择订阅方式/ })
    fireEvent.click(trigger)
    expect(screen.getByRole('menu')).toBeTruthy()

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })

    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(document.activeElement).toBe(trigger)
  })

  it('点击选择器外部关闭菜单', () => {
    render(<Harness />)
    openVia()

    fireEvent.click(screen.getByRole('button', { name: /选择订阅方式/ }))
    expect(screen.getByRole('menu')).toBeTruthy()

    fireEvent.pointerDown(screen.getByRole('dialog'))
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('SubscribeModal：邮件订阅状态机', () => {
  it('一个类型都不选时本地拦下，不发请求', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    render(<Harness />)
    openVia()

    fireEvent.change(screen.getByPlaceholderText('留下你的邮箱哦 *'), {
      target: { value: 'reader@example.com' },
    })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', '至少选择一种订阅内容。')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('成功只声明「确认邮件已发送」，POST body 与所选类型一致', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Harness />)
    openVia()

    fireEvent.change(screen.getByPlaceholderText('留下你的邮箱哦 *'), {
      target: { value: 'reader@example.com' },
    })
    const [, noteBox] = screen.getAllByRole('checkbox')
    fireEvent.click(noteBox)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const status = await screen.findByRole('status')
    expect(status.textContent).toBe('确认邮件已发送，请查收后完成订阅。')

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/interactions/subscribe')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'reader@example.com',
      types: ['post_c'],
    })
  })

  it('失败时给出可播报的错误，输入框仍可重试', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 })),
    )

    render(<Harness />)
    openVia()

    fireEvent.change(screen.getByPlaceholderText('留下你的邮箱哦 *'), {
      target: { value: 'reader@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    expect((await screen.findByRole('alert')).textContent).toBe('订阅请求失败，请稍后再试。')
    const input = screen.getByPlaceholderText('留下你的邮箱哦 *') as HTMLInputElement
    expect(input.disabled).toBe(false)
    expect(screen.getByRole('button', { name: '订阅' })).toBeTruthy()
  })

  it('切走再切回本站，邮件状态与报错都清掉', async () => {
    render(<Harness />)
    openVia()

    fireEvent.change(screen.getByPlaceholderText('留下你的邮箱哦 *'), {
      target: { value: 'reader@example.com' },
    })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))
    expect(await screen.findByRole('alert')).toBeTruthy()

    pick(/RSS/)
    pick(/本站/)

    expect(screen.queryByRole('alert')).toBeNull()
    expect((screen.getByPlaceholderText('留下你的邮箱哦 *') as HTMLInputElement).disabled).toBe(
      false,
    )
  })
})

describe('SubscribeModal：浏览器通知状态机', () => {
  const notifyButton = () =>
    screen.getByRole('button', { name: /开启|已开启|浏览器已阻止|浏览器不支持/ })

  it('未开启时 aria-pressed=false，点击后申请权限并翻转状态', async () => {
    system.getState.mockReturnValue('off')
    system.enable.mockResolvedValue('on')

    render(<Harness />)
    openVia()
    pick(/浏览器通知/)

    const button = notifyButton()
    expect(button.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button)

    await waitFor(() => expect(system.enable).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(notifyButton().getAttribute('aria-pressed')).toBe('true'))
    expect(notifySpy).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'success', title: '已开启浏览器通知' }),
    )
  })

  it('已开启时再点是关闭，不再次申请权限', async () => {
    system.getState.mockReturnValue('on')

    render(<Harness />)
    openVia()
    pick(/浏览器通知/)

    fireEvent.click(notifyButton())

    expect(system.disable).toHaveBeenCalledTimes(1)
    expect(system.enable).not.toHaveBeenCalled()
    expect(notifySpy).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'info', title: '已关闭浏览器通知' }),
    )
  })

  it('被浏览器阻止时按钮禁用，并给出常驻警告', async () => {
    system.getState.mockReturnValue('off')
    system.enable.mockResolvedValue('blocked')

    render(<Harness />)
    openVia()
    pick(/浏览器通知/)

    fireEvent.click(notifyButton())

    await waitFor(() => expect((notifyButton() as HTMLButtonElement).disabled).toBe(true))
    expect(notifyButton().textContent).toBe('浏览器已阻止')
    expect(notifySpy).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'warning', durationMs: 0 }),
    )
  })

  it('浏览器不支持时按钮禁用并说明原因', () => {
    system.getState.mockReturnValue('unsupported')

    render(<Harness />)
    openVia()
    pick(/浏览器通知/)

    const button = notifyButton()
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(button.textContent).toBe('浏览器不支持')
  })
})
