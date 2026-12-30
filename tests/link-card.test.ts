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

    expect(html).toContain('class="md-link-card md-link-card--github"')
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
    // 退化成普通文字链接：带 md-link 语义类（装饰白名单，0.8 定案）
    expect(withEmpty.html).toMatch(
      new RegExp(`<a\\b[^>]*class="md-link link-grow"[^>]*href="${REPO_URL}"[^>]*target="_blank"`),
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

  // 上游给 self 的通用 attributes 会被填成 `Type: Post`，Shiro 的 self 插件
  // 只有 title / desc / image / color 四项，所以站内不渲染属性行。
  it('self 档不渲染属性行（对齐 Shiro 的 self 插件：只有 title / desc / image / color）', async () => {
    const post: EnrichmentResult = {
      title: '链接卡片：让独占一段的裸链接长出骨架',
      url: 'https://example.com/posts/2026/link-card',
      category: 'self',
      subtype: 'post',
      description: '站内相关阅读也是一张卡',
      attributes: [{ key: 'Type', value: 'Post', label: 'Type' }],
    }

    const { html } = await renderMarkdown('https://example.com/posts/2026/link-card', undefined, {
      enrichments: enrichmentsOf(post),
    })

    expect(html).toContain('class="md-link-card"')
    expect(html).not.toContain('md-link-card__meta')
    expect(html).not.toContain('Type')
  })

  it('media 档：海报在左（2:3）、评分角标、年份与票数进脚注行', async () => {
    const movie: EnrichmentResult = {
      title: '沙丘 2',
      description: '一部关于沙漠与命运的史诗。',
      url: 'https://www.themoviedb.org/movie/693134-dune-part-two',
      category: 'media',
      subtype: 'movie',
      publishedAt: '2024-02-27',
      thumbnailImage: { url: 'https://a.test/poster.webp', alt: '海报', width: 500, height: 750 },
      attributes: [
        { key: 'rating', value: 8.24, label: 'Rating', format: 'rating' },
        { key: 'votes', value: 5432, label: 'Votes', format: 'number' },
        { key: 'genres', value: '科幻, 冒险', label: 'Genres', format: 'text' },
      ],
    }

    const { html } = await renderMarkdown(movie.url, undefined, {
      enrichments: enrichmentsOf(movie),
    })

    expect(html).toContain('class="md-link-card md-link-card--media"')
    expect(html).toContain('md-link-card__thumb md-link-card__thumb--poster')
    expect(html).toContain('i-mingcute-star-fill')
    expect(html).toContain('8.2')
    expect(html).toContain('<time datetime="2024-02-27">2024</time>')
    expect(html).toContain('科幻, 冒险')
    expect(html).toContain('5.4k 人评分')
    // 原始「标签 值」平铺不再出现
    expect(html).not.toContain('md-link-card__meta')
  })
})

