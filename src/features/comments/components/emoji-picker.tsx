'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { EMOJI_BY_VERSION, EMOJI_GROUPS } from '@/lib/content/emoji'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'

/**
 * emoji 面板：静态数据 + 系统字体，不引表情库。
 *
 * 之前用 @ferrucc-io/emoji-picker，换掉的原因：首次打开时它把约 1900 个 emoji
 * 逐个画到画布上判断系统是否支持，主线程卡住约 5 秒（Windows 实测）。
 *
 *   - 外壳（定位 / 圆角 / 边框 / 背景 / 阴影）在 `comment-composer__picker-panel`；
 *   - 插入与关闭（Esc / 点外部）归 CommentComposer，这里只回调选中的字符串；
 *   - 整个面板只占一个 Tab 位，进入后用方向键移动。
 */

const EMOJI_FONT = '16px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'

/**
 * 系统能不能把它画成**一个**彩色字形：
 *   - 拆成几个字形（ZWJ 序列没合上）→ 比普通表情宽一截；
 *   - 缺字方块、单色字形 → 颜色跟着 fillStyle 走，彩色字形不跟。
 */
function isDrawable(context: CanvasRenderingContext2D, emoji: string): boolean {
  if (context.measureText(emoji).width > context.measureText('😀').width * 1.5) return false

  const [blue, red] = ['blue', 'red'].map((color) => {
    context.clearRect(0, 0, 24, 24)
    context.fillStyle = color
    context.fillText(emoji, 0, 0)
    return context.getImageData(0, 0, 24, 24).data
  })
  return blue!.every((value, index) => value === red![index])
}

function findUnsupported(): Set<string> {
  const canvas = document.createElement('canvas')
  canvas.width = 24
  canvas.height = 24
  const context = canvas.getContext('2d', { willReadFrequently: true })
  // 测不了就全部显示：多几个方块好过少一批表情
  if (!context) return new Set()

  context.font = EMOJI_FONT
  context.textBaseline = 'top'
  return new Set(
    EMOJI_BY_VERSION.filter(({ probe }) => !isDrawable(context, probe)).flatMap(({ emojis }) =>
      emojis.split(' '),
    ),
  )
}

type Groups = { key: (typeof EMOJI_GROUPS)[number]['key']; emojis: string[] }[]
let cachedGroups: Groups | null = null

/** 面板只在点开后挂载，不参与服务端渲染；字体支持情况在会话内不变，算一次 */
function getGroups(): Groups {
  if (!cachedGroups) {
    const unsupported = findUnsupported()
    cachedGroups = EMOJI_GROUPS.map(({ key, emojis }) => ({
      key,
      emojis: emojis.split(' ').filter((emoji) => !unsupported.has(emoji)),
    }))
  }
  return cachedGroups
}

const ITEM = '.comment-emoji__item'
/** 与 reading.css 的 `.comment-emoji__grid` 列数一致，只用来估占位高度 */
const COLUMNS = 12

/** 从 `from` 往上 / 下一行里找水平位置最接近的一个；行按实际布局算，跨组照常 */
function nearestInNextRow(items: HTMLElement[], from: HTMLElement, step: 1 | -1) {
  const origin = from.getBoundingClientRect()
  let rowTop: number | null = null
  let best: HTMLElement | undefined
  let bestDistance = Infinity
  for (let i = items.indexOf(from) + step; i >= 0 && i < items.length; i += step) {
    const rect = items[i]!.getBoundingClientRect()
    if (Math.abs(rect.top - origin.top) < 1) continue
    if (rowTop === null) rowTop = rect.top
    if (Math.abs(rect.top - rowTop) >= 1) break
    const distance = Math.abs(rect.left - origin.left)
    if (distance < bestDistance) {
      best = items[i]
      bestDistance = distance
    }
  }
  return best
}

export function CommentEmojiPicker({ onEmojiSelect }: { onEmojiSelect: (emoji: string) => void }) {
  const locale = useLocale()
  const [groups] = useState(getGroups)

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const item = (event.target as Element).closest(ITEM)
    if (item?.textContent) onEmojiSelect(item.textContent)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = (event.target as Element).closest<HTMLElement>(ITEM)
    if (!current) return
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(ITEM)]
    const index = items.indexOf(current)

    let next: HTMLElement | undefined
    if (event.key === 'ArrowRight') next = items[index + 1]
    else if (event.key === 'ArrowLeft') next = items[index - 1]
    else if (event.key === 'ArrowDown') next = nearestInNextRow(items, current, 1)
    else if (event.key === 'ArrowUp') next = nearestInNextRow(items, current, -1)
    else return

    event.preventDefault()
    if (!next) return
    // 直接改 DOM：为移动一格焦点重渲染上千个按钮不值得
    current.tabIndex = -1
    next.tabIndex = 0
    next.focus()
  }

  return (
    <div className="comment-emoji" onClick={handleClick} onKeyDown={handleKeyDown}>
      {groups.map(({ key, emojis }, index) => (
        <EmojiGroup
          key={key}
          label={t(locale, `comments.emojiGroup.${key}`)}
          emojis={emojis}
          first={index === 0}
        />
      ))}
    </div>
  )
}
/**
 * 一组 emoji。第一组随面板渲染，其余滚到附近才挂按钮：一次排版一千多个彩色
 * 字形要三百多毫秒，面板会明显慢一拍。没挂之前按行数占住高度，滚动条不跳。
 */
function EmojiGroup({ label, emojis, first }: { label: string; emojis: string[]; first: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const [near, setNear] = useState(first || typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const node = ref.current
    if (near || !node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      // 以面板为根，边距才对它的滚动区生效；再大就会在打开时把第二组也带进来
      { root: node.closest('[role="dialog"]'), rootMargin: '160px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [near])

  return (
    <section ref={ref} aria-label={label}>
      <div aria-hidden="true" className="comment-emoji-header">
        {label}
      </div>
      <div
        className="comment-emoji__grid"
        style={{ '--emoji-rows': Math.ceil(emojis.length / COLUMNS) } as React.CSSProperties}
      >
        {near
          ? emojis.map((emoji, index) => (
              <button
                key={emoji}
                type="button"
                tabIndex={first && index === 0 ? 0 : -1}
                className="comment-emoji__item"
              >
                {emoji}
              </button>
            ))
          : null}
      </div>
    </section>
  )
}
