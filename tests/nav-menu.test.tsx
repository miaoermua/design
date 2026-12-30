// @vitest-environment jsdom
/**
 * 悬浮导航的信息架构
 *
 * 这一组固化两件事：
 *   1. 桌面顶栏是完整的横向导航——首页 / 文章 / 日记 / 探索 / 友链 / 更多，
 *      菜单托盘在桌面被收起（`.nav-actions { display: none }`）；
 *   2. 手机顶栏只留头像 + 文章 + 日记 + 菜单键，其余走抽屉；
 *      抽屉与顶栏消费的是同一棵树，顺序为 身份 → 目录 → 主导航 → 更多。
 *
 * 手机端抽屉里还要能展开「本文目录」：它来自阅读页同步过来的 TocItem[]，
 * 与站点导航用标题和虚线分开（见 SiteNavMenu 的 tocSlot）。
 *
 * 设置（语言 / 主题）已迁到页脚，菜单里不再有第二份入口 ——
 * 这条契约由「设置已迁到页脚」那条用例钉住。
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildNav } from '@/core/navigation'
import { dictionary } from '@/lib/i18n/dictionary'
import { tocStore } from '@/lib/reading/toc-store'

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

/**
 * 一棵树，不是四份清单。
 *
 * 上一版这里要分别造 `groups` / `quickNav` / `menuNav` / `moreNav` 四份数据，
 * 其中文章既是快捷项又是「文章分类」分组——同一目的地存了两份，
 * 菜单里也就长出两行。
 */
const nav = buildNav({
  '/posts': {
    entryLabel: 'nav.allArticles',
    emptyLabel: 'nav.noCategories',
    errorLabel: 'nav.categoriesUnavailable',
    status: 'ok',
    items: [{ href: '/categories/tech', label: '技术' }],
  },
  /*
   * 「页面」也要有：桌面顶栏不单独放它，它的目录挂到首页入口上。
   * 注意**没有** `entryLabel`——独立页面没有索引页，抽屉里不该出现
   * 「全部页面」那一行。这正是这一组要钉住的差别。
   */
  '/pages': {
    emptyLabel: 'nav.noPages',
    errorLabel: 'nav.pagesUnavailable',
    status: 'ok',
    items: [{ href: '/pages/site', label: '站点' }],
  },
})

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

const menuButton = () => screen.getByRole('button', { name: messages['action.menu'] })
const panel = () => document.getElementById('site-nav-menu')

function openMenu() {
  fireEvent.click(menuButton())
  return panel() as HTMLElement
}

