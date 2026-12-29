'use client'

import { cn } from '@/lib/utils/cn'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useState, type ReactNode, type RefObject, type SyntheticEvent } from 'react'
import {
  hasLanding,
  HOME_NAV,
  isNavItemActive,
  type NavBranchItem,
  type NavEntry,
} from '@/core/navigation'
import type { MessageKey } from '@/lib/i18n/dictionary'
import { SheetHandle } from '@/components/ui/sheet-handle'
import { VaulSheet } from '@/components/ui/vaul-sheet'

interface SiteNavMenuProps {
  /** 由触发器通过 aria-controls 指向；也是测试定位面板的锚点 */
  id: string
  /** 正在播放收起动画（此时仍在 DOM 里，关闭态已对辅助技术生效） */
  closing: boolean
  /**
   * 导航树，与顶栏是同一份。
   *
   * 这里不再收「主导航 / 更多 / 分组」三份数据：菜单只是把同一棵树按
   * `section` 分成两段渲染，父级入口的子项就挂在它自己的 `branch` 上。
   */
  nav: NavEntry[]
  /** 主题配置 `nav.more.subMenu`：整份接管「更多」的子项（非空时不渲染内置的一言 / 项目） */
  moreItems?: NavBranchItem[]
  messages: Record<MessageKey, string>
  /** 点击任意导航项后收起菜单（不还原焦点：焦点已经跟着页面走了） */
  onNavigate: () => void
  /** 把手拖到底 / 直接点一下把手：收起抽屉，等价于收起菜单 */
  onDismiss: () => void
  panelRef: RefObject<HTMLDivElement | null>
  /**
   * 可选 Portal 挂载点；默认挂 `document.body`，作为全局托盘覆盖底部导航栏。
   */
  container?: RefObject<HTMLElement | null>
  /**
   * 当前阅读页的「本文目录」。
   *
   * 位置定在「站点身份」与主导航之间：移动端展开后第一屏就能看到目录，
   * 与设置区（固定在面板底部）互不挤压。
   *
   * 调用方（`SiteHeaderClient`）只在目录 ≥2 节时才传值 —— 传 `undefined`
   * 时这里不留空容器、不显示空标题，`nav-section` 也不画分隔线。
   * 传进来的是列表本体，标题与折叠头由这里统一渲染（`<details>`）。
   * 数据来自阅读页推到 `lib/reading/toc-store` 的 `TocItem[]`。
   */
  tocSlot?: ReactNode
}

/**
 * 完整菜单面板（移动端）
 *
 * 桌面在 ≥48rem 把它收起：顶栏已经是完整横向导航，不再需要托盘。
 * 面板本身保留同一套结构与开关逻辑，手机（以及没有 hover 的大屏）使用。
 *
 * 结构固定为：站点身份 → 当前阅读页的「本文目录」（有则显示）→ 一张导航列表。
 * 列表里每一行都来自 `nav` 里的同一个 `NavEntry`；「更多」只是这张列表的
 * 最后一行（`section: 'more'` 的入口收在它自己的折叠里），不是第四个分区。
 *
 * 为什么目录要放在这里：手机上没有右侧栏，正文里的目录折叠又要滚到文末
 * 才看得见；放进抽屉则「随手一按」就能跳到任一章节。它与站点导航之间
 * 用标题（目录 / 主导航）与虚线分开——两者是两种不同的定位方式，
 * 视觉上不能连成一片。
 *
 * 它是导航的展开形态，不是第二套导航：目录型入口的父子关系就写在数据里
 * （`entry.branch`），不另存一份分组清单，也不手工映射分组标题。
 *
 * 它不是模态对话框：不劫持焦点、不加 `aria-modal`、不锁背景滚动。
 * 菜单只是导航的展开形态——用户随时可以点页面其它地方继续阅读。
 */
