import { describe, expect, it } from 'vitest'
import type { EnrichmentResult } from '@/lib/content/link-card'
import { linkCardVariant, pickEnrichment } from '@/lib/content/link-card'
import { renderMarkdown } from '@/lib/content/markdown'

const REPO_URL = 'https://github.com/mx-space/core'

function enrichmentsOf(...entries: EnrichmentResult[]): ReadonlyMap<string, EnrichmentResult> {
  return new Map(entries.map((entry) => [entry.url, entry]))
}

const repo: EnrichmentResult = {
  title: 'mx-space/core',
  description: 'Mix Space 核心服务',
  url: REPO_URL,
  category: 'github',
  subtype: 'repo',
  thumbnailImage: { url: 'https://a.test/avatar.png', alt: 'mx-space' },
  attributes: [
    { key: 'stars', value: 1284, label: 'Stars' },
    { key: 'forks', value: 87, label: 'Forks' },
    { key: 'language', value: 'TypeScript', label: 'Language' },
    { key: 'license', value: 'AGPL-3.0', label: 'License' },
  ],
}

describe('链接卡片：触发判定', () => {
  it('独占一段的裸链接 + 有数据 -> 出卡片', async () => {
    const { html } = await renderMarkdown(REPO_URL, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).toContain('class="md-link-card"')
    expect(html).toContain('href="https://github.com/mx-space/core"')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('mx-space')
  })

  it('段落里只有一条链接（带文字也算）-> 出卡片，与 Shiro / core 同判据', async () => {
    const { html } = await renderMarkdown(`[看这里](${REPO_URL})`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).toContain('md-link-card')
  })

  it('句中的裸链接不出卡片', async () => {
    const { html } = await renderMarkdown(`前一句。${REPO_URL} 后一句。`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).not.toContain('md-link-card')
  })

  it('有数据但段落里还有第二段内容时不出卡片', async () => {
    const { html } = await renderMarkdown(`${REPO_URL}\n第二行文字`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).not.toContain('md-link-card')
  })

  it('开了卡片但这条没解析出来 -> 占位卡，并在卡里写明失败（不弹 toast）', async () => {
    // 表里另有一条数据，代表本站确实开了 enrichment
    const { html } = await renderMarkdown(REPO_URL, undefined, {
      enrichments: enrichmentsOf({ ...repo, url: 'https://github.com/other/repo' }),
    })

    expect(html).toContain('md-link-card md-link-card--missing')
    expect(html).toContain(`href="${REPO_URL}"`)
    expect(html).toContain('md-link-card__notice')
    expect(html).toContain('API 存在问题稍后打开也许就能够看到呢～')
    // 骨架条是占位形状，不是加载动画；也不该出现 toast 容器
    expect(html).toContain('md-link-card__skeleton-bar')
    expect(html).not.toContain('sonner')
  })

  it('整张表是空的（本站没开卡片）-> 保持普通链接，不整篇报错', async () => {
    const withEmpty = await renderMarkdown(REPO_URL, undefined, { enrichments: new Map() })
    const without = await renderMarkdown(REPO_URL)

    expect(withEmpty.html).not.toContain('md-link-card')
    expect(withEmpty.html).toContain(
      `<a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">`,
    )
    expect(withEmpty.html).toBe(without.html)
  })

  it('空表与不传渲染结果一致', async () => {
    const withEmpty = await renderMarkdown(REPO_URL, undefined, { enrichments: new Map() })
    const without = await renderMarkdown(REPO_URL)

    expect(withEmpty.html).toBe(without.html)
  })

  it('危险协议不产出卡片', async () => {
    const { html } = await renderMarkdown('javascript:alert(1)', undefined, {
      enrichments: new Map([['javascript:alert(1)', { ...repo, url: 'javascript:alert(1)' }]]),
    })

    expect(html).not.toContain('md-link-card')
  })
})

