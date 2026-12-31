// @vitest-environment jsdom
/**
 * 桌面导航双态：Editorial Bar / Floating Dock
 *
 * 这一组钉住三件事：
 *   1. **一棵 DOM**——两态不是两套导航轮流出现，导航链接、菜单 ID、
 *      Tab 顺序都只有一份；
 *   2. **状态机**——顶部 / 隐藏 / 悬浮的进入条件，以及回到顶部的切换；
 *   3. **手机不受影响**——三态的视觉规则全部在桌面断点里，移动端那段
 *      CSS 里不出现 `data-mode`。
 *
 * 首次加载与浏览器恢复滚动位置无法在 jsdom 里真实复现（没有滚动恢复），
 * 所以这里只覆盖「初始 scrollY 非 0 时直接进入 hidden」这一条——
 * 它正是恢复位置会走到的那条路径。
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildNav } from '@/core/navigation'
import { dictionary } from '@/lib/i18n/dictionary'

const state = vi.hoisted(() => ({ pathname: '/posts' }))

vi.mock('next/navigation', () => ({
  usePathname: () => state.pathname,
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({
    push: () => {},
    replace: () => {},
    refresh: () => {},
    prefetch: () => {},
    back: () => {},
    forward: () => {},
  }),
}))

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string
    children: React.ReactNode
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

import { SiteHeaderClient } from '@/components/layout/site-header-client'

const messages = dictionary('zh-CN')

const nav = buildNav({
  '/posts': {
    entryLabel: 'nav.allArticles',
    emptyLabel: 'nav.noCategories',
    errorLabel: 'nav.categoriesUnavailable',
    status: 'ok',
    items: [{ href: '/categories/tech', label: '技术' }],
  },
})

/** jsdom 没有真实滚动：用一个可写的位置 + 手动派发 scroll 事件驱动 */
let scrollY = 0

function setScrollY(y: number) {
  scrollY = y
  window.dispatchEvent(new Event('scroll'))
}

function header(): HTMLElement {
  const element = document.querySelector<HTMLElement>('header.site-nav')
  if (!element) throw new Error('没有找到 header.site-nav')
  return element
}

const mode = () => header().dataset.mode

function renderHeader() {
  return render(
    <SiteHeaderClient
      nav={nav}
      siteName="Folio"
      avatarUrl={null}
      messages={messages}
      searchEnabled={false}
    />,
  )
}

beforeEach(() => {
  scrollY = 0
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    get: () => scrollY,
  })
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: false,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  // 合帧回调在测试里走定时器，waitFor 才能观察到状态变化
  window.requestAnimationFrame = ((callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 0)) as typeof window.requestAnimationFrame
  window.cancelAnimationFrame = ((id: number) =>
    window.clearTimeout(id)) as typeof window.cancelAnimationFrame
})

afterEach(() => {
  cleanup()
  state.pathname = '/posts'
})

describe('一棵 DOM', () => {
  it('只有一个 header.site-nav，导航链接与菜单 ID 都只有一份', () => {
    const { container } = renderHeader()

    expect(container.ownerDocument.querySelectorAll('header.site-nav')).toHaveLength(1)
    expect(container.querySelectorAll('.nav-panel')).toHaveLength(0)

    const links = [...container.querySelectorAll('a.nav-link')].map((link) =>
      link.getAttribute('href'),
    )
    // 两态共享的入口：首页 / 文章 / 日记 / 探索 / 友链，各一条
    expect(links).toEqual(['/', '/posts', '/notes', '/explore', '/friends'])
    expect(new Set(links).size).toBe(links.length)
    // 「更多」是容器（没有 /more 路由），渲染成按钮：它不是一条可去的链接
    expect(container.querySelectorAll('button.nav-link')).toHaveLength(1)
  })

  it('状态写在 data-mode 上，不再是布尔值 data-hidden', () => {
    const { container } = renderHeader()

    expect(header().getAttribute('data-mode')).toBe('top')
    expect(header().hasAttribute('data-hidden')).toBe(false)
    expect(container.querySelector('[data-hidden]')).toBeNull()
  })
})

