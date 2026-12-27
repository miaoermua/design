import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { ROOT } from './helpers/design-tokens'

/**
 * 探索页归档便签守卫
 *
 * 背景：这套「便签顶部收进标签线、hover 向下抽出」的样式曾经被整体回退过一次
 * —— 文件回到 HEAD 的「完整露出」版本，但视觉验收时没人察觉，于是
 * 「测试全绿但代码没有改」的情况出现了。
 *
 * 这份测试守三件事：
 *   1. 便签确实收进去了（有负 margin + 遮线片）
 *   2. hover / focus 确实有抽出动画（transform 在 transition 列表里）
 *   3. 遮线片的高度 > 便签圆角半径（否则弧线切点会露在边界上）
 *
 * 数值不做硬比对，只校验「结构关系成立」——和 design-scale 的思路一致。
 */

const CSS_PATH = join(ROOT, 'src/features/explore/explore.css')
const css = readFileSync(CSS_PATH, 'utf8')

/**
 * 取某个选择器所在的声明块内容。
 * 选择器可能是多选择器组合（如 `:hover,\n:focus-visible {`），
 * 所以从选择器出现的位置往后找第一个 `{`，再配对到 `}`。
 */
const block = (selector: string): string => {
  const index = css.indexOf(selector)
  if (index === -1) return ''
  const open = css.indexOf('{', index)
  if (open === -1) return ''
  const close = css.indexOf('}', open)
  return close === -1 ? '' : css.slice(open + 1, close)
}

it('便签收进标签线：tools 有遮线片，filter 有负上边距', () => {
  const mask = block('.explore-tabs__tools::before')
  const filter = block('.explore-filter')
  expect(mask, '.explore-tabs__tools 缺少遮线片（::before）').not.toBe('')
  expect(filter, '.explore-filter 缺少负 margin-top（便签没有上移）').toMatch(
    /margin-top\s*:\s*calc\(\s*-1\s*\*\s*var\(--space-\d+\)\s*\)/,
  )
})

it('遮线片能盖住整个圆角，且遮区不碰文字', () => {
  const mask = block('.explore-tabs__tools::before')
  const filter = block('.explore-filter')
  const option = block('.explore-filter__option')

  const maskHeight = mask.match(/height\s*:\s*var\(--space-(\d+)\)/)?.[1]
  const overlapToken = filter.match(
    /margin-top\s*:\s*calc\(\s*-1\s*\*\s*var\(--space-(\d+)\)\s*\)/,
  )?.[1]
  const radiusToken = option.match(/border-radius\s*:\s*var\(--radius-(\w+)\)/)?.[1]
  const paddingTop = option.match(/padding\s*:\s*var\(--space-(\d+)\)/)?.[1]

  expect(maskHeight, '遮线片高度不是 space token').toBeDefined()
  expect(overlapToken, '便签没有上移（负 margin-top）').toBeDefined()
  expect(radiusToken, '便签圆角不是 radius token').toBeDefined()

  // 遮线片下沿压在标签线上，便签实际被盖住的量 = 它的负上移量（--space-*）
  const overlapPx = Number(overlapToken) * 4
  const radiusPx = radiusToken === 'md' ? 8 : radiusToken === 'sm' ? 4 : 999
  expect(overlapPx, `遮线片盖不住圆角（${radiusPx}px）`).toBeGreaterThanOrEqual(radiusPx)

  // 遮线片要比遮区更高：向上加高挡掉 --shadow-raised 的上溢，影子才不会漏到线上方
  expect(Number(maskHeight) * 4, '遮线片没有向上加高，影子会漏出').toBeGreaterThan(overlapPx)

  // 遮区不能碰到文字：上内边距必须大于被遮住的量
  expect(Number(paddingTop) * 4, '上内边距不足以容下遮盖区，会切到文字').toBeGreaterThan(overlapPx)
})

it('hover / focus 有抽出动画：transform 在 transition 列表中', () => {
  const option = block('.explore-filter__option')
  expect(option, '便签的 transition 里没有 transform（抽不出动画）').toMatch(
    /transition\s*:[^;]*transform[^;]*;/,
  )
  expect(option, '便签没有 transform 过渡时长').toMatch(/var\(--duration-(?:base|fast)\)/)
})

it('hover / focus 确实声明了位移（不只是过渡属性）', () => {
  const hoverBlock = block('.explore-filter__option:hover')
  expect(hoverBlock, 'hover 状态没有 transform（纸抽不出来）').toMatch(
    /transform\s*:\s*translateY\(/,
  )
})

it('抽出的位移不超过遮线片余量：顶部圆角不会被露出来', () => {
  const mask = block('.explore-tabs__tools::before')
  const hoverBlock = block('.explore-filter__option:hover')
  const maskHeight = Number(mask.match(/height\s*:\s*var\(--space-(\d+)\)/)?.[1])
  const translate = Number(hoverBlock.match(/translateY\(\s*var\(--space-(\d+)\)\s*\)/)?.[1])
  const radiusPx = 8 // --radius-md
  expect(Number.isFinite(translate), '位移不是 space token').toBe(true)
  // 遮线片高度 - 位移仍需 ≥ 圆角半径，圆角才一直躲在遮线片下
  expect(maskHeight * 4 - translate * 4, '抽过头，顶部圆角会露出来').toBeGreaterThanOrEqual(
    radiusPx,
  )
})

it('年份胶囊平时不画框：只有选中 / 候选才显示颜色框', () => {
  const pill = block('.archive-year-pill')
  expect(pill, '年份胶囊默认仍有灰底').not.toMatch(/background\s*:\s*var\(--surface-/)
  expect(pill, '年份胶囊默认边框不透明').toMatch(/border\s*:[^;]*solid\s+transparent/)
  // 透明边框仍然占位：padding + border 都在，套框时的间距不变
  expect(pill, '年份胶囊缺少 padding（间距会缩）').toMatch(/padding\s*:/)
  const active = css.slice(css.indexOf(".archive-year-pill[aria-current='location']"))
  expect(active, '选中态没有覆盖颜色框').toMatch(/border-color\s*:\s*var\(--accent-line\)/)
})

it('结果汇总归页头，不再放在年份索引上边', () => {
  const section = readFileSync(
    join(ROOT, 'src/features/explore/components/archive-section.tsx'),
    'utf8',
  )
  expect(section, 'archive-section 仍在渲染 archive.summary').not.toContain('archive.summary')
  const page = readFileSync(join(ROOT, 'src/app/explore/page.tsx'), 'utf8')
  expect(page, '探索页页头缺少结果汇总').toContain('archive.summary')
})

it('不单独写一整套 reduced-motion：交给全局动效兜底', () => {
  expect(css, 'explore.css 不应再单独实现 reduced-motion 降级').not.toContain(
    'prefers-reduced-motion',
  )
  const globals = readFileSync(join(ROOT, 'src/app/globals.css'), 'utf8')
  expect(globals, '全局缺少 transition-duration 兜底').toMatch(
    /prefers-reduced-motion[\s\S]*?transition-duration\s*:\s*0\.01ms\s*!important/,
  )
})
