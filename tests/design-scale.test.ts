import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { expect, it } from 'vitest'
import { ROOT, SRC, stripCssComments, walk } from './helpers/design-tokens'

/**
 * 设计系统尺度守卫（规则，不是数值）
 *
 * 这份测试守的是「封闭集合」这条线：间距、层级、动效、断点、圆角、颜色派生、
 * 衬线使用都只能取系统给出的有限选项。它不比对具体像素值——那是
 * design-doc-sync 的职责；这里只拒绝「绕过系统另写一个数」。
 *
 * 基线与例外都写在下面：新增一处违规会立刻失败，修掉一处后可以把基线调低。
 */

const files = walk(SRC)
const cssFiles = files.filter((file) => file.endsWith('.css'))
const tsxFiles = files.filter((file) => file.endsWith('.tsx'))
const rel = (file: string) => relative(ROOT, file).split('\\').join('/')

const read = (file: string) => readFileSync(file, 'utf8')

/* ── 1. 间距：4px 网格 ─────────────────────────────────────────── */

/** Tailwind 间距工具类：只允许整数档（1=4px … 12=48px），不允许 1.5 / 2.5 */
const SPACING_PROPS = '(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y)'

const FRACTIONAL_SPACING = new RegExp(`\\b${SPACING_PROPS}-\\d*\\.\\d+\\b`, 'g')

/** CSS 里 padding / margin / gap 的 rem 值必须落在 0.25rem 网格上 */
const SPACING_DECL = /^\s*(?:padding|margin|gap|row-gap|column-gap)[a-z-]*\s*:/m
const REM_VALUE = /(?<![\w.-])(\d*\.\d+|\d+)rem/g

it('间距：TSX 不出现非 4px 网格的间距工具类', () => {
  const offenders: string[] = []
  for (const file of tsxFiles) {
    const text = read(file)
    for (const match of text.matchAll(FRACTIONAL_SPACING)) {
      offenders.push(`${rel(file)} → ${match[0]}`)
    }
  }
  expect(offenders, '以下间距类不在 4px 网格上：\n' + offenders.join('\n')).toEqual([])
})

it('间距：CSS 的 padding / margin / gap 落在 4px 网格上', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    if (file.endsWith('tokens.css')) continue
    for (const line of stripCssComments(read(file)).split('\n')) {
      if (!SPACING_DECL.test(line)) continue
      for (const match of line.matchAll(REM_VALUE)) {
        const value = Number.parseFloat(match[1])
        // 小于 0.25rem（4px）的是光学微调（发丝缝、图标对齐），不参与节奏
        if (value === 0 || value < 0.25) continue
        const steps = Math.round(value / 0.25)
        if (Math.abs(steps * 0.25 - value) > 1e-6) {
          offenders.push(`${rel(file)} → ${match[0]}`)
        }
      }
    }
  }
  expect(offenders, '以下 CSS 间距不在 4px 网格上：\n' + offenders.join('\n')).toEqual([])
})

/* ── 2. 层级：只能消费 --z-* ───────────────────────────────────── */

/** 明信片是自成一体的插画，内部 0–3 层是相对层叠，不参与全站层级 */
const Z_INDEX_EXCEPTIONS = new Set(['src/features/friends/friend-postcard.css'])

it('层级：CSS 的 z-index 只能消费命名 Token', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    if (Z_INDEX_EXCEPTIONS.has(rel(file))) continue
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(/z-index\s*:\s*([^;]+);/g)) {
      const value = (match[1] ?? '').trim()
      if (/^var\(--z-[a-z]+\)$/.test(value)) continue
      offenders.push(`${rel(file)} → z-index: ${value}`)
    }
  }
  expect(offenders, '以下 z-index 绕过了命名层级：\n' + offenders.join('\n')).toEqual([])
})

