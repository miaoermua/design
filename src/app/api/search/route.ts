import { NextResponse } from 'next/server'
import { searchArticles } from '@/lib/api'
import { toContentLang } from '@/lib/i18n/config'
import { getLocale } from '@/lib/i18n/server'

/**
 * GET /api/search?q=&page= —— 搜索面板的数据源
 *
 * 这一层存在的唯一理由是**复用**：搜索面板在客户端，不能直接调服务端的
 * repositories；而它又必须走与全站搜索完全相同的接口、adapter 与语言参数。
 * 所以这里只做转接，不新增任何检索逻辑。
 *
 * 分页：搜索已经收敛到面板（不再有独立的 `/search` 页面），因此面板必须能
 * 翻完整个结果集，而不只是预览前几条。`page` 由面板的「加载更多」递增，
 * `hasNext` 直接取上游分页结论——不在这里另算「还有没有下一页」。
 *
 * 不缓存（revalidate: 0 在 repository 里）：搜索词是动态的，
 * 缓存只会让用户看到上一秒的结果。
 */
export const dynamic = 'force-dynamic'

/** 每页条数：面板宽度下 10 条约一屏，再多需要滚动两屏才看完 */
const PAGE_SIZE = 10

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const keyword = (searchParams.get('q') ?? '').trim()
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  if (!keyword) {
    return NextResponse.json({ hits: [], total: 0, hasNext: false })
  }

  const locale = await getLocale()

  try {
    const result = await searchArticles(keyword, {
      page,
      size: PAGE_SIZE,
      lang: toContentLang(locale),
    })

    return NextResponse.json({
      hits: result.items,
      total: result.pagination.total,
      hasNext: result.pagination.hasNext,
    })
  } catch {
    // 面板只需要知道「失败了」，不需要堆栈；状态码交给客户端展示
    return NextResponse.json({ hits: [], total: 0, hasNext: false, failed: true }, { status: 200 })
  }
}