describe('状态机：top / hidden / floating', () => {
  it('页面顶部是 Editorial Bar', () => {
    renderHeader()
    expect(mode()).toBe('top')
  })

  it('向下滚过 72px 直接隐藏，不经过悬浮态', async () => {
    renderHeader()
    setScrollY(120)

    await waitFor(() => expect(mode()).toBe('hidden'))
  })

  it('离开顶部后向上滚动 40px 才显示 Floating Dock', async () => {
    renderHeader()

    setScrollY(600)
    await waitFor(() => expect(mode()).toBe('hidden'))

    // 只往回 30px：还不够，导航不该闪一下
    setScrollY(570)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mode()).toBe('hidden')

    setScrollY(520)
    await waitFor(() => expect(mode()).toBe('floating'))
  })

  it('回到顶部恢复 Editorial Bar', async () => {
    renderHeader()

    setScrollY(360)
    await waitFor(() => expect(mode()).toBe('hidden'))
    setScrollY(240)
    await waitFor(() => expect(mode()).toBe('floating'))

    setScrollY(20)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mode()).toBe('floating')

    setScrollY(0)
    await waitFor(() => expect(mode()).toBe('top'))
  })

  it('接近顶部时保持悬浮，直到真正回到顶部才换回顶部栏', async () => {
    renderHeader()

    setScrollY(200)
    await waitFor(() => expect(mode()).toBe('hidden'))

    // 只往回 10px：不够 SHOW_THRESHOLD，保持隐藏
    setScrollY(190)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mode()).toBe('hidden')

    // 回到 60px 时仍显示 Dock，而不是通栏
    setScrollY(60)
    await waitFor(() => expect(mode()).toBe('floating'))

    setScrollY(1)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mode()).toBe('floating')

    setScrollY(0)
    await waitFor(() => expect(mode()).toBe('top'))
  })

  it('初始位置不在顶部时直接进入隐藏态，不会先画一帧顶部栏', () => {
    scrollY = 800
    renderHeader()

    // layout effect 在首次绘制前同步执行，因此首次断言就该是 hidden
    expect(mode()).toBe('hidden')
  })
})

describe('菜单与滚动：交互期间不换形态', () => {
  it('菜单打开时滚动不切换状态', async () => {
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: messages['action.menu'] }))

    setScrollY(1200)
    await new Promise((resolve) => setTimeout(resolve, 40))

    // 菜单是卡片的子节点：卡片滑走菜单就跟着没了，所以冻结在当前形态
    expect(mode()).toBe('top')
    expect(document.getElementById('site-nav-menu')).not.toBeNull()
  })

  it('指针停在下拉上时滚动也不切换', async () => {
    const { container } = renderHeader()
    const flyoutLink = container.querySelector<HTMLElement>(
      '.nav-flyout .nav-link[href="/posts"]',
    )
    if (!flyoutLink) throw new Error('没有找到文章下拉入口')

    fireEvent.pointerOver(flyoutLink, { pointerType: 'mouse' })

    setScrollY(1200)
    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(mode()).toBe('top')
  })

  it('指针离开卡片后按新位置落定，不会把顶部栏留在正文上方', async () => {
    const { container } = renderHeader()

    fireEvent.pointerOver(container.querySelector('.nav-flyout .nav-link[href="/posts"]')!, {
      pointerType: 'mouse',
    })
    setScrollY(1200)
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(mode()).toBe('top')

    // 冻结解除时不再等下一次滚动：位置已经离开顶部，就恢复成可见的 Dock——
    // 落在 hidden 会让整块滑走，用户刚操作过导航却什么也看不见
    fireEvent.pointerLeave(container.querySelector('.nav-card') as HTMLElement)
    await waitFor(() => expect(mode()).toBe('floating'))
  })

  it('菜单打开期间滚动、再关闭菜单：恢复成 Dock 而不是直接收走', async () => {
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: messages['action.menu'] }))
    expect(mode()).toBe('top')

    setScrollY(1200)
    await new Promise((resolve) => setTimeout(resolve, 40))
    // 菜单打开时冻结
    expect(mode()).toBe('top')

    // 关闭菜单（再次点触发按钮）：此时页面已在中段
    fireEvent.click(screen.getByRole('button', { name: messages['action.menu'] }))
    await waitFor(() => expect(mode()).toBe('floating'))
  })

  it('冻结期间没有滚动时，离开卡片不改变形态', async () => {
    const { container } = renderHeader()

    setScrollY(600)
    await waitFor(() => expect(mode()).toBe('hidden'))
    setScrollY(500)
    await waitFor(() => expect(mode()).toBe('floating'))

    fireEvent.pointerOver(container.querySelector('.nav-flyout .nav-link[href="/posts"]')!, {
      pointerType: 'mouse',
    })
    fireEvent.pointerLeave(container.querySelector('.nav-card') as HTMLElement)

    expect(mode()).toBe('floating')
  })
})