it('层级：TSX 不写数字 z-index 类', () => {
  const offenders: string[] = []
  for (const file of tsxFiles) {
    for (const match of read(file).matchAll(/\bz-(?:\[(\d+)\]|(\d+))\b/g)) {
      offenders.push(`${rel(file)} → ${match[0]}`)
    }
  }
  expect(offenders, '以下 TSX 层级类不是 Token：\n' + offenders.join('\n')).toEqual([])
})

/* ── 3. 动效：只能消费 --duration-* ────────────────────────────── */

it('动效：CSS 时长只能来自 Token（reduced-motion 的 0 / 0.01ms 除外）', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    if (file.endsWith('tokens.css')) continue
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(
      /(transition|animation)(?:-duration)?\s*:[^;]*?(\d*\.?\d+ms)/g,
    )) {
      const value = match[2] ?? ''
      if (value === '0ms' || value === '0.01ms') continue
      offenders.push(`${rel(file)} → ${match[0].trim()}`)
    }
  }
  expect(offenders, '以下时长绕过了动效 Token：\n' + offenders.join('\n')).toEqual([])
})

/* ── 4. 断点：四个命名断点 + 两个组件局部条件 ──────────────────── */

const NAMED_BREAKPOINTS = new Set(['40rem', '48rem', '64rem', '80rem'])
/** 导航 22rem（极窄手机）与代码块 43.75rem（表格横向滚动）是组件局部尺寸条件 */
const LOCAL_BREAKPOINTS = new Set(['22rem', '43.75rem'])

it('断点：CSS 只使用四个命名断点或已登记的组件局部条件', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(/@media\s*\(([^)]+)\)/g)) {
      const condition = match[1] ?? ''
      const width = condition.match(/width\s*[<>=]+\s*([\d.]+(?:rem|px))/)
      if (!width) continue
      const value = width[1]
      if (!value || NAMED_BREAKPOINTS.has(value) || LOCAL_BREAKPOINTS.has(value)) continue
      offenders.push(`${rel(file)} → ${condition.trim()}`)
    }
  }
  expect(offenders, '以下断点不在命名集合里：\n' + offenders.join('\n')).toEqual([])
})

/* ── 5. 颜色派生：组件不自己调色 ───────────────────────────────── */

/** 参数化场景：底色由运行时变量决定，无法预先枚举，允许就地派生 */
const COLOR_MIX_EXCEPTIONS = new Set([
  'src/design-system/tokens/tokens.css',
  'src/design-system/styles/containers.css', // notice tone
  'src/features/taxonomy/tag-note.css', // --note-bg
  'src/features/explore/explore.css', // 筛选便签纸色 hover/active 派生（同 tag-note 的 --note-bg）
  'src/features/articles/article-cover.css', // --article-hero-bg
  'src/features/friends/friend-postcard.css', // 明信片装饰
  'src/features/friends/postmark.tsx', // 邮戳颜色
  'src/design-system/styles/forced-colors.css', // 强制色适配
  'src/design-system/styles/code-block.css', // 运行时高亮行
  'src/components/ui/mermaid-hydrator.tsx', // 图表主题注入
])

