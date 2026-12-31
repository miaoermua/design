import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { requireFeature } from '@/core/registry/guard'
import { getTopicBySlug } from '@/lib/api'

/**
 * 守卫与「专栏是否存在」都在 `loading.tsx` 的边界之外判断，404 才是真状态码
 * （见 ui/skeleton.tsx）。专栏列表有数据缓存，这里不会比页面多发请求。
 */
export default async function SeriesLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ slug: string }>
}) {
  requireFeature('diaries')
  const { slug } = await params
  if (!(await getTopicBySlug(slug))) notFound()
  return children
}