/**
 * 路由切换后悬停 / 打开状态必须归零。
 *
 * 导航栏跨路由存活：`<Link>` 跳转不会卸载 header，也不会产生 popstate。
 * 抽屉的开关已经由 `openAt === pathname` 兜住，但桌面悬停下拉完全是 CSS
 * （`.nav-flyout:hover` / `:focus-within`）驱动的，不在状态机里——点下拉里的
 * 链接跳走之后，面板会原封不动挂在新页面上、盖住头图。同一个残留还会让
 * `flyoutHold` 冻结标志一直为真，新页面上滚动再也换不了形态。
 */
describe('路由切换：悬停 / 打开状态归零', () => {
  /** SPA 导航：header 不卸载，只换 pathname */
  function navigate(view: ReturnType<typeof renderHeader>, pathname: string) {
    state.pathname = pathname
    view.rerender(
      <SiteHeaderClient
        nav={nav}
        siteName="Folio"
        avatarUrl={null}
        messages={messages}
        searchEnabled={false}
      />,
    )
  }

  const panels = (container: HTMLElement) => container.querySelectorAll('.nav-flyout__panel')
  const entry = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('.nav-flyout .nav-link[href="/posts"]')
  const card = (container: HTMLElement) => container.querySelector<HTMLElement>('.nav-card')

  it('指针停在下拉上时跳转：面板不再渲染，悬停冻结同时解除', async () => {
    const view = renderHeader()
    const trigger = entry(view.container)
    if (!trigger) throw new Error('没有找到文章下拉入口')

    fireEvent.pointerOver(trigger, { pointerType: 'mouse' })
    expect(panels(view.container).length).toBeGreaterThan(0)

    navigate(view, '/posts/openwrt-usb')

    // 面板必须跟着路由一起收掉，不能挂在新页面的头图上
    expect(panels(view.container)).toHaveLength(0)

    // 冻结标志也必须归零：否则新页面上滚动再也换不了形态
    setScrollY(1200)
    await waitFor(() => expect(mode()).toBe('hidden'))
  })

  it('焦点落在下拉里时跳转：焦点与面板一起归零', () => {
    const view = renderHeader()
    const child = view.container.querySelector<HTMLElement>('.nav-flyout__panel a')
    if (!child) throw new Error('没有找到下拉子项')

    child.focus()
    expect(document.activeElement).toBe(child)

    navigate(view, '/categories/tech')

    // `:focus-within` 会让面板一直开着，焦点必须一起清掉
    expect(view.container.contains(document.activeElement)).toBe(false)
    expect(panels(view.container)).toHaveLength(0)
  })

  it('抽屉打开时跳转：开关与面板一起归零', () => {
    const view = renderHeader()
    const trigger = screen.getByRole('button', { name: messages['action.menu'] })

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById('site-nav-menu')).not.toBeNull()

    navigate(view, '/posts/openwrt-usb')

    expect(
      screen.getByRole('button', { name: messages['action.menu'] }).getAttribute('aria-expanded'),
    ).toBe('false')
    expect(document.getElementById('site-nav-menu')).toBeNull()
    // 抽屉与下拉是两套状态，一起归零
    expect(panels(view.container)).toHaveLength(0)
  })

  it('回到原路由不会把面板重新弹开', () => {
    const view = renderHeader()
    fireEvent.pointerOver(entry(view.container)!, { pointerType: 'mouse' })

    navigate(view, '/posts/openwrt-usb')
    navigate(view, '/posts')

    expect(panels(view.container)).toHaveLength(0)
  })

  it('指针重新落到入口（或卡片其它位置）后，悬停下拉恢复', () => {
    const view = renderHeader()
    fireEvent.pointerOver(entry(view.container)!, { pointerType: 'mouse' })
    navigate(view, '/posts/openwrt-usb')
    expect(panels(view.container)).toHaveLength(0)

    // 指针落回入口本身（不是被按住的面板）：恢复
    fireEvent.pointerOver(entry(view.container)!, { pointerType: 'mouse' })
    expect(panels(view.container).length).toBeGreaterThan(0)

    // 再跳一次：指针挪到卡片上别的位置（头像）同样恢复
    navigate(view, '/notes')
    expect(panels(view.container)).toHaveLength(0)
    fireEvent.pointerOver(view.container.querySelector('.nav-avatar')!, { pointerType: 'mouse' })
    expect(panels(view.container).length).toBeGreaterThan(0)
  })

  it('指针离开卡片不会把面板重新挂回指针底下', () => {
    const view = renderHeader()
    fireEvent.pointerOver(entry(view.container)!, { pointerType: 'mouse' })
    navigate(view, '/posts/openwrt-usb')

    // 面板撤掉之后指针落在卡片外：此时解除「按住」会把面板立刻挂回原处，
    // 浏览器重新判定 :hover 又把它打开——正是要避免的那次闪烁
    fireEvent.pointerLeave(card(view.container)!)

    expect(panels(view.container)).toHaveLength(0)
  })

  /*
   * 滚动形态的收尾（回归：跳转后导航卡在 floating dock）。
   *
   * 真实浏览器里 Next 的路由过渡会把滚动落到新页面的内容根节点上；落点是不是
   * 0 由 `.page-enter > :first-child { scroll-margin-top }` 保证（见下面 CSS
   * 契约那组）。这条测试锁的是状态机那一半：路由提交时滚动已经归零，形态就必须
   * 落回 `top`，不能把上一页滚出来的 `floating` 带过来。
   */
  it('路由切换时滚动已归零：形态落回 top，不带上一页的 floating', async () => {
    const view = renderHeader()

    setScrollY(900)
    await waitFor(() => expect(mode()).toBe('hidden'))

    setScrollY(700)
    await waitFor(() => expect(mode()).toBe('floating'))

    // 路由提交，浏览器同时把位置放回 0（这就是 scroll-margin-top 存在的理由）
    scrollY = 0
    navigate(view, '/posts/openwrt-usb')
    setScrollY(0)

    await waitFor(() => expect(mode()).toBe('top'))
  })

  it('键盘重新聚焦到入口后，下拉照常展开', () => {
    const view = renderHeader()
    const child = view.container.querySelector<HTMLElement>('.nav-flyout__panel a')!
    child.focus()
    navigate(view, '/categories/tech')
    expect(panels(view.container)).toHaveLength(0)

    // 焦点先离开导航（Tab 到别处），再 Tab 回入口——真实的键盘路径
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.focusIn(entry(view.container)!)
    expect(panels(view.container).length).toBeGreaterThan(0)
  })
})

