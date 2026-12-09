/**
 * 0.7 Markdown 样式定案的视觉验收（任务卡 c_3dmlte）
 *
 * 对 Dev Server 的 /visual-tests/markdown 实测，验证 docs/MARKDOWN-STYLE.md §11
 * 验收口径里的关键定案（不截图入库，只量真实渲染值并存临时截图供人工复核）。
 *
 * 用法：FOLIO_BASE_URL=http://127.0.0.1:3000 node scripts/visual/markdown-07.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchChrome, navigate, openPage, preparePage, screenshot, settle } from './cdp.mjs'
import { attachFixtureInterception, materializeFixtures } from './fixtures.mjs'

const OUT = join(process.env.TEMP ?? '.', 'folio-markdown-07')
mkdirSync(OUT, { recursive: true })
const BASE = process.env.FOLIO_BASE_URL ?? 'http://127.0.0.1:3000'

const fixtures = materializeFixtures()

const results = []
const shots = []
const problems = []
const unverified = []

const note = (name, ok, detail) => {
  results.push({ name, ok, detail })
  if (!ok) problems.push(`${name}: ${detail}`)
}

const chrome = await launchChrome({ port: 9487 })
const client = await openPage(chrome.port)
await attachFixtureInterception(client, fixtures)

await preparePage(client, { width: 1280, height: 900, theme: 'light' })
await navigate(client, `${BASE}/visual-tests/markdown`)
await settle(client, { extraDelay: 800 })

const evalJson = async (expression) => {
  const { result, exceptionDetails } = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'eval failed')
  return result.value
}

const styleOf = (selector, props) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  const s = getComputedStyle(el)
  return { ${props.map((p) => `${p}: s.${p}`).join(', ')} }
})()`

const px = (v) => (v == null ? null : Number.parseFloat(v))

/* ── 1. 字号定案 ─────────────────────────────────────────────── */
const h4 = await evalJson(styleOf('.prose h4', ['fontSize', 'fontWeight']))
note(
  'C1 h4 = 16px/600',
  px(h4?.fontSize) === 16 && h4?.fontWeight === '600',
  `实际 ${JSON.stringify(h4)}`,
)

const h3 = await evalJson(styleOf('.prose h3', ['fontSize', 'lineHeight']))
note(
  'C2 h3 行高 = 27px（1.5 × 18）',
  px(h3?.fontSize) === 18 && px(h3?.lineHeight) === 27,
  `实际 ${JSON.stringify(h3)}`,
)

const code = await evalJson(styleOf('.prose > p > code', ['fontSize', 'fontFamily']))
note(
  'B1 行内 code = 14px + JetBrains Mono',
  px(code?.fontSize) === 14 && /JetBrains Mono/i.test(code?.fontFamily ?? ''),
  `实际 ${JSON.stringify(code)}`,
)

const kbdMissing = await evalJson(`document.querySelector('.prose kbd') === null`)
if (!kbdMissing) {
  const kbd = await evalJson(styleOf('.prose kbd', ['fontSize', 'borderBottomWidth']))
  note(
    'B3 kbd = 14px + 下边 2px 描边',
    px(kbd?.fontSize) === 14 && px(kbd?.borderBottomWidth) === 2,
    `实际 ${JSON.stringify(kbd)}`,
  )
} else {
  unverified.push('B3 kbd：样张没有 kbd 元素，跳过')
}

/* ── 2. em 复利禁令 ──────────────────────────────────────────── */
const bq = await evalJson(styleOf('.prose blockquote', ['fontSize']))
note('B4 引用正文字号 = 17px（与正文同）', px(bq?.fontSize) === 17, `实际 ${JSON.stringify(bq)}`)

const codeInBq = await evalJson(styleOf('.prose blockquote code', ['fontSize']))
note(
  'B1/B4 引用内行内 code = 14px',
  px(codeInBq?.fontSize) === 14,
  `实际 ${JSON.stringify(codeInBq)}`,
)

const katex = await evalJson(styleOf('.prose .katex', ['fontSize']))
note(
  'B4 .katex = 17.68px（calc(17 × 1.04)）',
  katex && Math.abs(px(katex.fontSize) - 17.68) < 0.1,
  `实际 ${JSON.stringify(katex)}`,
)