/** 手机端导航/阅读托盘的三档吸附高度（占视口高度比例） */
const NAV_TRAY_SNAP_POINTS = [0.48, 0.72, 0.9] as const

export function SiteNavMenu({
  id,
  closing,
  nav,
  moreItems = [],
  messages,
  onNavigate,
  onDismiss,
  panelRef,
  container,
  tocSlot,
}: SiteNavMenuProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentQuery = searchParams.toString()
  const currentUrl = currentQuery ? `${pathname}?${currentQuery}` : pathname

  const hasToc = Boolean(tocSlot)
  const [tab, setTab] = useState<'nav' | 'reading'>(() => (tocSlot ? 'reading' : 'nav'))
  const currentTab = hasToc ? tab : 'nav'

  const handleBackToTop = useCallback(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    onDismiss()
  }, [onDismiss])

  // 同一棵树的两个投影：分区只是呈现，不是第二份配置
  const mainEntries = nav.filter((entry) => (entry.section ?? 'main') === 'main')
  const pagesEntry = mainEntries.find((entry) => entry.linkable === false && entry.branch)
  const mainNav = mainEntries.filter((entry) => entry !== pagesEntry)
  const homeEntry: NavEntry = {
    ...HOME_NAV,
    feature: pagesEntry?.feature ?? 'pages',
    branch: pagesEntry?.branch,
  }
  const moreNav = nav.filter((entry) => entry.section === 'more')

  /**
   * 手风琴：展开一组时收起同一张列表里的其它组。
   *
   * 不用 React state 管「哪一组开着」——`<details>` 的 open 本来就是
   * 浏览器自己的状态，接管它反而要多维护一份副本，还会在无 JS 时失效。
   * 这里只在 `toggle` 事件里把兄弟节点关掉，DOM 仍是唯一事实来源。
   *
   * 收起的理由：一行展开后会把后面的入口推到面板底部之外，列表一长
   * 就要边滚边找；同时只开一组，面板高度稳定，也更容易看出
   * 「展开的是哪一个」。
   */
  const onGroupToggle = useCallback((event: SyntheticEvent<HTMLDetailsElement>) => {
    const current = event.currentTarget
    // 只在「刚展开」时处理；收起是用户自己的动作，不需要连带处理
    if (!current.open) return
    const scope = current.closest('.nav-list')
    if (!scope) return
    for (const other of scope.querySelectorAll<HTMLDetailsElement>('details')) {
      if (other !== current && other.open) other.open = false
    }
  }, [])

  return (
    <VaulSheet
      variant="nav"
      id={id}
      open={!closing}
      onOpenChange={(open) => {
        if (!open) onDismiss()
      }}
      // 非模态：不劫持焦点、不锁背景滚动、不加 aria-modal——菜单只是
      // 导航的展开形态，用户随时可以点页面其它地方继续阅读。
      modal={false}
      panelRef={panelRef}
      container={container}
      snapPoints={NAV_TRAY_SNAP_POINTS}
      defaultSnapIndex={0}
      portalOverlay={
        <span aria-hidden="true" className="nav-scrim" data-motion={closing ? 'leave' : 'enter'} />
      }
      className="nav-panel"
    >
      {/* 把手与「导航 / 阅读」左右切换区（整块属于顶部拖动区，空白处可拖拉调高度） */}
      <SheetHandle
        panelRef={panelRef}
        onDismiss={onDismiss}
        label={messages['action.close']}
        gesture="external"
      >
        {hasToc ? (
          <div role="tablist" aria-label={messages['nav.main']} className="nav-tray-tabs">
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'nav'}
              data-active={currentTab === 'nav' ? 'true' : undefined}
              className="nav-tray-tab"
              onClick={() => setTab('nav')}
            >
              {messages['nav.tabNav']}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'reading'}
              data-active={currentTab === 'reading' ? 'true' : undefined}
              className="nav-tray-tab"
              onClick={() => setTab('reading')}
            >
              {messages['nav.tabReading']}
            </button>
          </div>
        ) : null}
      </SheetHandle>

      <div className="nav-panel__scroll" data-sheet-scroll="">
        {currentTab === 'reading' && tocSlot ? (
          <div className="nav-toc" role="region" aria-label={messages['toc.title']}>
            <div className="nav-toc__header">
              <p className="nav-toc__title">{messages['toc.title']}</p>
              <button type="button" className="nav-toc__top-btn" onClick={handleBackToTop}>
                <i aria-hidden="true" className="i-mingcute-arrow-up-circle-line size-[0.875rem]" />
                <span>{messages['action.backToTop']}</span>
              </button>
            </div>
            {tocSlot}
          </div>
        ) : (
          <nav aria-label={messages['nav.main']} className="nav-section">
            <ul className="nav-list">
              <NavEntryRow
                entry={homeEntry}
                pathname={pathname}
                currentUrl={currentUrl}
                messages={messages}
                onNavigate={onNavigate}
                onGroupToggle={onGroupToggle}
              />
              {mainNav.map((entry) => (
                <NavEntryRow
                  key={entry.href}
                  entry={entry}
                  pathname={pathname}
                  currentUrl={currentUrl}
                  messages={messages}
                  onNavigate={onNavigate}
                  onGroupToggle={onGroupToggle}
                />
              ))}

              {/*
               * 「更多」是**一行菜单**，不是一个分区：它和其他入口一样是
               * 可折叠的一行（`<details>`），子项收在自己的折叠里。
               */}
              {moreNav.length > 0 || moreItems.length > 0 ? (
                <NavMoreGroup
                  entries={moreItems.length > 0 ? [] : moreNav}
                  moreItems={moreItems}
                  pathname={pathname}
                  currentUrl={currentUrl}
                  messages={messages}
                  onNavigate={onNavigate}
                  onGroupToggle={onGroupToggle}
                />
              ) : null}
            </ul>
          </nav>
        )}
      </div>
    </VaulSheet>
  )
}