describe('链接卡片：各 provider 的版式', () => {
  async function htmlFor(data: EnrichmentResult, locale?: 'en'): Promise<string> {
    const { html } = await renderMarkdown(data.url, locale, {
      enrichments: enrichmentsOf(data),
    })
    return html
  }

  it('github/repo：标题只留仓库名、星标角标、语言色点 + fork + license 进脚注行', async () => {
    const html = await htmlFor(repo)

    expect(html).toContain('class="md-link-card md-link-card--github"')
    expect(html).toContain('<span class="md-link-card__title">core</span>')
    expect(html).toContain('md-link-card__badge')
    expect(html).toContain('i-mingcute-star-line')
    expect(html).toContain('1.3k')
    expect(html).toContain('md-link-card__lang-dot md-link-card__lang-dot--typescript')
    expect(html).toContain('TypeScript')
    expect(html).toContain('i-mingcute-git-fork-line')
    expect(html).toContain('AGPL-3.0')
    // 读屏能听到数字是什么
    expect(html).toContain('<span class="sr-only">星标</span>')
    expect(html).not.toContain('md-link-card__meta')
    // GitHub 卡只用头像，不用 OG 大图
    expect(html).toContain('md-link-card__thumb"')
  })

  it('github/repo：不认识的语言只出中性色点；stars 为 0 不出角标', async () => {
    const html = await htmlFor({
      ...repo,
      attributes: [
        { key: 'stars', value: 0, label: 'Stars' },
        { key: 'language', value: 'Brainfuck', label: 'Language' },
      ],
    })

    // 清洗器不放行 aria-hidden；空 span 本来就不进读屏
    expect(html).toContain('<span class="md-link-card__lang-dot"></span>')
    expect(html).not.toContain('md-link-card__badge')
  })

  it('github/issue：状态图标挂标题前，信息行是 状态 · #编号 · 仓库，脚注行是作者 · 评论 · 日期', async () => {
    const html = await htmlFor({
      title: 'Windows 测试行为异常',
      description: '## 复现步骤\n1. …',
      url: 'https://github.com/mx-space/core/issues/2689',
      category: 'github',
      subtype: 'issue',
      publishedAt: '2026-09-25T02:24:25Z',
      attributes: [
        { key: 'repo', value: 'mx-space/core', label: 'Repository' },
        { key: 'number', value: 2689, label: 'Number' },
        { key: 'state', value: 'closed', label: 'State' },
        { key: 'comments', value: 12, label: 'Comments' },
        { key: 'author', value: 'Innei', label: 'Author' },
      ],
    })

    expect(html).toContain('i-mingcute-check-circle-line')
    expect(html).toContain('md-link-card__state md-link-card__state--closed')
    expect(html).toContain('md-link-card__info')
    // 状态字固定英文（GitHub 原词），中文界面也不翻译
    expect(html).toContain('>Closed<')
    expect(html).not.toContain('已关闭')
    expect(html).toContain('#2689')
    expect(html).toContain('mx-space/core')
    expect(html).toContain('<time datetime="2026-09-25">2026-09-25</time>')
    expect(html).toContain('Innei')
    // issue 正文（Markdown 源码）不进卡片
    expect(html).not.toContain('复现步骤')
  })

  it('github/pr：merged 优先于 state，出合并图标与 ±行数', async () => {
    const html = await htmlFor(
      {
        title: 'feat(v12): migrate backend',
        url: 'https://github.com/mx-space/core/pull/2659',
        category: 'github',
        subtype: 'pr',
        attributes: [
          { key: 'repo', value: 'mx-space/core', label: 'Repository' },
          { key: 'number', value: 2659, label: 'Number' },
          { key: 'state', value: 'closed', label: 'State' },
          { key: 'merged', value: true, label: 'Merged' },
          { key: 'additions', value: 49693, label: 'Additions' },
          { key: 'deletions', value: 26338, label: 'Deletions' },
        ],
      },
      'en',
    )

    expect(html).toContain('i-mingcute-git-merge-line')
    expect(html).toContain('md-link-card__state--merged')
    expect(html).toContain('>Merged<')
    expect(html).toContain('<span class="md-link-card__add">+49693</span>')
    expect(html).toContain('<span class="md-link-card__del">−26338</span>')
  })

  it('github/commit：仓库从链接路径兜底，短 sha 七位', async () => {
    const html = await htmlFor({
      title: 'fix: something',
      url: 'https://github.com/mx-space/core/commit/0123456789abcdef0123456789abcdef01234567',
      category: 'github',
      subtype: 'commit',
      attributes: [{ key: 'author', value: 'Innei', label: 'Author' }],
    })

    expect(html).toContain('i-mingcute-git-commit-line')
    expect(html).toContain('mx-space/core')
    expect(html).toContain('<span class="md-link-card__sha">0123456</span>')
  })

  it('web：脚注行是站点图标 + 站点名；Locale / Author 不再平铺；横版图走 16:9 图位', async () => {
    const html = await htmlFor({
      title: '1Panel 官网',
      description: '现代化的开源 Linux 服务器运维管理面板',
      url: 'https://1panel.cn/',
      category: 'web',
      subtype: 'website',
      icon: 'https://1panel.cn/favicon.png',
      thumbnailImage: { url: 'https://1panel.cn/og.png', width: 2237, height: 1377 },
      attributes: [
        { key: 'site', value: '1Panel', label: 'Site' },
        { key: 'locale', value: 'zh_CN', label: 'Locale' },
        { key: 'author', value: '某公司', label: 'Author' },
      ],
    })

    expect(html).toContain('class="md-link-card"')
    expect(html).toContain('<img class="md-link-card__favicon" src="https://1panel.cn/favicon.png"')
    expect(html).toContain('1Panel</span>')
    expect(html).not.toContain('zh_CN')
    expect(html).not.toContain('某公司')
    expect(html).toContain('md-link-card__thumb md-link-card__thumb--wide')
  })

  it('web：方图仍是方图；没有图标退回链接图标，站点名退回域名', async () => {
    const html = await htmlFor({
      title: "baiiylu's Blog",
      description: 'Cheems',
      url: 'https://www.example.com/posts/1',
      category: 'web',
      thumbnailImage: { url: 'https://www.example.com/logo.svg' },
    })

    expect(html).toContain('i-mingcute-link-line')
    expect(html).toContain('example.com</span>')
    expect(html).toContain('<img class="md-link-card__thumb" src=')
  })

  it('只有标题的网页：降级为紧凑卡，不出大空板', async () => {
    const html = await htmlFor({
      title: 'www.chiphell.com/forum.php',
      url: 'https://www.chiphell.com/forum.php?mod=viewthread&tid=1',
      category: 'web',
    })

    expect(html).toContain('class="md-link-card md-link-card--compact"')
    expect(html).toContain('chiphell.com')
    expect(html).not.toContain('md-link-card__desc')
    expect(html).not.toContain('md-link-card__thumb')
  })

  it('academic：arXiv 编号进脚注行', async () => {
    const html = await htmlFor({
      title: 'A Survey of Link Preview Systems',
      description: 'We survey…',
      url: 'https://arxiv.org/abs/2405.00001',
      category: 'academic',
      subtype: 'paper',
      attributes: [{ key: 'author', value: 'Innei et al.', label: 'Author' }],
    })

    expect(html).toContain('class="md-link-card md-link-card--academic"')
    expect(html).toContain('arXiv:2405.00001')
    expect(html).toContain('Innei et al.')
  })

  it('未知 provider：通用属性行最多四项，percent 补 %，label 缺失退回 key', async () => {
    const html = await htmlFor({
      title: 'metrics',
      url: 'https://example.com/metrics',
      category: 'unknown-provider',
      attributes: [
        { key: 'accuracy', value: 98.5, label: 'Accuracy', format: 'percent' },
        { key: 'rating', value: 4.5, label: 'Rating', format: 'rating' },
        { key: 'uptime', value: 99, label: 'Uptime', format: 'percent' },
        { key: 'flag', value: false },
        { key: 'overflow', value: 'never' },
      ],
    })

    expect(html.match(/md-link-card__meta-item/g)).toHaveLength(4)
    expect(html).toContain('98.5%')
    expect(html).not.toContain('4.5%')
    expect(html).toContain('99%')
    expect(html).toContain('>false<')
    expect(html).not.toContain('never')
    expect(html).toContain('>flag<')
  })

  it('上游数据一律转义：属性值、标题、站点名', async () => {
    const generic = await htmlFor({
      title: '<img src=x onerror=alert(1)>',
      url: 'https://example.com/xss',
      category: 'unknown-provider',
      attributes: [{ key: '<b>key</b>', value: '" onclick="alert(1)' }],
    })
    expect(generic).not.toContain('<img src=x')
    expect(generic).not.toContain('<b>key</b>')
    expect(generic).toContain('&lt;b&gt;key&lt;/b&gt;')
    expect(generic).not.toContain('onclick="alert(1)"')

    const repoXss = await htmlFor({
      ...repo,
      attributes: [
        { key: 'language', value: '<script>x</script>', label: 'Language' },
        { key: 'stars', value: '" onclick="alert(1)', label: 'Stars' },
      ],
    })
    expect(repoXss).not.toContain('<script>x')
    expect(repoXss).not.toContain('onclick="alert(1)"')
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

  it('变体映射只看 category + subtype，不看 URL', () => {
    expect(linkCardVariant({ title: 't', url: 'u', category: 'self' })).toBe('default')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'repo' })).toBe(
      'github',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'issue' })).toBe(
      'github',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'pr' })).toBe(
      'github',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'movie' })).toBe(
      'media',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'tv' })).toBe(
      'media',
    )
    // media 类一律走海报档（tmdb 的 movie / tv、bangumi 的 subject）；图书同档
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'subject' })).toBe(
      'media',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'book', subtype: 'book' })).toBe(
      'media',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'music', subtype: 'song' })).toBe(
      'default',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'academic', subtype: 'paper' })).toBe(
      'academic',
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
