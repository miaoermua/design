import type { ReactNode } from 'react'
import { Container } from '@/components/ui/container'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { cn } from '@/lib/utils/cn'

/**
 * 加载骨架的基础件。
 *
 * 用法约定：
 *   - 外壳（页头、栅格、卡片、分隔线）直接复用真实页面的组件与类名，只把数据换成占位条；
 *   - 事先知道的文案（列表页标题、眉题）渲染真字，内容到达时标题一动不动；
 *   - 占位条放进与真实文字相同的字号类里，高度由行高给出，不写死像素。
 *
 * ## 哪些路由能挂 `loading.tsx`
 *
 * `loading.tsx` 是一条 Suspense 边界：骨架一旦发出，响应头就以 200 定下来，之后再
 * `notFound()` / `redirect()` 都改不了状态码（软 404、`<meta refresh>`）。它还会**向下
 * 罩住所有子路由**，`posts/loading.tsx` 会让文章详情也变成软 404。因此：
 *   - 列表页有子路由时放进 `(index)` 路由组，骨架只罩列表自己；
 *   - 模块守卫、「分类 / 专栏是否存在」写在同段的 `layout.tsx`，它在边界之外，404 才是真的；
 *   - 文章、日记、独立页详情与纯重定向路由（`/notes`、`/archives`）不挂。
 * `tests/page-loading.test.tsx` 按目录树守这几条。
 */
interface SkeletonPageProps {
  children: ReactNode
  /** 与真实页面同一个 Container 宽度 */
  width?: 'wide' | 'list'
  className?: string
}

export async function SkeletonPage({ children, width, className }: SkeletonPageProps) {
  const locale = await getLocale()

  return (
    <Container width={width} className={className}>
      <p role="status" className="sr-only">
        {t(locale, 'state.loading')}
      </p>
      <div aria-busy="true">{children}</div>
    </Container>
  )
}

/** 一行文字的占位：高度等于所在字号类的行高 */
export function SkeletonText({ width, className }: { width: string; className?: string }) {
  return <span aria-hidden="true" className={cn('skeleton-text', className)} style={{ width }} />
}

/** 图片、头像、胶囊等色块的占位：尺寸由 className 给 */
export function SkeletonBlock({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('skeleton-block', className)} />
}