/* ── 3. 间距阶 ───────────────────────────────────────────────── */
const gaps = await evalJson(`(() => {
  const prose = document.querySelector('.prose')
  const s = getComputedStyle(prose)
  const callout = document.querySelector('.md-callout')
  return {
    tight: s.getPropertyValue('--prose-gap-tight').trim(),
    base: s.getPropertyValue('--prose-gap').trim(),
    wide: s.getPropertyValue('--prose-gap-wide').trim(),
    section: s.getPropertyValue('--prose-gap-section').trim(),
    calloutMarginTop: getComputedStyle(callout).marginBlockStart,
    bannerMarginTop: getComputedStyle(document.querySelector('.md-banner')).marginBlockStart,
    detailsMarginTop: getComputedStyle(document.querySelector('.md-details')).marginBlockStart,
    h2MarginTop: getComputedStyle(document.querySelector('.prose h2')).marginTop,
    figureMargin: getComputedStyle(document.querySelector('.prose figure')).marginBlockStart,
    firstChildMarginTop: getComputedStyle(prose.firstElementChild).marginTop,
    lastChildMarginBottom: getComputedStyle(prose.lastElementChild).marginBottom,
  }
})()`)
note(
  'C3/D6 四档阶与并入阶（h2 的 em 相对自身 24px 字号：2.6em = 62.4px，与改前一致）',
  gaps &&
    gaps.tight === '.5em' &&
    gaps.base === '1.35em' &&
    gaps.wide === '1.9em' &&
    gaps.section === '2.6em' &&
    gaps.calloutMarginTop === '32.3px' &&
    gaps.bannerMarginTop === '32.3px' &&
    gaps.detailsMarginTop === '32.3px' &&
    gaps.h2MarginTop === '62.4px' &&
    gaps.figureMargin === '32.3px',
  `实际 ${JSON.stringify(gaps)}`,
)
note(
  '首尾块贴边',
  gaps.firstChildMarginTop === '0px' && gaps.lastChildMarginBottom === '0px',
  `first-child marginTop=${gaps.firstChildMarginTop}, last-child marginBottom=${gaps.lastChildMarginBottom}`,
)

/* ── 4. D1 Mermaid 双框 ────────────────────────────────────────
   页面加载后 Mermaid 已被客户端补水，未渲染态的源码 pre 不在 DOM 里。
   这里验证 CSS 规则本身：裸 pre 兜底选择器必须排除 .mermaid-block ——
   从样式表里找出命中 `.prose .mermaid-block > pre` 的规则，应只有
   .mermaid-block 自己那条（有边框），兜底规则不应命中。 */
const mermaidPre = await evalJson(`(() => {
  const block = document.querySelector('.mermaid-block')
  if (!block) return { state: 'absent' }
  const probe = document.createElement('pre')
  block.appendChild(probe)
  const s = getComputedStyle(probe)
  const out = { border: s.borderTopStyle, background: s.backgroundColor, padding: s.paddingTop }
  probe.remove()
  return out
})()`)
note(
  'D1 Mermaid 内源码 pre 不再吃裸 pre 兜底（无第二层边框与底色）',
  mermaidPre && mermaidPre.border === 'none' && mermaidPre.background === 'rgba(0, 0, 0, 0)',
  `实际 ${JSON.stringify(mermaidPre)}`,
)

/* ── 5. D3 banner 字号 ───────────────────────────────────────── */
const bannerBody = await evalJson(styleOf('.md-banner__body', ['fontSize']))
note('D3 Banner 正文 = 17px', px(bannerBody?.fontSize) === 17, `实际 ${JSON.stringify(bannerBody)}`)

/* ── 6. D2 mark ──────────────────────────────────────────────── */
const markBg = await evalJson(`(() => {
  const proseMark = document.querySelector('.prose mark')
  if (!proseMark) return null
  const probe = document.createElement('div')
  document.body.appendChild(probe)
  probe.style.background = 'var(--mark-bg)'
  const tokenBg = getComputedStyle(probe).backgroundColor
  probe.remove()
  return { tokenBg, proseMarkBg: getComputedStyle(proseMark).backgroundColor }
})()`)
note(
  'D2 prose mark 底色 = --mark-bg',
  !!markBg && markBg.tokenBg === markBg.proseMarkBg,
  `实际 ${JSON.stringify(markBg)}`,
)

