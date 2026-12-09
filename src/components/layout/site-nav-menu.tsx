'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  useCallback,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from 'react'
import { hasLanding, HOME_NAV, isNavItemActive, type NavEntry } from '@/core/navigation'
import type { MessageKey } from '@/lib/i18n/dictionary'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { CoverImage } from '@/components/ui/cover-image'
import { MingCuteIcon } from '@/components/ui/mingcute-icon'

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
  messages: Record<MessageKey, string>
  siteName: string
  avatarUrl: string | null
  /** 点击任意导航项后收起菜单（不还原焦点：焦点已经跟着页面走了） */
  onNavigate: () => void
  /** 把手拖到底 / 直接点一下把手：收起抽屉，等价于收起菜单 */
  onDismiss: () => void
  panelRef: RefObject<HTMLDivElement | null>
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
export function SiteNavMenu({
  id,
  closing,
  nav,
  messages,
  siteName,
  avatarUrl,
  onNavigate,
  onDismiss,
  panelRef,
  tocSlot,
}: SiteNavMenuProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentQuery = searchParams.toString()
  const currentUrl = currentQuery ? `${pathname}?${currentQuery}` : pathname

  // 同一棵树的两个投影：分区只是呈现，不是第二份配置
  const mainEntries = nav.filter((entry) => (entry.section ?? 'main') === 'main')
  /**
   * 抽屉的阅读顺序与桌面顶栏对齐：页面 → 文章 → 日记 → 探索 → 友链 → 更多。
   *
   * 「页面」是纯目录（`linkable: false`，自己没有列表页），在 `ALL_NAV` 里排在
   * 友链之后；但桌面顶栏把它挂在头像上、读起来是最前面那一段。抽屉里把它
   * 提到最前，两端顺序才一致，不会出现「桌面第一条是页面、手机排到最后」。
   * 位置变了，形态没变：它仍然是一行可折叠的分组（子项是各个独立页面），
   * 组里的「全部 X」与其它分组一样由 `NavEntryRow` 统一渲染。
   */
  const mainNav = [
    ...mainEntries.filter((entry) => entry.linkable === false),
    ...mainEntries.filter((entry) => entry.linkable !== false),
  ]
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

  /**
   * 把手：往下拖或直接点一下，收起抽屉。
   *
   * 面板的入场是 CSS 关键帧（`fill: both`），关键帧的填充值会盖住内联
   * transform，所以拖动期间用内联 `!important` 抢在最上层；松手前撤回它，
   * 再用脚本动画把剩下的位移放完——撤回与动画在同一次任务里发生，
   * 中间不会闪出面板归位的空帧。
   *
   * 阈值 96px：太短会在想滚列表时误关，太长又像拔不出来。
   */
  const dragRef = useRef<{ startY: number; dy: number } | null>(null)
  const draggedRef = useRef(false)
  const dismissedRef = useRef(false)

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    onDismiss()
  }, [onDismiss])

  const onHandleDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const panel = panelRef.current
      if (!panel) return
      draggedRef.current = false
      dragRef.current = { startY: event.clientY, dy: 0 }
      event.currentTarget.setPointerCapture(event.pointerId)
      panel.style.setProperty('transform', 'translate3d(0, 0, 0)', 'important')
    },
    [panelRef],
  )

  const onHandleMove = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const panel = panelRef.current
      const drag = dragRef.current
      if (!panel || !drag) return
      const dy = Math.max(0, event.clientY - drag.startY)
      if (dy > 8) draggedRef.current = true
      drag.dy = dy
      panel.style.setProperty('transform', `translate3d(0, ${dy}px, 0)`, 'important')
    },
    [panelRef],
  )

  const onHandleUp = useCallback(() => {
    const panel = panelRef.current
    const drag = dragRef.current
    dragRef.current = null
    if (!panel || !drag) return
    const { dy } = drag
    panel.style.removeProperty('transform')
    if (dy <= 0) return

    if (dy > 96) {
      const exit = panel.animate(
        [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }],
        { duration: 180, easing: 'ease-out', fill: 'forwards' },
      )
      void exit.finished.then(dismiss, dismiss)
      return
    }

    panel.animate(
      [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: 220, easing: 'ease-out' },
    )
  }, [dismiss, panelRef])

  const onHandleClick = useCallback(() => {
    // 拖过再松手会补发一次 click：那不是「点把手」，别借它关菜单
    if (draggedRef.current) {
      draggedRef.current = false
      return
    }
    dismiss()
  }, [dismiss])

  return (
    <BottomSheet
      variant="nav"
      panelRef={panelRef}
      id={id}
      className="nav-panel"
      closing={closing}
      // 关闭动画期间对辅助技术已经不可见，避免重复播报同一份链接
      aria-hidden={closing ? 'true' : undefined}
    >
      {/*
        抽屉把手：一条长圆角细条。真机能拖——往下拽到 96px 就收，
        没到就弹回；直接点一下也收。触摸时把它当作唯一的手势区，
        所以 `touch-action: none` 只写在它身上，列表照常滚动。
      */}
      <button
        type="button"
        aria-label={messages['action.close']}
        className="nav-panel__handle"
        onClick={onHandleClick}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        onPointerCancel={onHandleUp}
      >
        <span aria-hidden="true" className="nav-panel__handle-grip" />
      </button>

      <div className="nav-panel__scroll">
        {/*
          A. 站点身份：头像 + 站名，整块是回首页的链接。
          不再写「首页」那一行小字：每个站都是这一句，读完也不多知道什么。
          屏幕阅读器仍会读到它（sr-only），链接的可读名称不缺一块。
        */}
        <Link href={HOME_NAV.href} onClick={onNavigate} className="nav-identity">
          <span className="nav-identity__avatar">
            {avatarUrl ? (
              <CoverImage src={avatarUrl} alt="" width={40} height={40} className="size-full" />
            ) : (
              <span aria-hidden="true">{siteName.trim().charAt(0) || '·'}</span>
            )}
          </span>
          <span className="nav-identity__name">{siteName}</span>
          <span className="sr-only">{messages[HOME_NAV.label]}</span>
        </Link>

        {/*
          文章内目录：长目录不能把抽屉撑满，所以折叠头由这里统一给
          （`<details>` 默认展开，点一下收起来）。它与下面的站点导航
          之间靠虚线分隔，不用小标题——用户不需要读「目录」以外的分类名。
        */}
        {tocSlot ? (
          <details className="nav-toc" role="group" aria-label={messages['toc.title']} open>
            <summary className="nav-toc__summary">
              <span>{messages['toc.title']}</span>
              <ChevronIcon />
            </summary>
            {tocSlot}
          </details>
        ) : null}

        {/* B. 主导航 + 更多：同一张列表里的若干行 */}
        <nav
          aria-label={messages['nav.main']}
          className="nav-section"
          data-has-toc={tocSlot ? 'true' : undefined}
        >
          {/* 不再写「主导航」小标题：分区靠上方的虚线分隔就够了，
              没有人需要先读一个分类名才敢往下点。 */}
          <ul className="nav-list">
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
             * 上一版把它做成带标题的虚线分区，读起来像另一份清单；
             * 现在它就是这张列表里的最后一行，只是没有自己的落地页。
             */}
            {moreNav.length > 0 ? (
              <NavMoreGroup
                entries={moreNav}
                pathname={pathname}
                currentUrl={currentUrl}
                messages={messages}
                onNavigate={onNavigate}
                onGroupToggle={onGroupToggle}
              />
            ) : null}
          </ul>
        </nav>
      </div>
    </BottomSheet>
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
  const onListPage = pathname === listHref

  return (
    <li>
      <details
        className="nav-group"
        open={active || hasActiveChild || undefined}
        onToggle={onGroupToggle}
      >
        <summary className="nav-group__summary" data-active={active ? 'true' : undefined}>
          <span>{messages[entry.label]}</span>
          <ChevronIcon />
        </summary>

        <ul className="nav-group__list">
          {/*
           * 第一行「全部文章」在抽屉里**必须留着**：触屏没有悬停，
           * 点开折叠是第一次点击，进来之后要再有一次明确的点击才能去列表页——
           * 这正是防止手指误触的设计。桌面下拉里则省掉这一行（入口本身就是它）。
           *
           * 但这一行不是无条件的：`linkable: false` 的纯目录（「页面」）
           * 自己没有索引页，画一行「全部页面」只会指向不存在的地址。
           * 那种情况下折叠区里直接就是真实子项。
           */}
          {branch.entryLabel && hasLanding(entry) ? (
            <li>
              <Link
                href={listHref}
                onClick={onNavigate}
                aria-current={onListPage ? 'page' : undefined}
                data-active={onListPage ? 'true' : undefined}
                className="nav-row nav-row--child"
              >
                {messages[branch.entryLabel]}
              </Link>
            </li>
          ) : null}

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
  pathname,
  currentUrl,
  messages,
  onNavigate,
  onGroupToggle,
}: {
  entries: NavEntry[]
  pathname: string
  currentUrl: string
  messages: Record<MessageKey, string>
  onNavigate: () => void
  onGroupToggle: (event: SyntheticEvent<HTMLDetailsElement>) => void
}) {
  // 子项里有一项是当前页 → 这一行也算「在这里」，和目录型入口同一套判定
  const active = entries.some((entry) => isNavItemActive(entry, pathname, entry.branch?.listHref))
  const hasActiveChild = entries.some(
    (entry) => entry.href === currentUrl || entry.href === pathname,
  )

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
        </ul>
      </details>
    </li>
  )
}

function ChevronIcon() {
  return <MingCuteIcon name="mingcute:right-line" className="nav-group__chevron" />
}