it('颜色派生：组件 CSS 不自己写 color-mix / hsl', () => {
  const offenders: string[] = []
  for (const file of files) {
    if (!/\.(css|tsx)$/.test(file)) continue
    if (COLOR_MIX_EXCEPTIONS.has(rel(file))) continue
    const text = read(file)
    if (/color-mix\(/.test(text)) offenders.push(`${rel(file)} → color-mix()`)
    if (/\bhsla?\(/.test(text)) offenders.push(`${rel(file)} → hsl()`)
  }
  expect(offenders, '以下文件在组件层现场调色：\n' + offenders.join('\n')).toEqual([])
})

/* ── 6. 衬线：只保留三处 ───────────────────────────────────────── */

const SERIF_ALLOWED = new Set([
  'src/components/home/hero.tsx', // 首屏身份名
  'src/design-system/styles/prose.css', // blockquote
  'src/features/friends/friend-postcard.css', // 明信片
  'src/design-system/styles/fonts.css', // @font-face 注释
  'src/design-system/tokens/tokens.css', // 字体栈定义
])

it('衬线：标题与正文不再使用 serif，只保留身份名 / 引用 / 明信片', () => {
  const offenders: string[] = []
  for (const file of files) {
    if (!/\.(css|tsx)$/.test(file)) continue
    if (SERIF_ALLOWED.has(rel(file))) continue
    if (/font-serif|var\(--font-serif\)/.test(read(file))) {
      offenders.push(rel(file))
    }
  }
  expect(offenders, '以下文件仍在使用衬线：\n' + offenders.join('\n')).toEqual([])
})

/* ── 7. 圆角：只能消费 --radius-* ──────────────────────────────── */

it('圆角：CSS 不写像素 / 百分比圆角', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(/border-radius\s*:\s*([^;]+);/g)) {
      const value = (match[1] ?? '').trim()
      if (/^var\(--(?:radius|nav-dock-radius)-?[a-z]*\)$/.test(value)) continue
      if (value === 'inherit' || value === '0' || value === '0 !important') continue
      offenders.push(`${rel(file)} → ${value}`)
    }
  }
  expect(offenders, '以下圆角绕过了 Token：\n' + offenders.join('\n')).toEqual([])
})

/* ── 8. 行高 / 字距 / 字重：只取系统档位 ───────────────────────── */

const LINE_HEIGHT_STEPS = new Set(['1.1', '1.3', '1.5', '1.7'])
/**
 * relaxed 档 0.8 定案从 1.75 收紧到 1.7（正文 16px/1.7 对齐 Shiro 紧凑感）；
 * 1.75 若再出现即视为绕过系统另写一个数。测试里 CSS 行高档位若真有独立
 * 语义（如 1.75rem 间距值）不在此判定范围——本测试只扫 line-height 声明。
 */
const LINE_HEIGHT_ALLOWED = LINE_HEIGHT_STEPS
/** 图标盒子用 line-height: 1 / 0 让方块居中，不是文本行高 */
const ICON_LINE_HEIGHT = new Set(['0', '1'])

it('行高：CSS 只使用四档，图标盒子的 0 / 1 除外', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    if (file.endsWith('tokens.css') || file.endsWith('fonts.css')) continue
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(/line-height\s*:\s*([0-9.]+)\s*;/g)) {
      const value = match[1] ?? ''
      if (LINE_HEIGHT_ALLOWED.has(value) || ICON_LINE_HEIGHT.has(value)) continue
      offenders.push(`${rel(file)} → ${value}`)
    }
  }
  expect(offenders, '以下行高不在四档里：\n' + offenders.join('\n')).toEqual([])
})

it('字距：CSS 只消费 --tracking-* 或 normal', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    if (file.endsWith('tokens.css')) continue
    // 明信片邮戳的 0.2em 是装饰字距，属于插画的一部分
    if (rel(file) === 'src/features/friends/friend-postcard.css') continue
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(/letter-spacing\s*:\s*([^;]+);/g)) {
      const value = (match[1] ?? '').trim()
      if (/^var\(--tracking-(tight|normal|wide)\)$/.test(value)) continue
      if (value === 'normal' || value === '0') continue
      offenders.push(`${rel(file)} → ${value}`)
    }
  }
  expect(offenders, '以下字距绕过了 Token：\n' + offenders.join('\n')).toEqual([])
})

it('字重：组件只使用 400 / 500 / 600', () => {
  const offenders: string[] = []
  for (const file of cssFiles) {
    // fonts.css 的 100 / 200 是可变字体轴声明，不是消费者
    if (file.endsWith('fonts.css')) continue
    const text = stripCssComments(read(file))
    for (const match of text.matchAll(/font-weight\s*:\s*(\d+)\s*;/g)) {
      const value = match[1] ?? ''
      if (['400', '500', '600'].includes(value)) continue
      offenders.push(`${rel(file)} → ${value}`)
    }
  }
  expect(offenders, '以下字重不在三档里：\n' + offenders.join('\n')).toEqual([])
})