/**
 * 一行导航。
 *
 * 普通入口就是一条链接；目录型入口用原生 `<details>`：触屏没有 hover，
 * 折叠列表是唯一能让「分类几十条」不把菜单撑爆的形态，且键盘与无 JS 都可用。
 * 折叠头本身不是链接（点它是展开），进入该入口自身列表页的链接是
 * 折叠区的第一项——它的 href 取自 `entry`，不在数据里再存一份。
 */
function NavEntryRow({
  entry,
  pathname,
  currentUrl,
  messages,
  onNavigate,
  onGroupToggle,
}: {
  entry: NavEntry
  pathname: string
  currentUrl: string
  messages: Record<MessageKey, string>
  onNavigate: () => void
  onGroupToggle: (event: SyntheticEvent<HTMLDetailsElement>) => void
}) {
  const branch = entry.branch
  // 列表页默认就是入口自身；日记是例外，由 `listHref` 指明（见导航类型）
  const listHref = branch?.listHref ?? entry.href
  // 列表页上「当前页」归列表那一行，入口不再重复声明（见 isNavItemActive）
  const active = isNavItemActive(entry, pathname, branch?.listHref)
  if (!branch) {
    return (
      <li>
        <Link
          href={entry.href}
          onClick={onNavigate}
          aria-current={active ? 'page' : undefined}
          data-active={active ? 'true' : undefined}
          className="nav-row"
        >
          {messages[entry.label]}
        </Link>
      </li>
    )
  }

  // 已经在这个入口的详情页里时默认展开，省一次点击
  const hasActiveChild = branch.items.some(
    (item) => item.href === currentUrl || item.href === pathname,
  )
  const landing = hasLanding(entry)

  return (
    <li>
      <details
        className="nav-group"
        open={active || hasActiveChild || undefined}
        onToggle={onGroupToggle}
      >
        <summary className="nav-group__summary" data-active={active ? 'true' : undefined}>
          {landing ? (
            <Link
              href={listHref}
              onClick={(event) => {
                event.stopPropagation()
                onNavigate()
              }}
              aria-current={pathname === listHref ? 'page' : undefined}
              className="nav-group__link"
            >
              {messages[entry.label]}
            </Link>
          ) : (
            <span>{messages[entry.label]}</span>
          )}
          <ChevronIcon />
        </summary>

        <ul className="nav-group__list">
          {branch.status === 'ok' ? (
            branch.items.map((item) => {
              const itemActive = item.href === currentUrl
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={itemActive ? 'page' : undefined}
                    data-active={itemActive ? 'true' : undefined}
                    title={item.label}
                    className="nav-row nav-row--child"
                  >
                    {item.label}
                  </Link>
                </li>
              )
            })
          ) : (
            <li className="nav-group__empty">
              {messages[branch.status === 'error' ? branch.errorLabel : branch.emptyLabel]}
            </li>
          )}
        </ul>
      </details>
    </li>
  )
}