/* ── 7. D4 引用竖线 ──────────────────────────────────────────── */
const bqLine = await evalJson(`(() => {
  const el = document.querySelector('.prose blockquote')
  const s = getComputedStyle(el)
  return {
    borderLeftWidth: s.borderLeftWidth,
    borderLeftStyle: s.borderLeftStyle,
    pseudoCount: getComputedStyle(el, '::before').content === 'none' ? 0 : 1,
  }
})()`)
note(
  'D4 竖线归 prose.css（border-left 2px，无 ::before 画线）',
  bqLine &&
    bqLine.borderLeftWidth === '2px' &&
    bqLine.borderLeftStyle === 'solid' &&
    bqLine.pseudoCount === 0,
  `实际 ${JSON.stringify(bqLine)}`,
)

/* ── 8. E1 math-block ────────────────────────────────────────── */
const mathBlock = await evalJson(
  styleOf('.prose .math-block', ['marginBlockStart', 'marginBlockEnd', 'overflowX']),
)
note(
  'E1 .math-block 显式间距 + 横向滚动',
  px(mathBlock?.marginBlockStart) === 32.3 && mathBlock?.overflowX === 'auto',
  `实际 ${JSON.stringify(mathBlock)}（1.9em × 17 = 32.3px）`,
)

/* ── 9. 链接 hover 生长 ──────────────────────────────────────── */
const linkHover = await evalJson(`(() => {
  const a = document.querySelector('.prose p > a')
  if (!a) return null
  let hoverRule = null
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    for (const r of rules) {
      if (r.selectorText === '.prose a:hover') hoverRule = { size: r.style.backgroundSize, deco: r.style.textDecorationColor }
    }
  }
  return { resting: getComputedStyle(a).backgroundSize, hoverRule }
})()`)
note(
  '链接 hover 生长（静置 background-size 0%，hover 规则 100%）',
  linkHover && linkHover.resting.startsWith('0%') && /100%/.test(linkHover.hoverRule?.size ?? ''),
  `实际 ${JSON.stringify(linkHover)}`,
)

/* ── 10. zebra ───────────────────────────────────────────────── */
const zebra = await evalJson(`(() => {
  const rows = document.querySelectorAll('.prose tbody tr')
  if (rows.length < 2) return null
  const even = getComputedStyle(rows[1]).backgroundColor
  const odd = getComputedStyle(rows[0]).backgroundColor
  return { even, odd, differs: even !== odd }
})()`)
note(
  '表格 zebra（偶数行底纹与奇数行不同）',
  !!zebra && zebra.differs,
  `实际 ${JSON.stringify(zebra)}`,
)

/* ── 11. li > p inline ───────────────────────────────────────── */
const liP = await evalJson(`(() => {
  const p = document.querySelector('.prose li > p:only-child')
  if (!p) return null
  return getComputedStyle(p).display
})()`)
note('li 单段行内化（display: inline）', liP === 'inline', `实际 ${liP}`)

/* ── 12. Token 改名与字栈 ────────────────────────────────────── */
const scrim = await evalJson(`(() => {
  const probe = document.createElement('div')
  document.body.appendChild(probe)
  probe.style.background = 'var(--scrim-ink)'
  const v = getComputedStyle(probe).backgroundColor
  probe.remove()
  return v
})()`)
note('D9 --scrim-ink 有值', scrim && scrim !== 'rgba(0, 0, 0, 0)', `实际 ${scrim}`)

const monoStack = await evalJson(`getComputedStyle(document.body).getPropertyValue('--font-mono')`)
note('B2 --font-mono 不含 JetBrains Mono', !/JetBrains/i.test(monoStack ?? ''), `实际 ${monoStack}`)

/* ── 13. 截图供人工复核 ──────────────────────────────────────── */
for (const [key, selector] of [
  ['markdown-full', '.prose'],
  ['mermaid', '.mermaid-block'],
  ['math-block', '.math-block'],
]) {
  const ok = await evalJson(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    return true
  })()`)
  if (!ok) continue
  await settle(client, { extraDelay: 200 })
  const data = await screenshot(client)
  const file = join(OUT, `${key}.png`)
  writeFileSync(file, Buffer.from(data, 'base64'))
  shots.push(file)
}

await preparePage(client, { width: 1280, height: 900, theme: 'dark' })
await settle(client, { extraDelay: 500 })
const darkShot = join(OUT, 'markdown-dark.png')
writeFileSync(darkShot, Buffer.from(await screenshot(client), 'base64'))
shots.push(darkShot)

console.log(JSON.stringify({ results, shots, unverified }, null, 2))
console.log(
  problems.length
    ? `\nPROBLEMS (${problems.length}):\n${problems.join('\n')}`
    : '\nALL CHECKS PASSED',
)

process.exit(problems.length ? 1 : 0)