describe('CSS 契约：两态的视觉与断点边界', () => {
  const css = readFileSync(join(import.meta.dirname, '../src/app/globals.css'), 'utf8')
  const tokens = readFileSync(
    join(import.meta.dirname, '../src/design-system/tokens/tokens.css'),
    'utf8',
  )

  /** 取一个 @media 块的内容（花括号配对），用于逐块检查 */
  function blockAt(index: number): string {
    const open = css.indexOf('{', index)
    let depth = 0
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1
      else if (css[i] === '}') {
        depth -= 1
        if (depth === 0) return css.slice(open + 1, i)
      }
    }
    return ''
  }

  it('手机断点里不出现 data-mode：双态逻辑碰不到移动端', () => {
    const blocks = [...css.matchAll(/@media \(width < 48rem\)/g)].map((match) =>
      blockAt(match.index ?? 0),
    )

    expect(blocks.length).toBeGreaterThan(0)
    expect(blocks.join('\n')).not.toContain('data-mode')
  })

  it('三种状态都在桌面断点里定义', () => {
    const desktop = blockAt(css.indexOf('@media (width >= 48rem)'))

    expect(desktop).toContain('.nav-card {')
    expect(desktop).toContain("[data-mode='floating'] .nav-card")
    expect(desktop).toContain("[data-mode='hidden'] .nav-card")
  })

  it('Editorial Bar 没有玻璃 / 光斑 / 圆角，Floating Dock 才出现', () => {
    expect(css).toMatch(/\[data-mode='top'\] \.nav-glass \{[\s\S]*?opacity: 0/)
    expect(css).toMatch(/\[data-mode='top'\] \.nav-spotlight \{[\s\S]*?display: none/)
    expect(css).toMatch(
      /\[data-mode='floating'\] \.nav-card,\s*\.site-nav\[data-mode='hidden'\] \.nav-card \{[^}]*width: fit-content;[^}]*max-width: var\(--nav-dock-width\);[^}]*height: var\(--nav-dock-height\);[^}]*border-radius: var\(--nav-dock-radius\)/,
    )
    // 圆角是微圆角卡片，不是药丸
    expect(tokens).toContain('--nav-dock-radius: var(--radius-md)')
    // 宽度跟随内容，Token 只是上限
    expect(tokens).toContain('--nav-dock-width: 36rem')
  })

  it('Dock 收拢头像与链接：不沿用通栏的 margin-right: auto', () => {
    expect(css).toMatch(
      /\[data-mode='floating'\] \.nav-quick__list > li:first-child,\s*\.site-nav\[data-mode='hidden'\] \.nav-quick__list > li:first-child \{\s*margin-right: 1\.25rem;/,
    )
  })

  it('宽度过渡两端都可插值：回到通栏时从内容宽度展开，不跳变', () => {
    const desktop = blockAt(css.indexOf('@media (width >= 48rem)', css.indexOf('.nav-card {')))
    expect(desktop).toContain('interpolate-size: allow-keywords')
    expect(desktop).toContain('width: min(100%, var(--container-wide))')
    expect(desktop).toMatch(/transition:\s*width var\(--duration-base\)/)
  })

  it('隐藏态从可聚焦树里摘掉，而不只是透明度归零', () => {
    expect(css).toMatch(/\[data-mode='hidden'\] \.nav-card \{[\s\S]*?visibility: hidden/)
    expect(css).toMatch(/\[data-mode='hidden'\] \.nav-card \{[\s\S]*?pointer-events: none/)
  })

  it('两种桌面状态共用同一个占位高度，切换时正文不跳', () => {
    expect(css).toMatch(/\.site-nav-spacer \{[\s\S]*?height: var\(--nav-topbar-height\)/)
    expect(tokens).toContain('--nav-topbar-height: 4.25rem')
  })

  /*
   * 路由切换的落点契约（回归：跳转后导航卡在 floating）。
   *
   * Next 的路由过渡用 `scrollIntoView` 对齐新页面的内容根节点；内容根节点在
   * 文档里位于顶栏占位块之后，对齐到视口顶边就会得到 scrollY = 占位高度而不是
   * 0，`ENTER_TOP = 1` 永远不满足，导航回不到 `top` 态。两处缺一不可：
   * 偏移挂在被滚动的元素上（落点回 0），并且告诉 Next 平滑滚动是有意的
   * （过渡期间关掉动画，否则途中一帧帧派发 scroll，形态会一路翻）。
   */
  it('路由过渡的滚动落点让开顶栏占位：内容根节点带 scroll-margin-top', () => {
    // 这条规则所在的那个桌面断点块（文件里有多个 ≥48rem 块）
    const ruleIndex = css.indexOf('.page-enter > :first-child')
    const mediaIndex = css.lastIndexOf('@media (width >= 48rem)', ruleIndex)
    expect(mediaIndex).toBeGreaterThan(-1)
    expect(blockAt(mediaIndex)).toMatch(
      /\.page-enter > :first-child \{[\s\S]*?scroll-margin-top: var\(--nav-topbar-height\)/,
    )
    // 不能用 html 的 scroll-padding-top：会与 .prose 标题已有的 scroll-margin 叠加
    expect(css).not.toMatch(/scroll-padding-top\s*:/)
  })

  it('<html> 声明 data-scroll-behavior：路由过渡期间关掉平滑滚动', () => {
    const layout = readFileSync(join(import.meta.dirname, '../src/app/layout.tsx'), 'utf8')
    expect(layout).toMatch(/<html[^>]*data-scroll-behavior="smooth"/)
  })
})