beforeEach(() => {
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
  window.localStorage.clear()
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; path=/; max-age=0`
  }
})

afterEach(() => {
  cleanup()
  state.pathname = '/posts'
})

describe('快捷栏：桌面横向舒展，手机只留内容主线', () => {
  /** 顶栏自己的入口（不含悬停下拉里的子项） */
  const barLinks = () =>
    [
      ...screen
        .getByRole('navigation', { name: messages['nav.quick'] })
        .querySelectorAll('.nav-link'),
    ] as HTMLElement[]

  it('桌面完整横向导航：首页 / 文章 / 日记 / 探索 / 友链 / 更多，头像仍在', () => {
    renderHeader()

    const links = barLinks()
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/posts',
      '/notes',
      '/explore',
      '/friends',
      // 「更多」是容器：没有 /more 这个路由，渲染成按钮而不是链接
      null,
    ])
    expect(links.at(-1)?.textContent?.trim()).toBe(messages['nav.more'])
    // 头像没有被桌面断点藏掉
    const avatar = document.querySelector('.nav-avatar') as HTMLElement
    expect(avatar.getAttribute('href')).toBe('/')
    expect(menuButton()).toBeTruthy()
  })

  it('首页 / 探索 / 友链只在桌面出现：手机由 CSS 收起，不是从 DOM 里删掉', () => {
    renderHeader()

    for (const href of ['/', '/explore', '/friends']) {
      const link = barLinks().find((entry) => entry.getAttribute('href') === href)
      // 收起靠断点规则；标记写在元素上，组件里不做视口判断。
      // `<li>` 上一定有（有下级的入口 Link 自身不重复标一次，收起由 li 承担），
      // 所以这里只认 li。
      expect(link?.closest('li')?.getAttribute('data-compact')).toBe('hide')
    }
    for (const href of ['/posts', '/notes']) {
      expect(barLinks().find((link) => link.getAttribute('href') === href)?.dataset.compact).toBe(
        undefined,
      )
    }
  })

  it('「更多」搬回顶栏：容器在栏上，一言与项目在它的下拉里', () => {
    renderHeader()
    const quick = screen.getByRole('navigation', { name: messages['nav.quick'] })
    expect(quick.textContent).toContain(messages['nav.more'])

    const more = [...quick.querySelectorAll('.nav-flyout')].find(
      (node) => node.querySelector('.nav-link')?.textContent?.trim() === messages['nav.more'],
    ) as HTMLElement

    expect(more).toBeTruthy()
    // 容器自身不是链接（没有 /more 这个路由），子项才可去
    expect(more.querySelector('a.nav-link')).toBeNull()
    expect(
      [...more.querySelectorAll('.nav-flyout__panel a')].map((link) => link.getAttribute('href')),
    ).toEqual(['/says', '/projects'])
    // 顶栏不再有「页面」这一条：它的目录挂在首页下拉上
    expect(quick.textContent).not.toContain(messages['nav.pages'])
  })

  it('头像也是首页入口，且不展开任何资料菜单', () => {
    renderHeader()
    // 桌面有两个首页入口：文字「首页」与头像。这里点的是头像
    const home = document.querySelector('.nav-avatar') as HTMLElement
    expect(home.getAttribute('href')).toBe('/')
    expect(home.getAttribute('aria-label')).toBe(messages['nav.home'])
    fireEvent.click(home)
    expect(panel()).toBeNull()
  })

  it('当前页面在顶栏里有 aria-current', () => {
    renderHeader()
    const active = barLinks().filter((link) => link.getAttribute('aria-current') === 'page')

    expect(active.map((link) => link.getAttribute('href'))).toEqual(['/posts'])
  })
})

describe('桌面悬停下拉：也是同一棵树的另一种展示', () => {
  it('下拉只列分类，不再重复「全部文章」——入口本身就是那个目的地', () => {
    renderHeader()
    // 首页也带下拉（页面目录），所以按 href 定位，不能取第一个
    const flyout = [...document.querySelectorAll('.nav-flyout')].find(
      (node) => node.querySelector('.nav-link')?.getAttribute('href') === '/posts',
    ) as HTMLElement

    expect(flyout).toBeTruthy()
    // 入口自身仍然是一条链接，点一下就进列表页
    expect(flyout.querySelector('.nav-link')?.getAttribute('href')).toBe('/posts')

    const links = [...flyout.querySelectorAll('.nav-flyout__panel a')].map((link) =>
      link.getAttribute('href'),
    )
    // 只剩子项：有鼠标时不需要在下拉里再列一遍同一个地址
    expect(links).toEqual(['/categories/tech'])
    expect(flyout.querySelector('.nav-flyout__panel')?.textContent).not.toContain(
      messages['nav.allArticles'],
    )
  })

  it('首页下拉列出各独立页面：这是「页面」在 PC 端的入口', () => {
    renderHeader()
    const homeFlyout = [...document.querySelectorAll('.nav-flyout')].find(
      (flyout) => flyout.querySelector('.nav-link')?.getAttribute('href') === '/',
    ) as HTMLElement

    expect(homeFlyout).toBeTruthy()
    expect(
      [...homeFlyout.querySelectorAll('.nav-flyout__list a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).toEqual(['/pages/site'])
    // 页面没有自己的索引页，下拉里也就没有「全部页面」这一行
    expect(homeFlyout.textContent).not.toContain('全部页面')
    // `/pages` 本身不是可去的目的地，不该出现在任何链接里
    expect(
      [...document.querySelectorAll('.nav-flyout__panel a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).not.toContain('/pages')
  })

  it('下拉是抽屉的子集：抽屉多出的只有二次确认行', () => {
    renderHeader()
    const flyoutHrefs = [...document.querySelectorAll('.nav-flyout__panel a')].map((link) =>
      link.getAttribute('href'),
    )

    const node = openMenu()
    const menuHrefs = [...node.querySelectorAll('nav details a')].map((link) =>
      link.getAttribute('href'),
    )

    // 同一份 branch：下拉里的每一项都能在抽屉里找到
    for (const href of flyoutHrefs) expect(menuHrefs).toContain(href)
    // 「更多」搬回顶栏后也有了自己的下拉，于是抽屉里唯一多出来的
    // 就是目录入口自己列表页的二次确认行（触屏没有悬停，需要再点一次）
    expect(menuHrefs.filter((href) => !flyoutHrefs.includes(href))).toEqual(['/', '/posts'])
  })

  it('顶栏入口不带箭头 / more 图标：折叠箭头只在菜单抽屉里出现', () => {
    renderHeader()
    const quick = screen.getByRole('navigation', { name: messages['nav.quick'] })

    // 顶栏里每个入口都只有文字，没有任何 svg 图标（「更多」同样不带箭头）
    for (const link of quick.querySelectorAll('.nav-link')) {
      expect(link.querySelector('svg')).toBeNull()
    }
    expect(
      [...quick.querySelectorAll('.nav-link')].map((link) => (link.textContent ?? '').trim()),
    ).toEqual([
      messages['nav.home'],
      messages['nav.articles'],
      messages['nav.diaries'],
      messages['nav.explore'],
      messages['nav.friends'],
      messages['nav.more'],
    ])

    // 抽屉里的折叠箭头仍在：它是唯一表示「还有一层」的地方
    const node = openMenu()
    expect(node.querySelector('.nav-group__chevron')).not.toBeNull()
  })

  it('下拉里一律没有「全部 X」：入口本身就是那个目的地', () => {
    renderHeader()
    const panels = [...document.querySelectorAll('.nav-flyout__panel')] as HTMLElement[]
    expect(panels.length).toBeGreaterThan(0)

    for (const panel of panels) {
      for (const key of ['nav.allArticles', 'nav.allDiaries'] as const) {
        expect(panel.textContent).not.toContain(messages[key])
      }
    }
    // 页面下拉里也没有「全部页面」（主题没有 /pages 索引页）
    expect(document.body.textContent).not.toContain('全部页面')
  })

  it('手机断点收起下拉面板，入口本身仍是普通链接', () => {
    const css = readFileSync(join(import.meta.dirname, '../src/app/globals.css'), 'utf8')

    expect(css).toMatch(
      /@media \(width < 48rem\) \{[\s\S]*?\.nav-flyout__panel \{[\s\S]*?display: none/,
    )
    expect(css).toMatch(/@media \(width >= 48rem\) \{[\s\S]*?\.nav-flyout \{[\s\S]*?display: flex/)
    // 下拉宽度统一在基础规则里（min-width 7.5rem），桌面断点不再单独覆盖
    expect(css).toMatch(/\.nav-flyout__card \{\s*min-width: 7\.5rem;/)
    expect(css).not.toMatch(/@media \(width >= 48rem\) \{[^@]*\.nav-flyout__card/)
    // 键盘可达：焦点进入时同样展开
    expect(css).toContain(':focus-within > .nav-flyout__panel')
    // 顶栏不再有箭头图标
    expect(css).not.toContain('.nav-link__chevron')
  })
})

describe('手机抽屉里的「本文目录」', () => {
  const toc = [
    { id: 'h-intro', text: '写在前面', depth: 2 as const },
    { id: 'h-detail', text: '具体做法', depth: 2 as const },
    { id: 'h-sub', text: '一个子节', depth: 3 as const },
  ]

  afterEach(() => {
    act(() => tocStore.clear())
  })

  it('阅读页分离出「导航 / 阅读」左右切换：默认展示非折叠目录与回到顶部，切到导航可看全站入口', () => {
    renderHeader()
    act(() => tocStore.setItems(toc))

    const node = openMenu()
    const tabs = [...node.querySelectorAll('[role="tab"]')]
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      messages['nav.tabNav'],
      messages['nav.tabReading'],
    ])
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true')

    // 阅读视图：无 <details> 折叠，标题行左「目录」右「回到顶部」，下方平铺目录锚点
    const tocSection = node.querySelector('.nav-toc') as HTMLElement
    expect(tocSection).toBeTruthy()
    expect(tocSection.tagName).not.toBe('DETAILS')
    expect(tocSection.querySelector('summary')).toBeNull()
    const tocHeader = tocSection.querySelector('.nav-toc__header') as HTMLElement
    expect(tocHeader).toBeTruthy()
    expect(tocHeader.querySelector('.nav-toc__title')?.textContent?.trim()).toBe(
      messages['toc.title'],
    )
    expect(tocHeader.querySelector('.nav-toc__top-btn')?.textContent?.trim()).toBe(
      messages['action.backToTop'],
    )
    expect([...tocSection.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '#h-intro',
      '#h-detail',
      '#h-sub',
    ])
    expect(node.querySelector('.nav-section')).toBeNull()

    // 切到「导航」页签：展示原站点导航逻辑
    fireEvent.click(tabs[0] as HTMLElement)
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true')
    expect(node.querySelector('.nav-toc')).toBeNull()
    expect(node.querySelector('.nav-section')).toBeTruthy()
  })

  it('只有一节时不展示切换栏与目录：直接展示站点导航', () => {
    renderHeader()
    act(() => tocStore.setItems([toc[0]!]))

    const node = openMenu()
    expect(node.querySelector('[role="tablist"]')).toBeNull()
    expect(node.querySelector('.nav-toc')).toBeNull()
    expect(node.querySelector('.nav-section')).toBeTruthy()
  })

  it('离开阅读页后目录被清空：菜单自动切回站点导航，不会残留上一篇的章节', () => {
    renderHeader()
    act(() => tocStore.setItems(toc))
    expect(openMenu().querySelector('.nav-toc')).toBeTruthy()

    act(() => tocStore.clear())
    expect(panel()!.querySelector('.nav-toc')).toBeNull()
    expect(panel()!.querySelector('[role="tablist"]')).toBeNull()
    expect(panel()!.querySelector('.nav-section')).toBeTruthy()
  })

  it('点目录项或回到顶部后收起菜单：跳转与「关掉遮挡」是同一次点击', async () => {
    const scrollTo = vi.fn()
    window.scrollTo = scrollTo
    renderHeader()
    act(() => tocStore.setItems(toc))

    const node = openMenu()
    fireEvent.click(node.querySelector('.nav-toc__top-btn') as HTMLElement)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    await waitFor(() => expect(panel()).toBeNull())

    const reopened = openMenu()
    fireEvent.click(reopened.querySelector('.nav-toc a') as HTMLElement)
    await waitFor(() => expect(panel()).toBeNull())
  })
})

describe('桌面顶栏的排布契约', () => {
  const css = readFileSync(join(import.meta.dirname, '../src/app/globals.css'), 'utf8')
  const tokens = readFileSync(
    join(import.meta.dirname, '../src/design-system/tokens/tokens.css'),
    'utf8',
  )

  it('头像贴最左、链接整组贴右、中间留空由 margin-right:auto 推出来', () => {
    // 用 auto margin 而不是 space-between：条目数量变化时链接不会漂移
    expect(css).toMatch(/\.nav-quick__list > li:first-child \{[\s\S]*?margin-right: auto/)
    expect(css).toMatch(
      /@media \(width >= 48rem\) \{[\s\S]*?\.nav-card \{[\s\S]*?justify-content: space-between/,
    )
  })

  it('桌面两态的几何：顶部 4.25rem 通栏、悬浮 3rem 卡片', () => {
    // 手机底部胶囊的高度仍由 tokens.css 里的 --nav-bar-height 承担
    expect(tokens).toContain('--nav-bar-height: 3.5rem')
    expect(tokens).toContain('--nav-topbar-height: 4.25rem')
    expect(tokens).toContain('--nav-dock-height: 3rem')

    expect(css).toMatch(/\.nav-card \{[\s\S]*?height: var\(--nav-topbar-height\)/)
    expect(css).toMatch(
      /\[data-mode='floating'\] \.nav-card,\s*\.site-nav\[data-mode='hidden'\] \.nav-card \{[^}]*height: var\(--nav-dock-height\)/,
    )
    // 占位块跟着顶部状态的高度走：两种桌面状态切换时正文不会跳
    expect(css).toMatch(/\.site-nav-spacer \{[\s\S]*?height: var\(--nav-topbar-height\)/)
  })

  it('导航链接用圆角短线标记悬停和当前页，不铺按钮底色', () => {
    const hover = css.match(/\.nav-link:hover \{([\s\S]*?)\}/)?.[1] ?? ''
    const indicator = css.match(/\.nav-link::after \{([\s\S]*?)\}/)?.[1] ?? ''
    expect(hover).not.toContain('background')
    expect(hover).not.toContain('box-shadow')
    expect(indicator).toContain('width: 1.25rem')
    expect(indicator).toContain('border-radius: var(--radius-pill)')
    expect(css).toMatch(/\.nav-link\[data-active='true'\]::after \{[^}]*opacity: 1/)
    expect(css).toMatch(/\.nav-link:hover::after \{\s*opacity: 1/)
    // 当前页的短线常亮，悬停必须另有变化；下拉展开时入口保持点亮
    expect(css).toMatch(/\.nav-link\[data-active='true'\]:hover::after \{\s*transform: [^;]*scaleX/)
    expect(css).toMatch(/:where\(\.nav-flyout:hover\) > \.nav-link::after/)
    expect(css).toMatch(/\.nav-avatar:hover > \* \{\s*transform: scale/)
    expect(css).not.toContain('.nav-avatar::after')
    expect(css).not.toContain(".nav-avatar[aria-current='page']::after")
  })

  it('移动端 Dock 是轻毛玻璃胶囊：外框全圆、内部热区同心、激活铺胶囊底', () => {
    // 外框：--radius-pill 全圆 + 60px 高、上下 8px 内边距 → 内部热区 44px 同心
    const mobile =
      css.match(/@media \(width < 48rem\) \{[\s\S]*?\.nav-card \{([\s\S]*?)\}/)?.[1] ?? ''
    expect(mobile).toContain('height: 3.75rem')
    expect(mobile).toContain('border-radius: var(--radius-pill)')
    // 内部元素（头像 / 导航项 / 菜单键）统一 2.75rem 热区
    expect(css).toMatch(
      /@media \(width < 48rem\) \{[\s\S]*?\.nav-avatar \{[^}]*border-radius: var\(--radius-pill\)/,
    )
    expect(css).toMatch(/@media \(width < 48rem\) \{[\s\S]*?\.nav-link \{[^}]*height: 2\.75rem/)
    expect(css).toMatch(
      /@media \(width < 48rem\) \{[\s\S]*?\.nav-menu-trigger \{[^}]*height: 2\.75rem/,
    )
    // 触屏激活：全圆胶囊底替代桌面短线（::after 在移动端退场）
    expect(css).toMatch(
      /@media \(width < 48rem\) \{[\s\S]*?\.nav-link\[data-active='true'\] \{[^}]*background-color: var\(--nav-item-active\)/,
    )
    // 轻毛玻璃参数集中在 tokens.css 的 --nav-dock-*，断点内只引用
    expect(tokens).toContain(
      '--nav-dock-backdrop: color-mix(in srgb, var(--color-paper) 82%, transparent)',
    )
    expect(tokens).toContain(
      '--nav-dock-edge: color-mix(in srgb, var(--color-ink) 6%, transparent)',
    )
    expect(css).toMatch(
      /@media \(width < 48rem\) \{[\s\S]*?\.site-nav \{[^}]*--nav-backdrop: var\(--nav-dock-backdrop\)/,
    )
    expect(css).toMatch(/@media \(width < 48rem\) \{[\s\S]*?\.site-nav \{[^}]*--nav-blur: 16px/)
  })

  it('移动导航和两处头像使用同一圆角', () => {
    for (const selector of ['nav-card', 'nav-avatar']) {
      const rule = css.match(new RegExp(`\\.${selector} \\{([\\s\\S]*?)\\}`))?.[1] ?? ''
      expect(rule).toContain('border-radius: var(--nav-dock-radius)')
    }
    expect(css).toMatch(
      /\.nav-avatar__image,\s*\.nav-avatar__fallback \{[^}]*border-radius: inherit/,
    )
    expect(css).toMatch(
      /@media \(width >= 48rem\) \{\s*\.site-nav\[data-mode='top'\] \.nav-glass \{\s*opacity: 0/,
    )
  })
})

describe('菜单：完整导航与分区', () => {
  it('主导航与桌面顶栏同序：页面 / 文章 / 日记 / 探索 / 友链，最后一行是「更多」', () => {
    renderHeader()
    const node = openMenu()

    const main = node.querySelector('nav') as HTMLElement
    // 顶层行（不含折叠区里的子项）：页面折叠 / 文章折叠 / 日记 / 探索 / 友链 / 更多
    // 「页面」是纯目录，数据里排在友链之后，抽屉里提到最前与顶栏读起来一致
    const rows = [...main.querySelectorAll(':scope > ul > li')].map((li) =>
      (li.querySelector('summary, a') as HTMLElement).textContent?.trim(),
    )

    expect(rows).toEqual([
      messages['nav.home'],
      messages['nav.articles'],
      messages['nav.diaries'],
      messages['nav.explore'],
      messages['nav.friends'],
      messages['nav.more'],
    ])
  })

  it('目录型入口的子项挂在自己的折叠里，标题就是入口自己的名字', () => {
    renderHeader()
    const node = openMenu()

    // 第一个 details 现在是「页面」那一组，按标题点名取文章组
    const details = [...node.querySelectorAll('details')].find((item) =>
      item.querySelector('summary')?.textContent?.includes(messages['nav.articles']),
    ) as HTMLElement
    expect(details).toBeTruthy()
    // 折叠头 = 文章，不再是另一份「文章分类」分组
    expect(details.querySelector('summary')?.textContent).toContain(messages['nav.articles'])
    expect(node.textContent).not.toContain(messages['nav.categories'])

    // 折叠头里的主链接直接指向该入口列表页，子项只保留真实子分类
    const links = [...details.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/posts', '/categories/tech'])
    expect(details.textContent).toContain(messages['nav.articles'])
    expect(details.textContent).toContain('技术')
  })

  it('每个目的地只出现一次：菜单不是第二套导航', () => {
    renderHeader()
    const node = openMenu()

    const hrefs = [...node.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    const counts = new Map<string, number>()
    for (const href of hrefs) counts.set(href!, (counts.get(href!) ?? 0) + 1)

    for (const href of ['/', '/posts', '/notes', '/explore', '/friends']) {
      expect([href, counts.get(href)]).toEqual([href, 1])
    }
    // 「页面」没有索引页：抽屉里不该有指向 `/pages` 的链接
    expect(counts.get('/pages')).toBeUndefined()
    // 但它的子项仍在（PC 由首页下拉承载，手机由抽屉承载）
    expect(counts.get('/pages/site')).toBe(1)
  })

  it('「页面」抽屉里只有各独立页面：没有「全部页面」这一行', () => {
    renderHeader()
    const node = openMenu()

    const details = [...node.querySelectorAll('details')].find((el) =>
      el.querySelector('summary')?.textContent?.includes(messages['nav.home']),
    ) as HTMLElement
    expect(details).toBeTruthy()

    // 折叠区里直接就是子项，第一行不是回列表页的「全部页面」
    expect([...details.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/pages/site',
    ])
    expect(details.textContent).not.toContain('全部页面')
  })

  it('「更多」是一行菜单，不是分区：和目录型入口同一套折叠结构', () => {
    renderHeader()
    const node = openMenu()

    // 不再有带标题的独立分区
    expect(node.querySelector(`section[aria-label="${messages['nav.more']}"]`)).toBeNull()
    expect(node.querySelector('.nav-section__title')).toBeNull()

    // 它就是这张列表里的最后一行，折叠头是「更多」
    const list = node.querySelector('nav > ul') as HTMLElement
    const lastRow = list.lastElementChild as HTMLElement
    expect(lastRow.tagName).toBe('LI')

    const details = lastRow.querySelector('details') as HTMLElement
    expect(details).toBeTruthy()
    const summary = details.querySelector('summary') as HTMLElement
    expect(summary.textContent?.trim()).toBe(messages['nav.more'])
    // 折叠头不是链接：点它只展开，没有「/more」这种落地页
    expect(summary.querySelector('a')).toBeNull()
    // 和其它折叠行一样带箭头
    expect(summary.querySelector('.nav-group__chevron')).not.toBeNull()

    // 子项是标了 more 的入口，且不重复主导航
    const childHrefs = [...details.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    expect(childHrefs).toEqual(['/says', '/projects'])
    for (const href of ['/posts', '/notes', '/explore', '/friends']) {
      expect(childHrefs).not.toContain(href)
    }
  })

  it('「更多」里没有「全部」那一行：它自己没有列表页', () => {
    renderHeader()
    const node = openMenu()
    const details = [...node.querySelectorAll('details')].pop() as HTMLElement

    const summary = details.querySelector('summary') as HTMLElement
    const childLinks = [...details.querySelectorAll('a')].map((link) => link.textContent?.trim())
    // 与文章 / 日记不同，这里不该出现「全部…」的二次确认行
    expect(summary.textContent).toBe(messages['nav.more'])
    expect(childLinks).not.toContain(messages['nav.allArticles'])
    expect(childLinks.every((label) => !label?.startsWith('全部'))).toBe(true)
  })

  it('子项是当前页时「更多」默认展开，与目录型入口同一判定', () => {
    state.pathname = '/says'
    renderHeader()
    const node = openMenu()
    const details = [...node.querySelectorAll('details')].pop() as HTMLElement

    expect(details.hasAttribute('open')).toBe(true)
    const summary = details.querySelector('summary') as HTMLElement
    expect(summary.getAttribute('data-active')).toBe('true')
  })

  it('手风琴：展开一组时收起同列的其它组', () => {
    renderHeader()
    const node = openMenu()
    const groups = [...node.querySelectorAll('details')] as HTMLDetailsElement[]
    expect(groups.length).toBeGreaterThan(1)

    // jsdom 不实现「点 summary → 改 open → 派发 toggle」这条浏览器行为，手动模拟
    const openGroup = (el: HTMLDetailsElement) => {
      el.open = true
      fireEvent(el, new Event('toggle'))
    }

    openGroup(groups[0])
    expect(groups[0].open).toBe(true)

    openGroup(groups[1])
    expect(groups[1].open).toBe(true)
    // 上一组被收起：面板高度稳定，同时只展开一个
    expect(groups[0].open).toBe(false)

    // 展开最后一组（更多）时同样收起别的
    const last = groups[groups.length - 1]
    openGroup(last)
    expect(last.open).toBe(true)
    expect(groups.filter((group) => group.open)).toEqual([last])
  })

  it('手风琴不越界：收起只发生在同一张列表内', () => {
    renderHeader()
    const node = openMenu()

    // 列表外的 details 不该被波及（当前菜单只有一张列表，这条钉住作用域）
    const outside = document.createElement('details')
    outside.open = true
    node.parentElement?.appendChild(outside)

    const first = node.querySelector('details') as HTMLDetailsElement
    first.open = true
    fireEvent(first, new Event('toggle'))

    expect(outside.open).toBe(true)
    outside.remove()
  })

  it('没有分类时显示真实空态，且入口本身仍然可达', () => {
    render(
      <SiteHeaderClient
        nav={buildNav({
          '/posts': {
            entryLabel: 'nav.allArticles',
            emptyLabel: 'nav.noCategories',
            errorLabel: 'nav.categoriesUnavailable',
            status: 'empty',
            items: [],
          },
        })}
        siteName="Folio"
        avatarUrl={null}
        messages={messages}
        searchEnabled={false}
      />,
    )
    const node = openMenu()
    expect(node.textContent).toContain(messages['nav.noCategories'])
    // 空态不能把 /articles 一起藏掉
    expect(node.querySelector('a[href="/posts"]')).not.toBeNull()
  })

  it('设置已迁到页脚：菜单里不再有任何 radio 或设置标题', () => {
    renderHeader()
    const node = openMenu()

    // 全站唯一入口在页脚，菜单不再挂第二份：一个 radio 都不该出现
    expect(node.querySelectorAll('input[type="radio"]')).toHaveLength(0)
    expect(node.textContent).not.toContain(messages['nav.theme'])
    expect(node.textContent).not.toContain(messages['nav.language'])
    expect(node.querySelector('.nav-settings')).toBeNull()
  })
})

describe('菜单：关闭行为与焦点', () => {
  it('Escape 关闭并把焦点还给菜单按钮', async () => {
    renderHeader()
    openMenu()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(menuButton().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(menuButton())
    await waitFor(() => expect(panel()).toBeNull())
  })

  it('点击菜单外部关闭', async () => {
    renderHeader()
    openMenu()

    fireEvent.pointerDown(document.body)
    await waitFor(() => expect(panel()).toBeNull())
  })

  it('点在菜单内部不会关闭', () => {
    renderHeader()
    const node = openMenu()

    fireEvent.pointerDown(node)
    expect(panel()).not.toBeNull()
  })
})

describe('结构：玻璃层不能挂在带滤镜的卡片上', () => {
  /**
   * 回归护栏。`backdrop-filter` 会让元素成为 `position: fixed` 后代的包含块：
   * 一旦把 `.glass-nav` 直接写在 `.nav-card` 上，移动端菜单（fixed 到视口）
   * 就会被缩进卡片里 —— 实测面板宽度从 350px 掉到 161px。
   * 因此玻璃必须落在卡片内部独立的绝对定位层上。
   */
  it('玻璃与光斑是卡片内的独立层，卡片本身不带 glass-nav', () => {
    const { container } = renderHeader()
    const card = container.querySelector('.nav-card')

    expect(card).not.toBeNull()
    expect(card?.classList.contains('glass-nav')).toBe(false)
    expect(card?.querySelector(':scope > .nav-glass')).not.toBeNull()
    expect(card?.querySelector(':scope > .nav-spotlight')).not.toBeNull()
  })
})
