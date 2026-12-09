import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Metadata } from 'next'
import { Container } from '@/components/ui/container'
import { Prose } from '@/components/ui/prose'
import { Toc } from '@/components/ui/toc'
import { renderMarkdown } from '@/lib/content/markdown'
import { VISUAL_TEST_ENRICHMENTS } from '@/visual-tests/fixtures/link-cards'

/**
 * Phase 4D 视觉验收专用页面。
 *
 * 作用：把 `src/visual-tests/fixtures/markdown-full.md` 交给真实的 Markdown 渲染管线，
 * 套上与文章详情页相同的版心 / 纸面 / 目录结构，用于按固定视口与主题截图。
 *
 * 边界：
 *   - 只读仓库内的样张文件，不读 API、不读用户内容；
 *   - 不新增任何样式、Token 或组件，排版全部来自现有 `.prose` 与 `reading-sheet`；
 *   - 页面标了 noindex，也没有入口链接；移除本目录即可完全撤销本页面。
 */

/**
 * 样张在**请求时**读盘。
 *
 * 放到模块顶层会踩一个坑：它不在任何 import 图里，改 `markdown-full.md`
 * 既不触发 HMR 也不会重建页面模块，Dev Server 会一直吐改之前的渲染结果
 * （改样式时以为没生效，其实改的是数据）。这个页面只在验收时访问，读盘成本可忽略。
 */
function readFixture(): string {
  return readFileSync(join(process.cwd(), 'src/visual-tests/fixtures/markdown-full.md'), 'utf8')
}

export const metadata: Metadata = {
  title: 'Markdown 视觉验收样张',
  description: 'Phase 4D 视觉验收专用样张，覆盖 Folio 支持的全部 Markdown 扩展。',
  robots: { index: false, follow: false },
}

export default async function MarkdownVisualTestsPage() {
  // 链接卡片要有数据才长出来；样张用固定的假 enrichment，生产由 core 的
  // `meta.enrichments` 提供（同一个入参形状）
  const rendered = await renderMarkdown(readFixture(), undefined, {
    enrichments: VISUAL_TEST_ENRICHMENTS,
  })

  return (
    <Container>
      <article id="visual-tests-markdown" className="pb-[var(--spacing-section)]">
        <div className="mx-auto grid max-w-[calc(var(--measure-post)+var(--pad-paper-inline)+var(--pad-paper-inline))] gap-12 xl:max-w-[calc(var(--shell-post)+var(--pad-paper-inline)+var(--pad-paper-inline))] xl:grid-cols-[minmax(0,calc(var(--measure-post)+var(--pad-paper-inline)+var(--pad-paper-inline)))_var(--rail-toc)] xl:gap-x-[var(--gap-rail)]">
          <div className="reading-sheet mx-auto w-full max-w-[calc(var(--measure-post)+var(--pad-paper-inline)+var(--pad-paper-inline))] min-w-0">
            <header className="pt-10 sm:pt-0">
              <p className="meta">Phase 4D · VISUAL FIXTURE</p>
              <h1 className="text-headline mt-5 font-sans text-[var(--text-heading)]">
                Markdown 视觉验收样张
              </h1>
              <p className="text-lead mt-4 font-sans text-[var(--text-secondary)] sm:mt-5">
                覆盖 Folio 实际支持的全部 Markdown
                扩展。正文按「喵二」博客的题材重写过，仍是演示样张而不是站上文章，仅用于截图比对。
              </p>
              <p className="meta rounded-rule-top mt-7 flex flex-wrap items-center gap-x-1 border-t border-dashed border-[var(--edge)] pt-4">
                <span>来源 src/visual-tests/fixtures/markdown-full.md</span>
                <span className="meta-sep">{rendered.toc.length} 个目录项</span>
              </p>
            </header>

            <div className="mt-10 sm:mt-12">
              <Prose html={rendered.html} />
            </div>
          </div>

          <aside className="hidden xl:block">
            <p className="meta mb-2 text-[var(--text-secondary)]">目录</p>
            <Toc items={rendered.toc} />
          </aside>
        </div>
      </article>
    </Container>
  )
}