describe('链接卡片：版式分层', () => {
  it('self 走默认档：同样是有边框的标准卡，没图就不出图位', async () => {
    const post: EnrichmentResult = {
      title: '链接卡片：让独占一段的裸链接长出骨架',
      url: 'https://example.com/posts/2026/link-card',
      category: 'self',
      subtype: 'post',
      description: '站内相关阅读也是一张卡',
    }

    const { html } = await renderMarkdown('https://example.com/posts/2026/link-card', undefined, {
      enrichments: enrichmentsOf(post),
    })

    expect(html).toContain('class="md-link-card"')
    expect(html).toContain('md-link-card__desc')
    expect(html).not.toContain('md-link-card__thumb')
  })

  it('poster 变体：竖图 + 摘要', async () => {
    const movie: EnrichmentResult = {
      title: '沙丘 2',
      description: '2024',
      url: 'https://www.themoviedb.org/movie/693134-dune-part-two',
      category: 'media',
      subtype: 'movie',
      previewImage: { url: 'https://a.test/poster.webp', alt: '海报' },
      attributes: [{ key: 'rating', value: 8.2, label: 'Rating' }],
    }

    const { html } = await renderMarkdown(movie.url, undefined, {
      enrichments: enrichmentsOf(movie),
    })

    expect(html).toContain('md-link-card--poster')
    expect(html).toContain('md-link-card__thumb')
    expect(html).toContain('md-link-card__desc')
    /* 属性行不渲染：卡片只有标题 + 摘要 + 图，与 Kami / Shiro 一致 */
  })

  it('卡片只有标题 + 摘要 + 图：不渲染 kicker / 属性行', async () => {
    const { html } = await renderMarkdown(REPO_URL, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).toContain('md-link-card__title')
    expect(html).toContain('md-link-card__desc')
    expect(html).toContain('md-link-card__thumb')
    expect(html).not.toContain('md-link-card__kind')
    expect(html).not.toContain('md-link-card__stat')
  })
})

describe('链接卡片：数据整形', () => {
  it('键按原文命中；尾斜杠差异也能兜底命中', () => {
    const map = enrichmentsOf(repo)
    expect(pickEnrichment(map, REPO_URL)).toBe(repo)
    expect(pickEnrichment(map, `${REPO_URL}/`)).toBe(repo)
    expect(pickEnrichment(map, 'https://github.com/other/repo')).toBeUndefined()
    expect(pickEnrichment(undefined, REPO_URL)).toBeUndefined()
  })

  it('变体映射：self / 影音书 poster / 其余默认', () => {
    expect(linkCardVariant({ title: 't', url: 'u', category: 'self' })).toBe('default')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'tv' })).toBe(
      'poster',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'book' })).toBe('poster')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'music' })).toBe('poster')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'repo' })).toBe(
      'default',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'academic' })).toBe('default')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'web' })).toBe('default')
  })
})

describe('链接卡片：脚注引用处（对齐 Kami）', () => {
  it('正文引用了一条「整条就是链接」的脚注 -> 卡片出现在引用段之后', async () => {
    const { html } = await renderMarkdown(
      `稳定版：v25.8 ^[见 1][^1]\n\n[^1]: ${REPO_URL}`,
      undefined,
      {
        enrichments: enrichmentsOf(repo),
      },
    )

    const para = html.indexOf('<p>稳定版')
    const card = html.indexOf('md-link-card')
    const footnotes = html.indexOf('footnotes__list')

    expect(para).toBeGreaterThanOrEqual(0)
    expect(card).toBeGreaterThan(para)
    // 卡片在正文里，不在文末脚注列表里
    expect(card).toBeLessThan(footnotes)
  })

  it('脚注里那条链接本身不出卡（列表保持链接）', async () => {
    const { html } = await renderMarkdown(`正文[^1]。\n\n[^1]: ${REPO_URL}`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    const list = html.slice(html.indexOf('footnotes__list'))
    expect(list).not.toContain('md-link-card')
  })

  it('定义不是「整条一条链接」时不出卡', async () => {
    const { html } = await renderMarkdown(`正文[^1]。\n\n[^1]: 参考 ${REPO_URL} 一文`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).not.toContain('md-link-card')
  })
})
