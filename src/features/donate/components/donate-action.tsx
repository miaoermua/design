'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { MingCuteIcon } from '@/components/ui/mingcute-icon'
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

type LayerMode = 'overlay' | 'tray'
type OpenedBy = 'hover' | 'click'

function supportsHover() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  )
}

/** 阅读辅助栏的赞赏入口：桌面二维码遮罩、触屏托盘。 */
export function DonateAction({
  label,
  qrcodes,
  pagesUrl,
  className,
  buttonClassName,
  variant = 'inline',
}: DonateActionProps) {
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<LayerMode>('overlay')
  const [openedBy, setOpenedBy] = useState<OpenedBy>('click')
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(() => new Set())

  const triggerRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const titleId = useId()
  const validatedPagesUrl = safeQrcodeUrl(pagesUrl)

  const close = useCallback(() => setOpen(false), [])
  const openLayer = (nextMode: LayerMode, source: OpenedBy) => {
    setMode(nextMode)
    setOpenedBy(source)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return

    const body = document.body
    const previousOverflow = body.style.overflow
    const previousPaddingRight = body.style.paddingRight
    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    body.style.overflow = 'hidden'
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
    if (openedBy === 'click') closeRef.current?.focus({ preventScroll: true })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        return
      }

      if (event.key !== 'Tab' || openedBy === 'hover') return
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
      if (openedBy === 'click' && triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true })
      }
    }
  }, [open, openedBy, close])

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    const hoverDevice = supportsHover()
    if (validatedPagesUrl && hoverDevice) return

    event.preventDefault()
    if (open && openedBy === 'click') {
      close()
      return
    }
    openLayer(hoverDevice ? 'overlay' : 'tray', 'click')
  }

  const handlePointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType && event.pointerType !== 'mouse') return
    if (!supportsHover()) return
    openLayer('overlay', 'hover')
  }

  const handlePointerLeaveLayer = () => {
    if (mode === 'overlay' && openedBy === 'hover') close()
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
      <MingCuteIcon
        name="mingcute:gift-line"
        className={variant === 'rail' ? 'size-[1.05rem]' : 'size-[0.95rem]'}
      />
      <span>{label}</span>
    </>
  )
  const triggerClassName = cn(
    variant === 'rail'
      ? 'action-rail-button'
      : 'meta inline-flex items-center gap-2 text-[var(--text-secondary)] transition-colors duration-200 hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-offset-[var(--focus-ring-offset)] focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-[var(--focus-ring-width)]',
    buttonClassName,
  )

  return (
    <div className={cn('relative inline-flex', className)} onPointerEnter={handlePointerEnter}>
      {validatedPagesUrl ? (
        <a
          ref={(node) => {
            triggerRef.current = node
          }}
          href={validatedPagesUrl}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-haspopup="dialog"
          onClick={handleClick}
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
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-haspopup="dialog"
          onClick={handleClick}
          className={triggerClassName}
        >
          {triggerContent}
        </button>
      )}

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              className={cn('donate-layer', `donate-layer--${mode}`)}
              onPointerLeave={handlePointerLeaveLayer}
            >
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
                      <MingCuteIcon name="mingcute:close-line" />
                    </button>
                  </header>

                  {mode === 'tray' && validatedPagesUrl ? (
                    <p className="donate-layer__pages-hint">
                      {t(locale, 'donate.pagesHintBefore')}
                      <a href={validatedPagesUrl} className="donate-layer__pages-link">
                        {t(locale, 'donate.pagesHintLink')}
                      </a>
                      {t(locale, 'donate.pagesHintAfter')}
                    </p>
                  ) : null}

                  <ul className="donate-layer__qrcodes">
                    {qrcodes.map((qrcode) => {
                      const failed = failedUrls.has(qrcode.url)
                      return (
                        <li key={qrcode.url} className="donate-layer__qrcode">
                          {failed ? (
                            <span className="donate-layer__failed">
                              {t(locale, 'donate.qrFailed')}
                            </span>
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
                </section>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
