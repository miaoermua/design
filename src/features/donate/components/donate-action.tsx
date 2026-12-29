'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { SheetHandle } from '@/components/ui/sheet-handle'
import { VaulSheet } from '@/components/ui/vaul-sheet'
import { useLocale } from '@/lib/i18n/client'
import { t, tf } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'

import { safeQrcodeUrl, type DonateQrcode } from '../config'

interface DonateActionProps {
  label: string
  qrcodes: DonateQrcode[]
  pagesUrl?: string | null
  className?: string
  /** 透传给触发按钮的类名（移动端等宽排布时加 w-1/4 justify-center） */
  buttonClassName?: string
  /** inline = 日记条目里的行内入口；rail = 阅读辅助栏入口 */
  variant?: 'inline' | 'rail'
}

type LayerMode = 'popover' | 'overlay' | 'tray'

function supportsHover() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  )
}

/**
 * 浮卡与触发器、屏幕边距之间的间距（px）。
 *
 * 浮卡宽度不再写死：二维码在桌面改成一行排布后，宽度随二维码数量变，
 * 定位改成挂载后按实际尺寸量（见 layout effect）。
 */
const POPOVER_GAP = 12
const POPOVER_MARGIN = 12
/** 指针离开触发器/浮卡后的宽限：跨过两者之间的空隙时不闪关 */
const HOVER_CLOSE_DELAY = 140

/** 服务端没有 layout 阶段：用 useEffect 占位，客户端才在绘制前同步定位 */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * 阅读辅助栏的赞赏入口。
 *
 * 三种呈现，按输入方式分流：
 *   - **悬停（桌面指针）**：触发器旁的轻量浮卡——无遮罩、不锁滚动，
 *     移开即关（140ms 宽限允许指针跨过空隙进入浮卡）。滚页 / 改窗 / Esc /
 *     点击外部同样关闭：浮卡锚定触发器，锚走了就该消失。
 *   - **点击（键盘 Enter / 无 URL 触屏）**：全屏模态。桌面是居中遮罩，
 *     触屏是底部托盘；带焦点圈定与归还，是键盘与触屏的可达路径。
 *   - **配置 pagesUrl**：入口本身就是链接，任何设备点击都直接跳转——
 *     桌面悬停仍出浮卡预览二维码，移动端不再经托盘绕行。
 */
