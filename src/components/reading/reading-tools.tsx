'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { TocItem } from '@/lib/content/markdown'
import { BackToTop } from '@/components/ui/back-to-top'
import { iconClass } from '@/components/ui/icons'
import { ReadingProgressRing } from '@/components/ui/reading-progress'
import { Toc } from '@/components/ui/toc'
import { TocSync } from '@/lib/reading/use-toc'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'
import { ActionRail, type ActionRailProps } from '@/components/reading/action-rail'
import { DonateAction } from '@/features/donate/components/donate-action'
import type { DonateQrcode } from '@/features/donate'

/**
 * 是否已滚动到页面底部（96px 容差吸收 smooth scroll 与页脚取整）。
 *
 * 悬浮图标组横竖切换的触发条件（Shiro 式触底变横）：评论区是主体时仍保持竖排，
 * 滚到页脚才原地转横排。rAF 合帧与进度订阅同一节奏；render 期不读 window，
 * SSR 与 hydration 首帧都是 false，不会分叉。
 */
function useAtPageBottom(): boolean {
  const [atBottom, setAtBottom] = useState(false)
  const frame = useRef(0)

  useEffect(() => {
    const update = () => {
      frame.current = 0
      const remaining =
        document.documentElement.scrollHeight - window.innerHeight - window.scrollY
      setAtBottom(remaining <= 96)
    }
    const schedule = () => {
      if (frame.current) return
      frame.current = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame.current) window.cancelAnimationFrame(frame.current)
    }
  }, [])

  return atBottom
}

/**
 * 悬浮横排的 footer 安全线：返回它在视口里应距底部的距离（px）。
 *
 * 触底横排原本 `bottom-6` 会压进站点页脚（footer 顶边进入视口后横排落在
 * 618–800 的页脚区，越过安全线）。这里订阅 `.site-footer` 的视口顶边，
 * 让横排始终停在页脚顶边之上 0.75rem；页脚未进入视口时退化为 1.5rem。
 * render 期不读 window，SSR 与 hydration 首帧一致。
 */
function useFooterSafeBottom(): number {
  const [bottom, setBottom] = useState(24)
  const frame = useRef(0)

  useEffect(() => {
    const update = () => {
      frame.current = 0
      // 站点页脚没有 `.site-footer` 基础类（只有修饰类 site-footer--has-nav），
      // 用内部稳定节点反查 footer
      const footer = document.querySelector('.site-footer__inner')?.closest('footer')
      if (!footer) return
      const footerTop = footer.getBoundingClientRect().top
      const safe = Math.max(24, window.innerHeight - footerTop + 12)
      setBottom(safe)
    }
    const schedule = () => {
      if (frame.current) return
      frame.current = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame.current) window.cancelAnimationFrame(frame.current)
    }
  }, [])

  return bottom
}

interface ReadingToolsProps {
  items: TocItem[]
  /** 正文元素 id，进度环以此为口径 */
  targetId: string
  backToTopLabel?: string
  locale?: Locale
}

interface ReadingAsideProps extends ReadingToolsProps {
  /**
   * 操作入口的原始数据（Like / Share / Subscribe）。
   *
   * 传数据而不是渲染好的 ReactNode：同一组入口要在三处出现（移动端文末横排、
   * 桌面悬浮竖排、触底横排），props 只能拿到一次却要渲染多份实例——
   * 点赞状态已收敛到模块级共享 store（见 action-rail.tsx），多实例同相。
   */
  actionRail: Omit<ActionRailProps, 'className' | 'orientation'>
  /** 赞赏入口单独属于阅读辅助栏，不混入文章操作栏 */
  donate?: { label: string; qrcodes: DonateQrcode[]; pagesUrl?: string | null } | null
  /**
   * 悬浮图标组对齐的文章版心宽度变量。悬浮层 portal 到 body 后脱离了 grid，
   * 用一个同宽居中的容器把图标贴回「文章右缘」——文章页 `--shell-post`、
   * 日记页 `--shell-note-nav`（含左侧导航轨），默认值兼容文章页。
   */
  shellWidth?: string
}

