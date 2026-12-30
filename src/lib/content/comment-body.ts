/**
 * 评论正文：受限 Markdown → 可序列化节点
 *
 * 评论是访客输入，所以不复用文章的 `renderMarkdown()`，也不产出 HTML 字符串：
 * 这里只把 marked 的 token 收敛成一小组节点，由 React 逐个渲染，文本始终是文本节点。
 *
 *   - 支持：段落、强调、删除线、行内代码、代码块、引用、列表、链接、反斜杠转义；
 *   - 图片降级成链接（不替访客加载第三方图），标题降级成加粗段落；
 *   - 原始 HTML、表格等其余语法按原文显示，不吞访客写的字；
 *   - 链接只放行 http / https / mailto，其余只留文字。
 */

import { getDefaults, Lexer, type Token, type Tokens } from 'marked'
import type { CommentBlock, CommentInline } from '@/lib/api/domain/comment'
import { KAOMOJI } from './kaomoji'

/** 含 Markdown 记号的颜文字；长的在前，避免短条目截断长条目 */
const FRAGILE_KAOMOJI = [...new Set(KAOMOJI)]
  .filter((item) => /[\\*_`~<>[\]|]/.test(item))
  .sort((a, b) => b.length - a.length)

const KAOMOJI_PATTERN = new RegExp(
  FRAGILE_KAOMOJI.map((item) => item.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')).join('|'),
  'g',
)

/** 占位用私有区字符：一条颜文字对应一个码位，解析完再换回来 */
const PLACEHOLDER_BASE = 0xe000
const PLACEHOLDER_PATTERN = /[\ue000-\uf8ff]/g

/** 裸链接在全角标点处截断：GFM 会把「https://a.com，你好」整段当成地址 */
const FULLWIDTH_PUNCTUATION = /[\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/

export function parseCommentBody(text: string): CommentBlock[] {
  if (!text.trim()) return []

  // 原文自带私有区字符时不做占位，免得还原时张冠李戴
  const shield = text.search(PLACEHOLDER_PATTERN) === -1
  const source = (
    shield
      ? text.replace(KAOMOJI_PATTERN, (match) =>
          String.fromCharCode(PLACEHOLDER_BASE + FRAGILE_KAOMOJI.indexOf(match)),
        )
      : text
  )
    // 行首的 `>_<` 是表情，不是引用
    .replace(/^(\s*)>(?=\S{1,3}<)/gm, '$1\\>')

  const restore = (value: string) =>
    shield
      ? value.replace(
          PLACEHOLDER_PATTERN,
          (char) => FRAGILE_KAOMOJI[char.charCodeAt(0) - PLACEHOLDER_BASE] ?? char,
        )
      : value

  return toBlocks(new Lexer({ ...getDefaults(), gfm: true, breaks: false }).lex(source), restore)
}

type Restore = (value: string) => string

function toBlocks(tokens: Token[], restore: Restore): CommentBlock[] {
  const blocks: CommentBlock[] = []

  for (const token of tokens) {
    switch (token.type) {
      case 'space':
        break
      case 'paragraph':
      case 'text':
        blocks.push({
          type: 'paragraph',
          children: toInlines((token as Tokens.Paragraph).tokens ?? [], restore),
        })
        break
      case 'heading':
        blocks.push({
          type: 'paragraph',
          children: [
            { type: 'strong', children: toInlines((token as Tokens.Heading).tokens, restore) },
          ],
        })
        break
      case 'code': {
        const code = token as Tokens.Code
        // 四空格缩进在评论里是排版习惯，不是代码块
        blocks.push(
          code.codeBlockStyle === 'indented'
            ? { type: 'paragraph', children: [{ type: 'text', value: restore(code.text) }] }
            : { type: 'code', value: restore(code.text) },
        )
        break
      }
      case 'blockquote':
        blocks.push({
          type: 'quote',
          children: toBlocks((token as Tokens.Blockquote).tokens, restore),
        })
        break
      case 'list': {
        const list = token as Tokens.List
        blocks.push({
          type: 'list',
          ordered: list.ordered,
          start: typeof list.start === 'number' ? list.start : 1,
          items: list.items.map((item) => toBlocks(item.tokens, restore)),
        })
        break
      }
      case 'checkbox':
        blocks.push({ type: 'paragraph', children: [checkbox(token as Tokens.Checkbox)] })
        break
      default: {
        const value = restore(token.raw).trim()
        if (value) blocks.push({ type: 'paragraph', children: [{ type: 'text', value }] })
      }
    }
  }

  return blocks
}

function checkbox(token: Tokens.Checkbox): CommentInline {
  return { type: 'text', value: token.checked ? '☑ ' : '☐ ' }
}

function toInlines(tokens: Token[], restore: Restore): CommentInline[] {
  const nodes: CommentInline[] = []
  const pushText = (value: string) => {
    if (!value) return
    const last = nodes.at(-1)
    if (last?.type === 'text') last.value += value
    else nodes.push({ type: 'text', value })
  }

  for (const token of tokens) {
    switch (token.type) {
      case 'strong':
      case 'em':
        nodes.push({
          type: token.type,
          children: toInlines((token as Tokens.Strong).tokens, restore),
        })
        break
      case 'del': {
        const children = toInlines((token as Tokens.Del).tokens, restore)
        if (token.raw.startsWith('~~')) {
          nodes.push({ type: 'del', children })
          break
        }
        // 单个波浪号是语气（「喵~ 好耶~」），不是删除线
        pushText('~')
        for (const child of children) {
          if (child.type === 'text') pushText(child.value)
          else nodes.push(child)
        }
        pushText('~')
        break
      }
      case 'codespan':
        nodes.push({ type: 'code', value: restore((token as Tokens.Codespan).text) })
        break
      case 'br':
        nodes.push({ type: 'break' })
        break
      case 'checkbox':
        nodes.push(checkbox(token as Tokens.Checkbox))
        break
      case 'link': {
        const link = token as Tokens.Link
        // 裸链接：原文就是地址本身（没有 [] 或 <> 包裹）
        const cut = /^[[<]/.test(link.raw) ? -1 : link.raw.search(FULLWIDTH_PUNCTUATION)
        if (cut > 0) {
          const label = link.raw.slice(0, cut)
          const href = safeHref(label.startsWith('www.') ? `http://${label}` : label)
          if (href) nodes.push({ type: 'link', href, children: [{ type: 'text', value: label }] })
          else pushText(label)
          pushText(restore(link.raw.slice(cut)))
          break
        }
        const children = toInlines(link.tokens, restore)
        const href = safeHref(restore(link.href))
        if (href) nodes.push({ type: 'link', href, children })
        else nodes.push(...children)
        break
      }
      case 'image': {
        const image = token as Tokens.Image
        const href = safeHref(restore(image.href))
        const label = restore(image.text) || image.href
        if (href) nodes.push({ type: 'link', href, children: [{ type: 'text', value: label }] })
        else pushText(label)
        break
      }
      case 'text':
      case 'escape':
        pushText(restore((token as Tokens.Text).text))
        break
      default:
        pushText(restore(token.raw))
    }
  }

  return nodes
}

/** 只放行绝对的 http / https / mailto 地址 */
function safeHref(raw: string): string | null {
  try {
    const url = new URL(raw)
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? raw : null
  } catch {
    return null
  }
}
