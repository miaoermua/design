// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { applyPlaceholder } from '@/components/markdown/placeholder'

/** jsdom 不加载图片：complete / naturalWidth 由测试给定 */
function image(loaded: boolean): HTMLImageElement {
  const img = document.createElement('img')
  img.setAttribute('data-accent', '#edf3f8')
  Object.defineProperty(img, 'complete', { value: loaded })
  Object.defineProperty(img, 'naturalWidth', { value: loaded ? 100 : 0 })
  return img
}

describe('图片占位只存在于加载期间', () => {
  it.each(['load', 'error'])('%s 之后撤掉主色，透明图下面不留底色', (event) => {
    const img = image(false)
    applyPlaceholder(img)
    expect(img.style.backgroundColor).not.toBe('')
    img.dispatchEvent(new Event(event))
    expect(img.style.backgroundColor).toBe('')
  })

  it('已经加载完的图不铺底色', () => {
    const img = image(true)
    applyPlaceholder(img)
    expect(img.style.backgroundColor).toBe('')
  })
})
