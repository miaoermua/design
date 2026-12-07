import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('装饰分隔线与 More 按钮', () => {
  const css = read('src/app/globals.css')

  it('区块分隔线继承原有边框尺寸和线型，只为端点添加圆角', () => {
    expect(css).toContain('border-top: inherit;')
    expect(css).toContain('border-bottom: inherit;')
    expect(css).toContain('.rounded-rule-list > :not(:last-child)::after')
    expect(css).toContain('.rounded-rule-left::before')
    expect(css).toContain('height: var(--border-rule);')
    expect(css).toContain('border-radius: var(--radius-full);')
    expect(read('src/components/ui/index-grid.tsx')).toContain('rounded-rule-top')
    expect(read('src/components/ui/page-header.tsx')).toContain('rounded-[var(--radius-full)]')
  })

  it('More 按钮使用全局中圆角，不改变共用按钮尺寸', () => {
    expect(css).toMatch(/\.home-more__entry\s*\{\s*border-radius:\s*var\(--radius-md\)/)
    expect(read('src/design-system/styles/controls.css')).toContain('.folio-btn--secondary')
  })

  it('阅读页短线与进度环使用全局圆角', () => {
    const article = read('src/app/posts/[category]/[slug]/page.tsx')
    expect(article).toContain('h-px w-5 rounded-[var(--radius-full)]')
    expect(article.match(/h-px w-10 rounded-\[var\(--radius-full\)\]/g)).toHaveLength(2)
    // 竖向进度条已由「回到顶部」的进度环顶替：环用 stroke-linecap 圆角，
    // 不再有 w-px 的线性条
    const progress = read('src/components/ui/reading-progress.tsx')
    expect(progress).toContain('strokeLinecap="round"')
    expect(progress).not.toContain('w-px overflow-hidden')
  })
})
