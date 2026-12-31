// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const requestV2 = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/client/http', () => ({ requestV2, postV2: vi.fn() }))

import { getQuickNav, getPrimaryNav } from '@/core/navigation'
import { resetLikeStates } from '@/features/interactions/use-like'
import { ThinkingActions } from '@/features/thinking/components/thinking-actions'
import { adaptThinking } from '@/lib/api/adapters/thinking'
import { isNotFound } from '@/lib/api/errors'
import { getThinking, likeThinking, listThinking } from '@/lib/api/repositories/thinking'

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  content: '一条思考',
  created_at: '2026-12-30T03:22:00.000Z',
  ...extra,
})

beforeEach(() => {
  requestV2.mockReset()
  resetLikeStates()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('思考：数据层', () => {
  it('多取一条判断还有没有更早的，游标是本页最后一条', async () => {
    requestV2.mockResolvedValueOnce({ data: [row('3'), row('2'), row('1')] })
    const page = await listThinking({ size: 2 })
    expect(requestV2.mock.calls[0]?.[1].query.size).toBe(3)
    expect(page.items.map((item) => item.id)).toEqual(['3', '2'])
    expect(page.nextCursor).toBe('2')
  })

  it('刚好取满时不给下一页', async () => {
    requestV2.mockResolvedValueOnce({ data: [row('2'), row('1')] })
    expect((await listThinking({ size: 2 })).nextCursor).toBeNull()
  })

  it('core 对不存在的 id 返回 200 + null，转成 NotFoundError', async () => {
    requestV2.mockResolvedValueOnce(null)
    const error = await getThinking('1').catch((reason: unknown) => reason)
    expect(isNotFound(error)).toBe(true)
  })

  it('关联内容只收站内根相对路径', () => {
    const ref = (url: string | null) =>
      adaptThinking(row('1', { ref: { id: '9', type: 'post', title: '标题', url } }) as never).ref
    expect(ref('/posts/a/b')).toEqual({ title: '标题', href: '/posts/a/b' })
    expect(ref('//evil.example')).toBeNull()
    expect(ref('https://evil.example')).toBeNull()
    expect(ref(null)).toBeNull()
  })
})

describe('思考：喜欢只加不减', () => {
  it('第一次记上就结束', async () => {
    requestV2.mockResolvedValueOnce({ code: 1 })
    expect(await likeThinking('1')).toBe(true)
    expect(requestV2).toHaveBeenCalledTimes(1)
  })

  it('同一出口 IP 的第二位读者会触发取消：立刻补回，且不谎称 +1', async () => {
    requestV2.mockResolvedValueOnce({ code: -1 }).mockResolvedValueOnce({ code: 1 })
    expect(await likeThinking('1')).toBe(false)
    expect(requestV2).toHaveBeenCalledTimes(2)
  })
})

describe('思考：操作行', () => {
  const emptyPage = { items: [], total: 0, page: 1, totalPages: 1, hasNext: false }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

  function mount(props: Partial<Parameters<typeof ThinkingActions>[0]> = {}) {
    return render(
      <ThinkingActions
        id="42"
        likes={10}
        likeEnabled
        commentCount={2}
        comments={{ allowGuest: true, timeZone: 'Asia/Shanghai' }}
        {...props}
      />,
    )
  }

  it('评论入口是真链接，点击后原地展开而不跳转', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(emptyPage)))
    mount()
    const link = screen.getByRole('link', { name: '评论，2 条' })
    expect(link.getAttribute('href')).toBe('/thinking/42')
    expect(link.getAttribute('aria-expanded')).toBe('false')

    // fireEvent 返回 false = 默认行为被拦下
    expect(fireEvent.click(link)).toBe(false)
    await waitFor(() => expect(link.getAttribute('aria-expanded')).toBe('true'))
    expect(screen.getByRole('region', { name: '评论' })).toBeTruthy()
    // 同页可展开多份，不能输出固定 id
    expect(document.getElementById('comments-heading')).toBeNull()
  })

  it('取数失败时不展开空槽', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 502)))
    mount()
    const link = screen.getByRole('link', { name: '评论，2 条' })
    fireEvent.click(link)
    await waitFor(() => expect(link.getAttribute('aria-busy')).toBeNull())
    expect(link.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('.expand-slot')).toBeNull()
  })

  it.each([
    [true, '喜欢，11 次'],
    [false, '喜欢，10 次'],
  ])('后端 counted=%s 时计数显示为 %s', async (counted, name) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 'ok', counted })))
    mount()
    fireEvent.click(screen.getByRole('button', { name: '喜欢，10 次' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true'),
    )
  })

  it('不开放评论时没有评论入口', () => {
    mount({ comments: null })
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('思考：入口由站点主人配置', () => {
  it('不在内置导航里', () => {
    expect(getPrimaryNav().map((item) => item.href)).not.toContain('/thinking')
  })

  it('写进 nav.more.subMenu 后出现在「更多」，并参与当前页高亮', () => {
    const more = getQuickNav(getPrimaryNav(), [{ href: '/thinking', label: '思考' }]).find(
      (item) => item.href === '/more',
    )
    expect(more?.branch?.items.map((item) => item.href)).toEqual(['/thinking'])
    expect(more?.matchPrefixes).toEqual(['/thinking'])
  })
})
