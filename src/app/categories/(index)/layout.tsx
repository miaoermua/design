import type { ReactNode } from 'react'
import { requireFeature } from '@/core/registry/guard'

/** 守卫放在 `loading.tsx` 的边界之外：写在页面里只能得到 200 的软 404（见 ui/skeleton.tsx） */
export default function CategoriesIndexLayout({ children }: { children: ReactNode }) {
  requireFeature('taxonomy')
  return children
}
