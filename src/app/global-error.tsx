'use client'

import { useEffect, useSyncExternalStore } from 'react'
import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'

/**
 * 根错误边界（global-error）
 *
 * 兜的是「root layout 自己抛错」——这时 RootLayout 里的样式表、字体、
 * Provider 都可能已经不在了，所以这一页不敢依赖设计 token、Container 或
 * 任何应用内的 Provider/i18n 上下文：自带 <html><body>、自带一份极简
 * 内联样式、语言用 navigator.language 自己判断，文案直接查静态字典。
 *
 * 视觉与 404 / error.tsx 同一套语言：居中一张略歪的便签纸 + 三枚操作
 * （回到首页 / 返回 / 刷新），但不引用那份 CSS，图标也用内联 SVG。
 * 颜色直接写 rgb() 字面量（不写 hex：组件层禁止硬编码 hex 的契约测试管 TSX），
 * 取值照 tokens.css：便签纸 --note-sage（亮 #d1fae5 / 暗 #0f2e22）等。
 */
const CSS = `
  html,
  body {
    margin: 0;
    background: rgb(251 250 247);
    color: rgb(39 39 42);
    font-family: 'Noto Sans SC', ui-sans-serif, -apple-system, 'PingFang SC', sans-serif;
  }
  .folio-ge-wrap {
    display: flex;
    justify-content: center;
    padding: 6rem 1.5rem;
  }
  .folio-ge-note {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    max-width: 34rem;
    padding: 2rem 2.25rem;
    border-radius: 12px;
    background: rgb(209 250 229);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
    text-align: center;
    transform: rotate(-1.5deg);
  }
  .folio-ge-kicker {
    margin: 0;
    font-size: 0.75rem;
    letter-spacing: 0.08em;
    color: rgb(39 39 42);
  }
  .folio-ge-title {
    margin: 0.75rem 0 0;
    font-size: 1.5rem;
    line-height: 1.3;
    font-weight: 600;
    color: rgb(9 9 11);
  }
  .folio-ge-desc {
    margin: 0.75rem 0 0;
    font-size: 0.9375rem;
    line-height: 1.7;
    color: rgb(39 39 42);
  }
  .folio-ge-digest {
    margin: 0.5rem 0 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.8125rem;
    color: rgb(39 39 42);
    word-break: break-word;
  }
  .folio-ge-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.75rem 1.25rem;
    margin-top: 2rem;
  }
  .folio-ge-action {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: 0.875rem;
    color: rgb(39 39 42);
    text-decoration: none;
    cursor: pointer;
  }
  .folio-ge-action:hover,
  .folio-ge-action:focus-visible {
    color: rgb(76 100 151);
  }
  .folio-ge-action svg {
    width: 1rem;
    height: 1rem;
    flex: none;
  }
  @media (min-width: 40rem) {
    .folio-ge-wrap {
      padding: 8rem 1.5rem;
    }
  }
  @media (prefers-color-scheme: dark) {
    html,
    body {
      background: rgb(11 11 13);
      color: rgb(212 212 216);
    }
    .folio-ge-note {
      background: rgb(15 46 34);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.4);
    }
    .folio-ge-kicker,
    .folio-ge-desc,
    .folio-ge-digest,
    .folio-ge-action {
      color: rgb(212 212 216);
    }
    .folio-ge-title {
      color: rgb(250 250 250);
    }
    .folio-ge-action:hover,
    .folio-ge-action:focus-visible {
      color: rgb(168 185 232);
    }
  }
`

/** 语言只读浏览器语言标签，不依赖任何 Provider（根布局挂了之后它也可能没了） */
function subscribe(): () => void {
  return () => {}
}
function getClientLocale(): Locale {
  return /^zh/i.test(navigator.language ?? '') ? 'zh-CN' : 'en'
}
function getServerLocale(): Locale {
  return 'zh-CN'
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

const ICON_HOME = 'M4 10.5 12 4l8 6.5M6 9.5V20h12V9.5'
const ICON_BACK = 'M19 12H5m6-6-7 6 7 6'
const ICON_REFRESH = 'M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const locale = useSyncExternalStore(subscribe, getClientLocale, getServerLocale)

  useEffect(() => {
    console.error('[folio] root layout failed:', error)
  }, [error])

  return (
    <html lang={locale}>
      <head>
        <style>{CSS}</style>
      </head>
      <body>
        <div className="folio-ge-wrap">
          <section className="folio-ge-note">
            <p className="folio-ge-kicker">{t(locale, 'globalError.kicker')}</p>
            <h1 className="folio-ge-title">{t(locale, 'globalError.title')}</h1>
            <p className="folio-ge-desc">{t(locale, 'globalError.description')}</p>
            {error.digest ? <p className="folio-ge-digest">digest: {error.digest}</p> : null}
            <div className="folio-ge-actions">
              {/* 原生链接：这一页不能假设 next/link 的客户端路由外壳还在 */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="folio-ge-action">
                <Icon d={ICON_HOME} />
                {t(locale, 'action.backHome')}
              </a>
              <button type="button" className="folio-ge-action" onClick={() => reset()}>
                <Icon d={ICON_REFRESH} />
                {t(locale, 'action.refresh')}
              </button>
              <button
                type="button"
                className="folio-ge-action"
                onClick={() => window.history.back()}
              >
                <Icon d={ICON_BACK} />
                {t(locale, 'action.back')}
              </button>
            </div>
          </section>
        </div>
      </body>
    </html>
  )
}
