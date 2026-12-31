// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { relativeToRoot, SRC, walk } from './helpers/design-tokens'

vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'zh-CN' }))

import { SkeletonBlock, SkeletonPage, SkeletonText } from '@/components/ui/skeleton'

afterEach(cleanup)

const APP = join(SRC, 'app')
const files = walk(APP)
const loadings = files.filter((file) => /[\\/]loading\.tsx$/.test(file))
const pages = files.filter((file) => /[\\/]page\.tsx$/.test(file))
const read = (file: string) => readFileSync(file, 'utf8')

/** 从 dir 逐级向上到 src/app（含两端） */
function ancestors(dir: string): string[] {
  const chain = [dir]
  while (dir !== APP) {
    dir = dirname(dir)
    chain.push(dir)
  }
  return chain
}

/** 边界之外（同段或更上层）的 layout 源码 */
function layoutsAbove(dir: string): string {
  return ancestors(dir)
    .map((segment) => join(segment, 'layout.tsx'))
    .filter((file) => dirname(file) !== APP && existsSync(file))
    .map(read)
    .join('\n')
}

/**
 * 状态码契约。
 *
 * `loading.tsx` 是 Suspense 边界：骨架发出后响应头已经是 200，边界**里面**再
 * `notFound()` / `redirect()` 只能得到软 404 与 `<meta refresh>`。它还会向下罩住
 * 所有子路由——只检查「详情目录里有没有 loading.tsx」查不出来，`posts/loading.tsx`
 * 就是这样让全部文章详情变成软 404 的。所以这里按目录树判断。
 */
describe('loading.tsx 不改变状态码', () => {
  it('每个 loading.tsx 只罩住自己那一页', () => {
    const covered: string[] = []
    for (const loading of loadings) {
      const dir = dirname(loading)
      for (const page of pages) {
        if (dirname(page) !== dir && ancestors(dirname(page)).includes(dir)) {
          covered.push(`${relativeToRoot(loading)} → ${relativeToRoot(page)}`)
        }
      }
    }
    expect(covered, `骨架罩住了子路由，改放 (index) 路由组:\n${covered.join('\n')}`).toEqual([])
  })

  it('页面的模块守卫在边界之外也有一份，且是同一个 key', () => {
    const missing: string[] = []
    for (const loading of loadings) {
      const dir = dirname(loading)
      const guard = read(join(dir, 'page.tsx')).match(/requireFeature\('[a-zA-Z]+'\)/)?.[0]
      if (guard && !layoutsAbove(dir).includes(guard)) {
        missing.push(`${relativeToRoot(dir)}：layout.tsx 缺 ${guard}`)
      }
    }
    expect(missing, missing.join('\n')).toEqual([])
  })

  it('会 notFound() 的页面，存在性检查写在 layout 里', () => {
    const missing = loadings
      .map(dirname)
      .filter((dir) => /\bnotFound\(\)/.test(read(join(dir, 'page.tsx'))))
      .filter((dir) => !/\bnotFound\(\)/.test(layoutsAbove(dir)))
      .map((dir) => relativeToRoot(dir))
    expect(missing, `以下页面会退化成软 404:\n${missing.join('\n')}`).toEqual([])
  })

  it('纯重定向页面不在任何 loading.tsx 之下', () => {
    const wrapped = pages
      .filter((page) => /\b(?:permanentRedirect|redirect)\(/.test(read(page)))
      .filter((page) =>
        ancestors(dirname(page)).some((dir) => existsSync(join(dir, 'loading.tsx'))),
      )
      .map((page) => relativeToRoot(page))
    expect(wrapped).toEqual([])
  })
})

describe('列表页都有骨架', () => {
  it.each([
    'posts/(index)',
    'notes/list',
    'notes/series/[slug]',
    'tags/(index)',
    'tags/[tag]',
    'categories/(index)',
    'categories/[slug]',
    'explore',
    'friends',
    'projects',
    'says',
    'thinking/(index)',
  ])('%s', (dir) => {
    expect(existsSync(join(APP, dir, 'loading.tsx'))).toBe(true)
  })
})

describe('骨架与页面共用外壳', () => {
  it('Container 宽度与页面一致', () => {
    const width = (source: string, tag: string) =>
      source.match(new RegExp(`<${tag}[^>]*?width="([a-z-]+)"`))?.[1] ?? 'wide'
    for (const loading of loadings) {
      const page = read(join(dirname(loading), 'page.tsx'))
      expect(width(read(loading), 'SkeletonPage'), relativeToRoot(loading)).toBe(
        width(page, 'Container'),
      )
    }
  })

  it('页头用同一个组件', () => {
    for (const loading of loadings) {
      const page = read(join(dirname(loading), 'page.tsx'))
      const header = page.match(/<(IndexPageHeader|PageHeader)\b/)?.[1]
      if (header) expect(read(loading), relativeToRoot(loading)).toContain(`<${header}`)
    }
  })
})

describe('骨架基础件', () => {
  it('SkeletonPage 标记忙碌状态并给出读屏文案', async () => {
    const { container, getByRole } = render(await SkeletonPage({ children: null }))
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(getByRole('status').textContent?.trim().length).toBeGreaterThan(0)
  })

  it('占位条对读屏隐藏', () => {
    const { container } = render(
      <>
        <SkeletonText width="50%" />
        <SkeletonBlock />
      </>,
    )
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2)
  })

  it('占位条高度来自行高，减弱动效时不播动画', () => {
    const css = read(join(SRC, 'design-system/styles/skeleton.css'))
    expect(css).toMatch(/\.skeleton-text \{[^}]*height: 1lh/)
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*?animation: none/)
  })
})

describe('页面入场动画', () => {
  const css = read(join(SRC, 'design-system/styles/motion.css'))

  it('嵌套 template 只播最内层，结束后不留 transform', () => {
    expect(css).toMatch(/\.page-enter:has\(\.page-enter\) \{\s*animation: none/)
    const rule = css.match(/\.page-enter \{[^}]*\}/)?.[0] ?? ''
    expect(rule).toContain('backwards')
    expect(rule).not.toContain('both')
  })

  it('用到的 motion-delay-* 都有定义', () => {
    const used = new Set(
      walk(SRC)
        .filter((file) => /\.tsx$/.test(file))
        .flatMap((file) => read(file).match(/\bmotion-delay-\d+\b/g) ?? []),
    )
    expect(used.size).toBeGreaterThan(0)
    for (const name of used) expect(css, `${name} 没有定义`).toContain(`.${name} {`)
  })
})
