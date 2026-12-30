import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('装饰分隔线与 More 按钮', () => {
  const css = read('src/app/globals.css')

  it('列表/竖线分隔仍有圆角端点；区块之间改用纯留白分组', () => {
    expect(css).toContain('border-top: inherit;')
    expect(css).toContain('border-bottom: inherit;')
    expect(css).toContain('.rounded-rule-list > :not(:last-child)::after')
    expect(css).toContain('.rounded-rule-left::before')
    expect(css).toContain('height: var(--border-rule);')
    expect(css).toContain('border-radius: var(--radius-full);')

    // 区块头不再画线：INDEX_RULE / SECTION_RULE 只有上边距留白
    const grid = read('src/components/ui/index-grid.tsx')
    expect(grid).toContain("export const INDEX_RULE = 'mt-[var(--spacing-section)]'")
    expect(grid).not.toContain('rounded-rule-top')
    expect(grid).not.toContain('border-t border-[var(--edge)]')

    const home = read('src/app/page.tsx')
    expect(home).toContain('const SECTION_RULE =')
    expect(home).toContain('max-lg:mt-[var(--spacing-section-sm)] lg:mt-[var(--spacing-section)]')
    expect(home).not.toContain('rounded-rule-top')

    // kicker 的装饰短线已移除，只留文字
    const header = read('src/components/ui/page-header.tsx')
    expect(header).not.toContain('rounded-[var(--radius-full)]')
    expect(header).not.toContain('h-px w-7')
    expect(grid).not.toContain('h-px w-7')
  })

  it('首页更多：下排色块按钮用中圆角且不加动画，上排链接无边框只上移', () => {
    expect(css).toMatch(/\.home-more__action\s*\{[^}]*border-radius:\s*var\(--radius-md\)/)
    expect(css).toMatch(/\.home-more__action\s*\{[^}]*background:\s*var\(--accent-strong\)/)
    expect(css).toMatch(/\.home-more__action--like\s*\{[^}]*background:\s*var\(--state-danger\)/)
    expect(css).not.toMatch(/\.home-more__action[^{,]*\{[^}]*transition:/)
    expect(css).not.toMatch(/\.home-more__action:hover/)
    expect(css).toMatch(/\.home-more__link\s*\{[^}]*border:\s*0/)
    expect(css).toMatch(/\.home-more__link:hover\s*\{[^}]*translateY\(-0\.5rem\)/)
    // 上下两排字号必须一致
    expect(css).toMatch(/\.home-more__link\s*\{[^}]*font-size:\s*var\(--text-small\)/)
    expect(css).toMatch(/\.home-more__action\s*\{[^}]*font-size:\s*var\(--text-small\)/)
    expect(read('src/design-system/styles/controls.css')).toContain('.folio-btn--secondary')
  })

  it('阅读页短线与进度环使用全局圆角', () => {
    const article = read('src/app/posts/[category]/[slug]/page.tsx')
    expect(article).toContain('h-px w-5 rounded-[var(--radius-full)]')
    // 文末的「短线 + 菱形 + 短线」装饰符已撤：正文与文末之间改用留白分隔
    expect(article).not.toMatch(/h-px w-10 rounded-\[var\(--radius-full\)\]/)
    expect(article).not.toContain('rotate-45')
    // 竖向进度条已由「回到顶部」的进度环顶替：环用 stroke-linecap 圆角，
    // 不再有 w-px 的线性条
    const progress = read('src/components/ui/reading-progress.tsx')
    expect(progress).toContain('strokeLinecap="round"')
    expect(progress).not.toContain('w-px overflow-hidden')
  })
})
