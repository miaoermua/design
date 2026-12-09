/**
 * Favicon 接入契约
 *
 * favicon 有两个来源，优先级必须固定：
 *   1. theme snippet 的 `site.favicon`（对齐 Kami 的 `site.favicon`，可配 CDN 绝对地址）
 *   2. 后端 `aggregate.seo.icon`（线上实测是空串 ""）
 *   3. 都不配 → 不输出 icons，让 Next 用 `src/app/icon.svg` 的 file convention
 *
 * 这里用源码断言守护「接线」，运行时解析行为由 theme-config.test.ts 覆盖。
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('favicon：metadata 接线', () => {
  const layout = read('src/app/layout.tsx')

  it('generateMetadata 读取 theme snippet 的 site.favicon', () => {
    expect(layout).toContain('getThemeConfig()')
    expect(layout).toContain('theme.site.favicon')
  })

  it('优先级：site.favicon 在 seo.icon 之前', () => {
    // `theme.site.favicon || identity?.icon || undefined` 的顺序就是优先级
    expect(layout).toMatch(/theme\.site\.favicon\s*\|\|\s*identity\?\.icon/)
  })

  it('空串不会进 metadata（线上 seo.icon 实测就是 ""）', () => {
    // `||` 而非 `??`：空串是 falsy，会正确落到下一档
    expect(layout).not.toMatch(/identity\?\.icon\s*\?\?\s*undefined/)
  })

  it('两者都不配时不输出 icons，交给 Next 的 icon.svg', () => {
    expect(layout).toContain('icons: icon ? { icon } : undefined')
  })
})

describe('favicon：默认图标配色与设计系统一致', () => {
  const icon = read('src/app/icon.svg')

  it('使用中性白底与主题色强调（Clear Periwinkle），不再是旧暖纸色', () => {
    expect(icon).toContain('#ffffff')
    expect(icon).toContain('#657eb8')
    expect(icon).not.toContain('#f7f3ec')
    expect(icon).not.toContain('#8c4a32')
  })

  it('保持 32×32 viewBox，图形结构不变', () => {
    expect(icon).toContain('viewBox="0 0 32 32"')
    expect(icon).toContain('M9 10h14M9 16h14M9 22h8')
  })
})

describe('favicon：theme snippet 协议字段', () => {
  const types = read('src/core/config/theme/types.ts')
  const parser = read('src/core/config/theme/parser.ts')
  const defaults = read('src/core/config/theme/defaults.ts')

  it('ThemeConfig 含 site 字段，命名与 Kami 的 site.favicon 对齐', () => {
    expect(types).toContain('export interface ThemeSite')
    expect(types).toMatch(/site:\s*ThemeSite/)
    expect(types).toContain('favicon: string | null')
  })

  it('parseThemeConfig 解析 site，默认值为 null', () => {
    expect(parser).toContain('site: parseSite(input.site)')
    expect(defaults).toContain('site: { favicon: null }')
  })

  it('favicon 校验接受站内根路径与 http(s) 绝对地址', () => {
    expect(parser).toContain("trimmed.startsWith('/')")
    expect(parser).toContain("url.protocol === 'http:' || url.protocol === 'https:'")
    expect(parser).toContain("trimmed.startsWith('//')")
  })
})
