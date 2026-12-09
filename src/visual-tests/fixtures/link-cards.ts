import type { EnrichmentResult } from '@/lib/content/link-card'

/**
 * 视觉验收用的假 enrichment 数据。
 *
 * 只有样张页会传它，生产页面传的是 core 的 `meta.enrichments`（原样）。
 * 图片地址刻意用 `a.test`（与其他样张一致）：样张要能离线跑，
 * 破图时正好检验 `.md-link-card__thumb` 的占位底色与固定尺寸。
 *
 * 键必须与 `markdown-full.md` 里那条 URL **逐字符相同** —— 这正是 core 的契约。
 */
export const VISUAL_TEST_ENRICHMENTS: ReadonlyMap<string, EnrichmentResult> = new Map<
  string,
  EnrichmentResult
>([
  [
    'https://github.com/mx-space/core',
    {
      title: 'mx-space/core',
      description:
        'Mix Space 的核心服务：内容 API、后台管理、第三方链接解析与数据层，NestJS + Postgres。',
      url: 'https://github.com/mx-space/core',
      category: 'github',
      subtype: 'repo',
      thumbnailImage: { url: 'https://a.test/avatar.png', alt: 'mx-space' },
      attributes: [
        { key: 'stars', value: 1284, label: 'Stars' },
        { key: 'forks', value: 87, label: 'Forks' },
        { key: 'language', value: 'TypeScript', label: 'Language' },
        { key: 'license', value: 'AGPL-3.0', label: 'License' },
      ],
    },
  ],
  [
    'https://github.com/mx-space/core/issues/2689',
    {
      title: 'feat: enrichment module — third-party URL resolver',
      description: '把前端 13 个 link-card 插件收进 core：token 集中管理、元数据落库、多前端复用。',
      url: 'https://github.com/mx-space/core/issues/2689',
      category: 'github',
      subtype: 'issue',
      attributes: [
        { key: 'repo', value: 'mx-space/core', label: 'Repo' },
        { key: 'number', value: 2689, label: 'Number' },
        { key: 'state', value: 'closed', label: 'State' },
        { key: 'comments', value: 12, label: 'Comments' },
      ],
    },
  ],
  [
    'https://example.com/posts/2026/link-card',
    {
      title: '链接卡片：让独占一段的裸链接长出骨架',
      url: 'https://example.com/posts/2026/link-card',
      category: 'self',
      subtype: 'post',
    },
  ],
  [
    'https://www.themoviedb.org/movie/693134-dune-part-two',
    {
      title: '沙丘 2',
      description: 'Denis Villeneuve · 2024',
      url: 'https://www.themoviedb.org/movie/693134-dune-part-two',
      category: 'media',
      subtype: 'movie',
      previewImage: { url: 'https://a.test/poster.webp', alt: '沙丘 2 海报' },
      attributes: [
        { key: 'rating', value: 8.2, label: 'Rating' },
        { key: 'votes', value: 5432, label: 'Votes' },
      ],
    },
  ],
  [
    'https://arxiv.org/abs/2405.00001',
    {
      title: 'A Survey of Link Preview Systems',
      description: '对 OG / oEmbed / 站点专属 provider 三类取数路径的横向比较。',
      url: 'https://arxiv.org/abs/2405.00001',
      category: 'academic',
      subtype: 'paper',
      attributes: [{ key: 'author', value: 'Innei et al.', label: 'Author' }],
    },
  ],
])