/**
 * 「更多」折叠行。
 *
 * 数据上它仍然是「标了 `section: 'more'` 的那些入口」，不是第二份清单——
 * 这里只是换了个呈现：一行折叠头 + 自己的子项，和文章 / 日记
 * 完全同构（同一个 `.nav-group`、同一个 chevron、同样在 active 时默认展开）。
 *
 * 与其它折叠行唯一的差别：它没有自己的列表页（没有 `/more` 这种路由），
 * 所以折叠区里不出现「全部 X」那一行。折叠头本身不是链接，点它只展开。
 */
function NavMoreGroup({
  entries,
  moreItems,
  pathname,
  currentUrl,
  messages,
  onNavigate,
  onGroupToggle,
}: {
  entries: NavEntry[]
  moreItems: NavBranchItem[]
  pathname: string
  currentUrl: string
  messages: Record<MessageKey, string>
  onNavigate: () => void
  onGroupToggle: (event: SyntheticEvent<HTMLDetailsElement>) => void
}) {
  // 子项里有一项是当前页 → 这一行也算「在这里」，和目录型入口同一套判定。
  // 配置接管的条目（moreItems）是成品字符串，直接按 href 比；外链永远不算当前页。
  const active =
    entries.some((entry) => isNavItemActive(entry, pathname, entry.branch?.listHref)) ||
    moreItems.some((item) => !item.external && item.href === pathname)
  const hasActiveChild =
    entries.some((entry) => entry.href === currentUrl || entry.href === pathname) ||
    moreItems.some((item) => !item.external && (item.href === currentUrl || item.href === pathname))

  return (
    <li>
      <details
        className="nav-group"
        open={active || hasActiveChild || undefined}
        onToggle={onGroupToggle}
      >
        <summary className="nav-group__summary" data-active={active ? 'true' : undefined}>
          <span>{messages['nav.more']}</span>
          <ChevronIcon />
        </summary>

        <ul className="nav-group__list">
          {entries.map((entry) => {
            const itemActive = isNavItemActive(entry, pathname, entry.branch?.listHref)
            return (
              <li key={entry.href}>
                <Link
                  href={entry.href}
                  onClick={onNavigate}
                  aria-current={itemActive ? 'page' : undefined}
                  data-active={itemActive ? 'true' : undefined}
                  className="nav-row nav-row--child"
                >
                  {messages[entry.label]}
                </Link>
              </li>
            )
          })}
          {/* 主题配置 `nav.more.subMenu` 接管的条目：成品文案，外链新窗口开 */}
          {moreItems.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                aria-current={!item.external && item.href === pathname ? 'page' : undefined}
                data-active={!item.external && item.href === pathname ? 'true' : undefined}
                className="nav-row nav-row--child"
                onClick={onNavigate}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

function ChevronIcon() {
  return <i className={cn('nav-group__chevron', 'i-mingcute-right-line')} />
}