/**
 * 阅读辅助区（Blog 与 Note 共用）
 *
 * ## 两套定位，互不干扰（修复「全部不跟随」的关键）
 *
 * 1. **侧栏 sticky**（目录 + 回到顶部）：`xl:sticky xl:top-28`，目录原本就是
 *    这样跟随视口的。侧栏列（grid row）高度 = 正文高度，sticky 在正文范围内
 *    贴顶跟随、正文读完自然退场——这是原本的行为，不要给它加 min-height：
 *    一旦 sticky 容器高度超过 aside 父容器（无目录短文），sticky 会彻底失效，
 *    表现为「目录/回顶停在原位不跟随」。
 *
 * 2. **悬浮图标组**（操作 + 赞赏）：`createPortal` 到 body + `fixed` 视口右缘。
 *    页面内容包在 `.page-enter`（进场动画 `animation-fill-mode: both`，结束后
 *    transform 仍驻留）里，写在内容流里的 fixed 后代会被劫持成「相对内容定位」
 *    ——浮层停在文末而不跟随视口。portal 到 body 后与 `donate-layer` 同一包含块
 *    （视口），阅读中竖排贴右缘安全线、触底横排贴右下角，始终跟随视口。
 *
 * 回到顶部替换了原竖向进度条的位置（目录下方），自带进度环，进度信息不丢；
 * 即便文章没有目录，回顶仍留在侧栏 sticky 容器里跟随视口。
 *
 * 两组条件缺一不可：悬浮组横排只在**触底**时发生（进度 100% 会在正文信息还
 * 占着视口时就提前横排）。切换只发生在桌面（xl）：移动端操作本来就在文末横排。
 * 点赞状态存放在模块级共享 store，多份实例同相。
 */