export function DonateAction({
  label,
  qrcodes,
  pagesUrl,
  className,
  buttonClassName,
  variant = 'inline',
}: DonateActionProps) {
  const locale = useLocale()
  const [layer, setLayer] = useState<LayerMode | null>(null)
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(() => new Set())
  const [popoverPosition, setPopoverPosition] = useState<{ left: number; top: number } | null>(null)

  const triggerRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef(0)
  const panelId = useId()
  const titleId = useId()

  const validatedPagesUrl = safeQrcodeUrl(pagesUrl)

  const close = useCallback(() => {
    window.clearTimeout(closeTimerRef.current)
    setLayer(null)
  }, [])

  const schedulePopoverClose = useCallback(() => {
    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => setLayer(null), HOVER_CLOSE_DELAY)
  }, [])

  const openPopover = useCallback(() => {
    // 位置等浮卡挂载后按实际尺寸算（useLayoutEffect），先以未定位态挂上
    setPopoverPosition(null)
    setLayer('popover')
  }, [])

  /*
   * 浮卡定位：按实际宽高算，**不能盖住触发按钮**（鼠标要一直落在按钮上）。
   *
   * 优先级：左侧 → 右侧 → 上 / 下方。左右都放不下时改到正上或正下（水平对齐
   * 触发器并钳在屏内），垂直方向与触发器留出 POPOVER_GAP，与触发器矩形零重叠；
   * 在左侧 / 右侧时垂直居中对齐触发器并钳在视口内。二维码一行排布后浮卡
   * 宽度不定，所以用 offsetWidth/offsetHeight 量，而不是写死 336。
   */
  useIsomorphicLayoutEffect(() => {
    if (layer !== 'popover') return
    const popover = popoverRef.current
    const trigger = triggerRef.current
    if (!popover || !trigger) return

    const rect = trigger.getBoundingClientRect()
    const width = popover.offsetWidth
    const height = popover.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight

    const clampTop = (centerY: number) =>
      Math.min(Math.max(centerY, POPOVER_MARGIN + height / 2), vh - POPOVER_MARGIN - height / 2)

    let left: number | null = null
    if (rect.left - POPOVER_GAP - width >= POPOVER_MARGIN) {
      left = rect.left - POPOVER_GAP - width
    } else if (rect.right + POPOVER_GAP + width <= vw - POPOVER_MARGIN) {
      left = rect.right + POPOVER_GAP
    }

    if (left !== null) {
      // 浮卡 CSS 是 translateY(-50%)：top 给的是浮卡垂直中线
      setPopoverPosition({ left, top: clampTop(rect.top + rect.height / 2) })
      return
    }

    // 左右都放不下：放触发器上方或下方，水平贴齐并钳在屏内
    const horizontal = Math.min(Math.max(rect.left, POPOVER_MARGIN), vw - POPOVER_MARGIN - width)
    const aboveTop = rect.top - POPOVER_GAP - height
    if (aboveTop >= POPOVER_MARGIN) {
      setPopoverPosition({ left: Math.max(POPOVER_MARGIN, horizontal), top: aboveTop + height / 2 })
    } else {
      const belowTop = Math.min(rect.bottom + POPOVER_GAP, vh - POPOVER_MARGIN - height)
      setPopoverPosition({ left: Math.max(POPOVER_MARGIN, horizontal), top: belowTop + height / 2 })
    }
  }, [layer])

  /* 悬停：进入触发器区域即出浮卡；进入浮卡或回到触发器都取消关闭计时。 */
  const handlePointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType && event.pointerType !== 'mouse') return
    if (!supportsHover()) return
    window.clearTimeout(closeTimerRef.current)
    if (layer !== null) return
    openPopover()
  }

  /* 移走：只是「计划关闭」——指针在宽限期内进入另一者就会取消。 */
  const handlePointerLeave = () => {
    if (layer !== 'popover') return
    schedulePopoverClose()
  }

  /* 模态（遮罩 / 托盘）的滚动锁与焦点管理；浮卡不锁任何东西。 */
  useEffect(() => {
    if (layer === null || layer === 'popover') return

    const body = document.body
    const previousOverflow = body.style.overflow
    const previousPaddingRight = body.style.paddingRight
    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    body.style.overflow = 'hidden'
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
    closeRef.current?.focus({ preventScroll: true })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        return
      }

      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      )
      if (focusable.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel)
      ) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPaddingRight
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true })
      }
    }
  }, [layer, close])

  /* 浮卡：Esc / 滚页 / 改窗 / 点击外部都会关闭——锚定式浮层不追着锚点跑。 */
  useEffect(() => {
    if (layer !== 'popover') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
      }
    }
    const dismiss = () => close()
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (popoverRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      close()
    }

    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', dismiss, { passive: true })
    window.addEventListener('resize', dismiss)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', dismiss)
      window.removeEventListener('resize', dismiss)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [layer, close])

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    // 配置了 Pages：点击就是纯链接（桌面悬停已有浮卡预览，移动端直达），
    // 不再 preventDefault，也不再经托盘绕行。
    if (validatedPagesUrl) return

    const hoverDevice = supportsHover()
    // 浮卡已经开着（悬停路径），点击不再叠加模态
    if (layer === 'popover') {
      event.preventDefault()
      return
    }
    event.preventDefault()
    if (layer === 'overlay' || layer === 'tray') {
      close()
      return
    }
    setLayer(hoverDevice ? 'overlay' : 'tray')
  }

  const markFailed = (url: string) => {
    setFailedUrls((previous) => {
      if (previous.has(url)) return previous
      const next = new Set(previous)
      next.add(url)
      return next
    })
  }

  const triggerContent = (
    <>
      <i className={cn('i-mingcute-gift-line', variant === 'rail' ? 'size-6' : 'size-[0.95rem]')} />
      <span>{label}</span>
    </>
  )
  const triggerClassName = cn(
    variant === 'rail'
      ? 'action-rail-button'
      : 'meta inline-flex items-center gap-2 text-[var(--text-secondary)] transition-colors duration-200 hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-offset-[var(--focus-ring-offset)] focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-[var(--focus-ring-width)]',
    buttonClassName,
  )

  const qrcodeList = (
    <ul className="donate-layer__qrcodes">
      {qrcodes.map((qrcode) => {
        const failed = failedUrls.has(qrcode.url)
        return (
          <li key={qrcode.url} className="donate-layer__qrcode">
            {failed ? (
              <span className="donate-layer__failed">{t(locale, 'donate.qrFailed')}</span>
            ) : (
              <img
                src={qrcode.url}
                alt={tf(locale, 'donate.qrAlt', { name: qrcode.name })}
                width={160}
                height={160}
                loading="lazy"
                decoding="async"
                onError={() => markFailed(qrcode.url)}
                className="donate-layer__image"
              />
            )}
            <span className="donate-layer__name">{qrcode.name}</span>
          </li>
        )
      })}
    </ul>
  )

  return (
    <div
      className={cn('relative inline-flex', className)}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      {validatedPagesUrl ? (
        <a
          ref={(node) => {
            triggerRef.current = node
          }}
          href={validatedPagesUrl}
          aria-expanded={layer !== null}
          aria-controls={layer === 'overlay' || layer === 'tray' ? panelId : undefined}
          aria-haspopup="dialog"
          onClick={handleClick}
          data-action={variant === 'rail' ? 'donate' : undefined}
          className={triggerClassName}
        >
          {triggerContent}
        </a>
      ) : (
        <button
          ref={(node) => {
            triggerRef.current = node
          }}
          type="button"
          aria-expanded={layer !== null}
          aria-controls={layer === 'overlay' || layer === 'tray' ? panelId : undefined}
          aria-haspopup="dialog"
          onClick={handleClick}
          data-action={variant === 'rail' ? 'donate' : undefined}
          className={triggerClassName}
        >
          {triggerContent}
        </button>
      )}

      {/* 悬停浮卡：桌面指针的轻量预览，portal 到 body 脱离侧栏的层叠与裁剪 */}
      {layer === 'popover' && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label={label}
              className="donate-popover"
              style={{
                left: popoverPosition?.left ?? 0,
                top: popoverPosition?.top ?? 0,
                // 首帧还没量尺寸：先占位隐藏，layout effect 定位后再显形
                visibility: popoverPosition ? undefined : 'hidden',
              }}
              onPointerEnter={() => window.clearTimeout(closeTimerRef.current)}
              onPointerLeave={handlePointerLeave}
            >
              <section className="donate-layer__panel donate-popover__panel">
                <header className="donate-layer__head">
                  <div>
                    <h2 id={titleId} className="donate-layer__title">
                      {label}
                    </h2>
                    <p className="donate-layer__hint">{t(locale, 'donate.scanHint')}</p>
                  </div>
                </header>
                {qrcodeList}
              </section>
            </div>,
            document.body,
          )
        : null}

      {/* 模态：键盘 Enter（桌面）与无 URL 触屏（托盘）的可达路径。
          两种形态共用通用底部托盘（BottomSheet）：居中模态（overlay）是
          「遮罩 + 面板」的 donate-layer，贴底托盘（tray）是 bottom-sheet。 */}
      {(layer === 'overlay' || layer === 'tray') && typeof document !== 'undefined'
        ? createPortal(
            layer === 'tray' ? (
              <VaulSheet
                variant="donate"
                open={layer === 'tray'}
                onOpenChange={(next) => {
                  if (!next) close()
                }}
                modal
                panelRef={panelRef}
                // 托盘自身即关闭面：按在面板空白处收起（与迁移前同一行为）
                onBackdropDown={(event) => {
                  if (event.target === event.currentTarget) close()
                }}
              >
                <section
                  className="donate-layer__panel donate-layer__panel--sheet"
                  data-sheet-scroll=""
                >
                  {/* 手势归 VaulSheet 的手势层：把手 + 标题栏可拖（`SheetHandle`
                      带 `data-sheet-drag-zone`）；二维码列表区不发起拖动关闭。 */}
                  <SheetHandle
                    panelRef={panelRef}
                    onDismiss={close}
                    label={t(locale, 'action.close')}
                    gesture="external"
                  >
                    <header className="donate-layer__head">
                      <div>
                        <h2 id={titleId} className="donate-layer__title">
                          {label}
                        </h2>
                        <p className="donate-layer__hint">{t(locale, 'donate.scanHint')}</p>
                      </div>
                      <button
                        ref={closeRef}
                        type="button"
                        className="donate-layer__close"
                        aria-label={t(locale, 'donate.close')}
                        onClick={close}
                      >
                        <i className={cn('i-mingcute-close-line')} />
                      </button>
                    </header>
                  </SheetHandle>
                  {qrcodeList}
                </section>
              </VaulSheet>
            ) : (
              <div className="donate-layer donate-layer--overlay">
                <div
                  className="donate-layer__backdrop"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) close()
                  }}
                >
                  <section
                    ref={panelRef}
                    id={panelId}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={titleId}
                    tabIndex={-1}
                    className="donate-layer__panel"
                  >
                    <header className="donate-layer__head">
                      <div>
                        <h2 id={titleId} className="donate-layer__title">
                          {label}
                        </h2>
                        <p className="donate-layer__hint">{t(locale, 'donate.scanHint')}</p>
                      </div>
                      <button
                        ref={closeRef}
                        type="button"
                        className="donate-layer__close"
                        aria-label={t(locale, 'donate.close')}
                        onClick={close}
                      >
                        <i className={cn('i-mingcute-close-line')} />
                      </button>
                    </header>
                    {qrcodeList}
                  </section>
                </div>
              </div>
            ),
            document.body,
          )
        : null}
    </div>
  )
}
