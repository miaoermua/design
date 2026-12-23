import { describe, expect, it } from 'vitest'
import { renderSubscribeBody } from '@/lib/content/subscribe-body'

/**
 * 订阅正文的小号 markdown 渲染器
 *
 * 它比文章正文的管线更紧，因为这些 HTML 会直接进 `dangerouslySetInnerHTML`，
 * 来源是主题配置里的一段字符串。这里逐条钉住安全边界与渲染结果。
 */

describe('renderSubscribeBody：正常渲染', () => {
  it('段落、强调、行内代码、列表、引用都能渲染', () => {
    const html = renderSubscribeBody('第一段 **加粗** 和 `code`。\n\n- 一\n- 二\n\n> 引用', 'zh-CN')

    expect(html).toContain('<strong>加粗</strong>')
    expect(html).toContain('<code>code</code>')
    expect(html).toContain('<li>一</li>')
    expect(html).toContain('<blockquote>')
  })

  it('站外链接强制新窗口并切断 referrer', () => {
    const html = renderSubscribeBody('[Folo](https://app.folo.is/)', 'zh-CN')

    expect(html).toContain('href="https://app.folo.is/"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
  })

  it('站内根路径只留 href，不加 target', () => {
    const html = renderSubscribeBody('地址：[/feed](/feed)', 'zh-CN')

    expect(html).toContain('href="/feed"')
    expect(html).not.toContain('target="_blank"')
  })

  it('空字符串与纯空白返回空串', () => {
    expect(renderSubscribeBody('', 'zh-CN')).toBe('')
    expect(renderSubscribeBody('   \n  ', 'zh-CN')).toBe('')
  })
})

describe('renderSubscribeBody：安全边界', () => {
  it('raw HTML 被转义而不是执行：<script> 不进输出', () => {
    const html = renderSubscribeBody('<script>alert(1)</script>', 'zh-CN')

    expect(html).not.toContain('<script')
    expect(html).not.toContain('alert(1)</script')
  })

  it('<img onerror> 被转义成文本，不会变成真标签', () => {
    const html = renderSubscribeBody('<img src=x onerror="alert(1)">', 'zh-CN')

    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })

  it('javascript: 链接被剥掉 href，不会变成可点击的伪协议', () => {
    const html = renderSubscribeBody('[点我](javascript:alert(1))', 'zh-CN')

    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('href=')
  })

  it('data: 链接同样被剥掉 href', () => {
    const html = renderSubscribeBody('[x](data:text/html,<script>alert(1)</script>)', 'zh-CN')

    expect(html).not.toContain('data:')
    expect(html).not.toContain('href=')
  })

  it('协议相对地址（//host）的链接被剥掉 href', () => {
    const html = renderSubscribeBody('a [x](//evil.example/y)', 'zh-CN')

    expect(html).not.toContain('href=')
    expect(html).not.toContain('target=')
  })

  it('配置里手写的 <a target="_top"> 被转义成文本，不是可执行标签', () => {
    const html = renderSubscribeBody('<a href="https://a.example" target="_top">x</a>', 'zh-CN')

    expect(html).not.toContain('<a href')
    expect(html).toContain('&lt;a href')
    expect(html).not.toContain('target="_top">x')
  })

  it('只保留白名单标签：表格 / iframe / style 不会穿过', () => {
    const html = renderSubscribeBody(
      '<iframe src="https://a.example"></iframe><table><tr><td>x</td></tr></table><style>body{}</style>',
      'zh-CN',
    )

    expect(html).not.toContain('<iframe')
    expect(html).not.toContain('<table')
    expect(html).not.toContain('<style')
  })
})