export function ReadingAside({
  items,
  targetId,
  backToTopLabel,
  locale = DEFAULT_LOCALE,
  actionRail,
  donate,
  shellWidth = 'var(--shell-post)',
}: ReadingAsideProps) {
  const hasToc = items.length >= 2
  const railHorizontal = useAtPageBottom()
  const footerSafeBottom = useFooterSafeBottom()

  /*
   * 悬浮层 portal 宿主从 effect 里拿（0ms 宏任务，不与本次提交同步 setState）。
   * 浮层是常驻透明层，晚一帧挂载没有观感影响；SSR 首帧 portalHost=null，
   * 服务端不渲染悬浮层，hydration 首帧一致。
   */
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => setPortalHost(document.body), 0)
    return () => window.clearTimeout(timer)
  }, [])

  const floating =
    portalHost &&
    createPortal(
      <div className="pointer-events-none fixed inset-0 z-[var(--z-sticky)] hidden xl:block">
        {/*
         * 与文章 grid **同宽同居中**的容器（shell），右缘落在 grid 右缘；
         * 图标定位到 `100% − rail-toc` = 目录列左缘 =「阅读辅助安全线」（红线）。
         * 之前用 shell−rail-toc 单独居中导致右缘偏移、图标比红线靠右 104px。
         * shell 宽度文章页 `--shell-post`、日记页 `--shell-note-nav`。
         */}
        <div className="relative mx-auto h-full w-full" style={{ maxWidth: shellWidth }}>
          {/* 竖排：阅读中左缘贴安全线（红线），向右展开在 gap 区，不侵入正文。 */}
          <div
            className={cn(
              'absolute top-[60vh] flex w-9 flex-col items-center gap-1 transition-all duration-[var(--duration-base)] motion-safe:ease-[var(--ease-out-soft)]',
              railHorizontal
                ? 'pointer-events-none translate-y-3 opacity-0'
                : 'pointer-events-auto translate-y-0 opacity-100',
            )}
            style={{ left: 'calc(100% - var(--rail-toc))' }}
          >
            <ActionRail {...actionRail} orientation="vertical" />
            {donate ? (
              <DonateAction
                label={donate.label}
                qrcodes={donate.qrcodes}
                pagesUrl={donate.pagesUrl}
                variant="rail"
              />
            ) : null}
          </div>
          {/* 横排：触底后左缘贴安全线向右展开（目录区内），水平形态。 */}
          <div
            className={cn(
              'absolute flex items-center gap-1 transition-all duration-[var(--duration-base)] motion-safe:ease-[var(--ease-out-soft)]',
              railHorizontal
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-3 opacity-0',
            )}
            style={{ left: 'calc(100% - var(--rail-toc))', bottom: footerSafeBottom }}
          >
            <ActionRail {...actionRail} orientation="horizontal" className="gap-1" />
            {donate ? (
              <DonateAction
                label={donate.label}
                qrcodes={donate.qrcodes}
                pagesUrl={donate.pagesUrl}
                variant="rail"
              />
            ) : null}
          </div>
        </div>
      </div>,
      portalHost,
    )

  return (
    <>
      <aside className="reading-aside min-w-0 xl:h-full xl:col-start-2 xl:row-start-1">
        {/* 侧栏 sticky 容器：只放目录与回顶，高度由内容决定（无 min-height）——
            这样 sticky 始终能贴顶跟随，正文读完随 aside 自然退场。 */}
        <div className="mt-8 pt-4 xl:sticky xl:top-28 xl:mt-0 xl:pt-0">
          <div className="hidden xl:block">
            {hasToc ? (
              <>
                <p className="text-meta font-medium tracking-[0.06em] text-[var(--text-secondary)] uppercase">
                  {t(locale, 'toc.title')}
                </p>
                <div className="mt-3">
                  <Toc items={items} variant="rail" label={t(locale, 'toc.label')} />
                </div>
              </>
            ) : null}

            {/* 回到顶部顶替原竖向进度条的位置：自带进度环，进度信息不丢。
                无目录时它也留在 sticky 容器里，照样跟随视口。 */}
            <div className="mt-4">
              <BackToTop label={backToTopLabel} targetId={targetId} />
            </div>
          </div>

          {/* 移动端（<xl）：目录折叠在正文里，这里只剩文末的操作、赞赏入口与回顶。
              操作按钮 + 赞赏做成一行 4 个入口、间距均匀：ActionRail 用
              `display:contents` 摊平自身盒子，让内部按钮与赞赏成为同一 flex 的
              平级子项，`justify-between` 才能均分全部 4 项（否则 ActionRail 内部
              justify-between 撑满、赞赏只剩外层 gap，间距 37/37/8 不均）。 */}
          <div className="xl:hidden">
            <div className="flex items-center">
              <ActionRail
                {...actionRail}
                className="!contents"
                buttonClassName="w-1/4 justify-center"
              />
              {donate ? (
                <DonateAction
                  label={donate.label}
                  qrcodes={donate.qrcodes}
                  pagesUrl={donate.pagesUrl}
                  variant="rail"
                  className="!contents"
                  buttonClassName="w-1/4 justify-center"
                />
              ) : null}
            </div>
            <div className="mt-3 flex">
              <BackToTop label={backToTopLabel} targetId={targetId} />
            </div>
          </div>
        </div>
      </aside>
      {floating}
    </>
  )
}

export function ReadingInline({ items, targetId, locale = DEFAULT_LOCALE }: ReadingToolsProps) {
  const hasToc = items.length >= 2

  return (
    <div className="reading-inline mt-10 xl:hidden">
      <TocSync items={items} />
      {hasToc ? (
        <details className="rounded-rule-top border-t border-dashed border-[var(--edge)] pt-4">
          <summary className="toc-summary meta flex cursor-pointer items-center justify-between gap-3 select-none">
            <span>{t(locale, 'toc.title')}</span>
            <span className="flex items-center gap-2">
              <ReadingProgressRing targetId={targetId} />
              <i
                aria-hidden="true"
                className={iconClass('chevron', 'toc-chevron size-3 text-[var(--text-tertiary)]')}
              />
            </span>
          </summary>
          <div className="mt-1">
            <Toc items={items} variant="inline" label={t(locale, 'toc.label')} />
          </div>
        </details>
      ) : (
        <div className="rounded-rule-top flex justify-end border-t border-dashed border-[var(--edge)] pt-4">
          <ReadingProgressRing targetId={targetId} />
        </div>
      )}
    </div>
  )
}

/** 目录折叠时仍需要一条「返回列表」的轻量出口；单独导出以便页面复用 */
export function ReadingBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="link-quiet text-small text-[var(--text-secondary)]">
      {label}
    </Link>
  )
}
