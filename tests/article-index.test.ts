import { beforeEach, describe, expect, it, vi } from 'vitest'

const requestMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/client/http', () => ({ requestV2: requestMock }))

import { listArticleIndex } from '@/lib/api/repositories/posts'

function mockPosts(pinnedCount: number, regularCount: number) {
  const rows = Array.from({ length: pinnedCount + regularCount }, (_, index) => ({
    id: String(index),
    title: `Post ${index}`,
    slug: `post-${index}`,
    created_at: new Date(Date.UTC(2026, 0, 1) - index * 86400000).toISOString(),
    pin_at: index < pinnedCount ? '2026-01-01T00:00:00.000Z' : null,
  }))
  requestMock.mockImplementation(async (_path, options) => {
    const { page, size } = options.query
    return {
      data: rows.slice((page - 1) * size, page * size),
      pagination: {
        current_page: page,
        size,
        total: rows.length,
        total_page: Math.max(1, Math.ceil(rows.length / size)),
        has_next_page: page * size < rows.length,
        has_prev_page: page > 1,
      },
    }
  })
}

beforeEach(() => {
  requestMock.mockReset()
})

describe('文章索引置顶与分页', () => {
  it('置顶文章独立于普通列表，普通文章跨页保持顺序且不重复', async () => {
    mockPosts(2, 21)
    const first = await listArticleIndex({ page: 1, size: 10, lang: 'en' })
    const second = await listArticleIndex({ page: 2, size: 10, lang: 'en' })
    expect(first.pinned.map((item) => item.id)).toEqual(['0', '1'])
    expect(first.result.items.map((item) => item.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 2)),
    )
    expect(second.result.items.map((item) => item.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 12)),
    )
    expect(first.total).toBe(23)
    expect(first.result.pagination).toMatchObject({ total: 21, totalPages: 3, hasNext: true })
    expect(requestMock.mock.calls[0][1].query).toMatchObject({ lang: 'en', truncate: 310 })
  })

  it('置顶或普通列表跨过后端批次边界时不漏文章', async () => {
    mockPosts(53, 60)
    const first = await listArticleIndex({ page: 1, size: 10 })
    const fifth = await listArticleIndex({ page: 5, size: 10 })
    expect(first.pinned).toHaveLength(53)
    expect(first.result.items.map((item) => item.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 53)),
    )
    expect(fifth.result.items.map((item) => item.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 93)),
    )
  })

  it('没有置顶、全部置顶与超出页码都保留正确语义', async () => {
    mockPosts(0, 3)
    expect((await listArticleIndex()).result.items).toHaveLength(3)
    mockPosts(3, 0)
    const allPinned = await listArticleIndex()
    expect(allPinned.pinned).toHaveLength(3)
    expect(allPinned.result.items).toEqual([])
    expect(allPinned.result.pagination.totalPages).toBe(1)
    mockPosts(1, 3)
    const outOfRange = await listArticleIndex({ page: 3, size: 2 })
    expect(outOfRange.result.items).toEqual([])
    expect(outOfRange.result.pagination).toMatchObject({ page: 3, hasPrev: true, hasNext: false })
  })
})
