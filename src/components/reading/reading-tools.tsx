'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { TocItem } from '@/lib/content/markdown'
import { BackToTop } from '@/components/ui/back-to-top'
import { ReadingProgressRing } from '@/components/ui/reading-progress'
import { Toc } from '@/components/ui/toc'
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
         * shell 宽度文章页 `--shell-post`、日记页 `--shell-note-nav`。
         */}
        <div className="relative mx-auto h-full w-full" style={{ maxWidth: shellWidth }}>
          {/*
           * Shiro 同款单簇操作栏：始终贴在视口右下安全线上（距底 2rem）。
           * 触底（useAtPageBottom，剩余 ≤96px）时整簇以左上角为原点 −90° 旋转成横排，
           * 每个按钮再 +90° 回正——位置不动、不跟页脚走，也不会从 footer 方向往正文爬。
           */}
          <div
            className={cn(
              'pointer-events-auto absolute origin-top-left motion-safe:transition-[rotate] motion-safe:duration-[var(--duration-base)] motion-safe:ease-[var(--ease-out-soft)]',
              railHorizontal && '-rotate-90 [&_.action-rail-button]:rotate-90',
            )}
            style={{
              left: 'calc(100% - var(--rail-toc))',
              bottom: 'calc(var(--space-7) + env(safe-area-inset-bottom))',
            }}
          >
            <div className="action-rail-cluster flex flex-col items-center gap-3">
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
          {/* 桌面端保留一份高度预算（60dvh）：操作簇已改为贴底吸附（Shiro 同款），
              预算仍用于兜住极端矮视口，别让长目录一路压到底部操作簇。
              目录 `flex-1 min-h-0` 吃掉剩余空间、内部滚动；回顶 `shrink-0`
              永远完整。`overflow-hidden` 兜底。 */}
          <div className="hidden flex-col xl:flex xl:max-h-[calc(60dvh-8rem)] xl:overflow-hidden">
            {/* 阅读进度环：目录标题行的辅助信息，只读、不可点击（Shiro 同款——
                进度展示与回顶入口是两个元素，不该绑在一个按钮里）。
                目录标题与进度同行，右侧对齐。 */}
            <div className="flex shrink-0 items-center justify-between gap-2">
              <p className="text-meta font-medium tracking-[0.06em] text-[var(--text-secondary)] uppercase">
                {t(locale, 'toc.title')}
              </p>
              <ReadingProgressRing targetId={targetId} />
            </div>
            {hasToc ? (
              <Toc items={items} label={t(locale, 'toc.label')} className="mt-3 min-h-0 flex-1" />
            ) : null}

            {/* 回到顶部：纯回顶入口，与进度环解耦；按阅读进度显隐——
                页面在顶部时隐藏，滚开后才淡入（Shiro 同款规则）。
                无目录时它也留在 sticky 容器里，照样跟随视口。 */}
            <div className="mt-4 shrink-0">
              <BackToTop label={backToTopLabel} targetId={targetId} />
            </div>
          </div>

          {/* 移动端（<xl）：目录与回到顶部已迁入底部导航托盘「阅读」页签，这里只留文末操作与赞赏。 */}
          <div className="xl:hidden">
            {/* Shiro 手机端同款：纯图标居中横排（gap-6 + 按钮 4px 内边距 = 图标间距 32px）。 */}
            <div className="flex items-center justify-center gap-6">
              <ActionRail {...actionRail} className="!contents" />
              {donate ? (
                <DonateAction
                  label={donate.label}
                  qrcodes={donate.qrcodes}
                  pagesUrl={donate.pagesUrl}
                  variant="rail"
                  className="!contents"
                />
              ) : null}
            </div>
          </div>
        </div>
      </aside>
      {floating}
    </>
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
