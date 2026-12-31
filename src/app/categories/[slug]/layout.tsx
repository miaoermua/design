import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { requireFeature } from '@/core/registry/guard'
import { getCategoryBySlug } from '@/lib/api'
import { decodeParam } from '@/lib/utils/decode-param'

/**
 * 守卫与「分类是否存在」都在 `loading.tsx` 的边界之外判断，404 才是真状态码
 * （见 ui/skeleton.tsx）。分类列表有数据缓存，这里不会比页面多发请求。
 */
export default async function CategoryLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ slug: string }>
}) {
  requireFeature('taxonomy')
  const { slug } = await params
  if (!(await getCategoryBySlug(decodeParam(slug)))) notFound()
  return children
}
