// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Gallery } from '@/components/markdown/gallery'
import { MediaEnhancer } from '@/components/markdown/media-enhancer'
import {
  ImageViewer,
  closePreview,
  getPreviewState,
  openPreview,
  stepPreview,
} from '@/components/markdown/image-preview'
import type { GalleryImage } from '@/lib/content/gallery'

const images: GalleryImage[] = [
  { src: '/a.webp', alt: '一' },
  { src: '/b.webp', alt: '二' },
  { src: '/c.webp', alt: '三' },
]

/** jsdom 没有布局：手动给轨道和每一项补上几何信息 */
function stubGeometry(track: HTMLElement, itemWidth = 300): void {
  Object.defineProperty(track, 'clientWidth', { configurable: true, value: itemWidth })
  Array.from(track.children).forEach((child, index) => {
    Object.defineProperty(child, 'offsetLeft', { configurable: true, value: index * itemWidth })
    Object.defineProperty(child, 'offsetWidth', { configurable: true, value: itemWidth })
  })
}

function getTrack(container: HTMLElement): HTMLElement {
  const track = container.querySelector('.md-gallery__track')
  if (!(track instanceof HTMLElement)) throw new Error('track not found')
  return track
}

afterEach(() => {
  cleanup()
  closePreview()
  vi.useRealTimers()
})

describe('相册与轮播的共有行为', () => {
  it('渲染全部图片与圆点，不显示 n / total 计数', () => {
    const { container } = render(<Gallery images={images} />)

    expect(container.querySelectorAll('.md-gallery__item')).toHaveLength(3)
    expect(container.querySelector('.md-gallery__counter')).toBeNull()
    expect(container.querySelectorAll('.md-gallery__dot')).toHaveLength(3)
  })

  it('图片描述只出现在全屏预览，轨道上不显示', () => {
    const { container } = render(
      <>
        <Gallery images={images} captions={['描述一', '描述二', '描述三']} />
        <ImageViewer />
      </>,
    )

    expect(container.querySelector('.md-gallery__root')?.textContent).not.toContain('描述一')
    expect(container.querySelectorAll('.md-gallery__link img[title]')).toHaveLength(0)
    expect(container.querySelectorAll('.md-gallery__link img[alt]')).toHaveLength(3)
    expect([...container.querySelectorAll('.md-gallery__link img')].every((img) => img.getAttribute('alt') === '')).toBe(true)

    fireEvent.click(container.querySelectorAll('.md-gallery__link')[1] as HTMLElement)
    expect(screen.getByRole('dialog').querySelector('.md-preview__caption')?.textContent).toBe('描述二')
  })

  it('相册与轮播都提供 MingCute 导航按钮（首尾张按方向显隐）', () => {
    for (const variant of ['gallery', 'carousel'] as const) {
      const view = render(<Gallery images={images} variant={variant} />)
      // 第一张：只有「下一张」
      expect(view.queryByLabelText('上一张')).toBeNull()
      const next = view.getByLabelText('下一张')
      expect(next.querySelector('svg, i')).toBeTruthy()
      view.unmount()
    }
  })

  it('相册翻页按钮切换图片并保持索引同步', () => {
    const { container } = render(<Gallery images={images} />)
    stubGeometry(getTrack(container))

    fireEvent.click(screen.getByLabelText('下一张'))
    expect(container.querySelectorAll('.md-gallery__dot')[1]?.getAttribute('aria-current')).toBe('true')

    fireEvent.click(screen.getByLabelText('上一张'))
    expect(container.querySelectorAll('.md-gallery__dot')[0]?.getAttribute('aria-current')).toBe('true')
  })

  it('点击圆点切换索引', () => {
    const { container } = render(<Gallery images={images} />)
    stubGeometry(getTrack(container))

    const dots = container.querySelectorAll('.md-gallery__dot')
    fireEvent.click(dots[2] as HTMLElement)

    expect(container.querySelectorAll('.md-gallery__dot')[2]?.getAttribute('aria-current')).toBe('true')
    expect(dots[2]?.getAttribute('aria-current')).toBe('true')
  })

  it('滚动位置决定当前索引', async () => {
    const { container } = render(<Gallery images={images} />)
    const track = getTrack(container)
    stubGeometry(track)

    track.scrollLeft = 300
    fireEvent.scroll(track)
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)))

    expect(container.querySelectorAll('.md-gallery__dot')[1]?.getAttribute('aria-current')).toBe('true')
  })

  it('点击图片打开预览并落在对应索引', () => {
    const { container } = render(
      <>
        <Gallery images={images} />
        <ImageViewer />
      </>,
    )

    fireEvent.click(container.querySelectorAll('.md-gallery__link')[1] as HTMLElement)

    expect(getPreviewState()?.index).toBe(1)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/b.webp')
  })
})

describe('轮播交互', () => {
  it('上一张 / 下一张切换：首尾张隐藏对应箭头，到头不循环', () => {
    const { container } = render(<Gallery images={images} variant="carousel" />)
    stubGeometry(getTrack(container))

    // 第一张：只有「下一张」，没有「上一张」（视觉边界诚实）
    expect(screen.getByLabelText('下一张')).toBeTruthy()
    expect(screen.queryByLabelText('上一张')).toBeNull()

    fireEvent.click(screen.getByLabelText('下一张'))
    expect(container.querySelectorAll('.md-gallery__dot')[1]?.getAttribute('aria-current')).toBe('true')
    // 中间张：两个箭头都有
    expect(screen.getByLabelText('上一张')).toBeTruthy()
    expect(screen.getByLabelText('下一张')).toBeTruthy()

    // 最后一张：只有「上一张」
    fireEvent.click(screen.getByLabelText('下一张'))
    expect(container.querySelectorAll('.md-gallery__dot')[2]?.getAttribute('aria-current')).toBe('true')
    expect(screen.getByLabelText('上一张')).toBeTruthy()
    expect(screen.queryByLabelText('下一张')).toBeNull()

    // 回到第一张，验证到头不循环：第一张 ArrowLeft 停在第一张
    fireEvent.click(screen.getByLabelText('上一张'))
    fireEvent.click(screen.getByLabelText('上一张'))
    expect(container.querySelectorAll('.md-gallery__dot')[0]?.getAttribute('aria-current')).toBe('true')
    fireEvent.keyDown(container.querySelector('.md-gallery__root') as HTMLElement, {
      key: 'ArrowLeft',
    })
    expect(container.querySelectorAll('.md-gallery__dot')[0]?.getAttribute('aria-current')).toBe('true')
  })

  it('键盘 ← → Home End 可用', () => {
    const { container } = render(<Gallery images={images} variant="carousel" />)
    stubGeometry(getTrack(container))
    const root = container.querySelector('.md-gallery__root') as HTMLElement

    fireEvent.keyDown(root, { key: 'ArrowRight' })
    expect(container.querySelectorAll('.md-gallery__dot')[1]?.getAttribute('aria-current')).toBe('true')

    fireEvent.keyDown(root, { key: 'End' })
    expect(container.querySelectorAll('.md-gallery__dot')[2]?.getAttribute('aria-current')).toBe('true')

    fireEvent.keyDown(root, { key: 'Home' })
    expect(container.querySelectorAll('.md-gallery__dot')[0]?.getAttribute('aria-current')).toBe('true')

    // 到头不循环：第一张 ArrowLeft 停在第一张
    fireEvent.keyDown(root, { key: 'ArrowLeft' })
    expect(container.querySelectorAll('.md-gallery__dot')[0]?.getAttribute('aria-current')).toBe('true')
  })

  it('关闭自动播放时不会自行切换', () => {
    const { container } = render(<Gallery images={images} variant="carousel" />)

    fireEvent.click(screen.getByLabelText('下一张'))
    expect(container.querySelectorAll('.md-gallery__dot')[1]?.getAttribute('aria-current')).toBe('true')
  })

  it('开启自动播放后按间隔前进，手动操作即停止', () => {
    vi.useFakeTimers()
    const { container } = render(<Gallery images={images} variant="carousel" autoplay />)
    const currentIndex = (): number =>
      [...container.querySelectorAll('.md-gallery__dot')].findIndex(
        (dot) => dot.getAttribute('aria-current') === 'true',
      ) + 1

    expect(currentIndex()).toBe(1)

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(currentIndex()).toBe(2)

    // 用户滚动一次后，自动播放永久让位
    fireEvent.pointerDown(container.querySelector('.md-gallery__root') as HTMLElement)

    act(() => {
      vi.advanceTimersByTime(20000)
    })
    expect(currentIndex()).toBe(2)
  })

  it('卸载时清掉自动播放定时器与帧回调', () => {
    vi.useFakeTimers()
    const { unmount } = render(<Gallery images={images} variant="carousel" autoplay />)

    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('图片预览', () => {
  // jsdom 不跑 CSS 动画，animationend 永远不触发——reduced-motion 下
  // 组件跳过收尾动画直接关闭，这正是测试环境该有的行为（也覆盖了
  // 「用户偏好减少动效」分支）。
  const originalMatchMedia = window.matchMedia
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
  })
  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('Escape 关闭', () => {
    render(<ImageViewer />)
    act(() => openPreview(images, 0))

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(getPreviewState()).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('关闭按钮与背景点击都能关闭', () => {
    render(<ImageViewer />)
    act(() => openPreview(images, 0))
    const closeButton = screen.getByLabelText('关闭预览')
    expect(closeButton.querySelector('svg, i')).toBeTruthy()
    fireEvent.click(closeButton)
    expect(getPreviewState()).toBeNull()

    act(() => openPreview(images, 0))
    fireEvent.click(screen.getByRole('presentation'))
    expect(getPreviewState()).toBeNull()
  })

  it('左右切换按钮使用对齐的 MingCute 图标并在集合内循环', () => {
    render(<ImageViewer />)
    act(() => openPreview(images, 0))

    expect(screen.getByLabelText('上一张').querySelector('svg, i')).toBeTruthy()
    expect(screen.getByLabelText('下一张').querySelector('svg, i')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/b.webp')

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/c.webp')
  })

  it('单张图片不显示切换按钮与计数', () => {
    render(<ImageViewer />)
    act(() => openPreview([images[0] as GalleryImage], 0))

    expect(screen.queryByLabelText('上一张')).toBeNull()
    expect(screen.queryByLabelText('下一张')).toBeNull()
    expect(screen.queryByText('1 / 1')).toBeNull()
    expect(screen.queryByText('1 / 3')).toBeNull()
  })

  it('打开时锁滚动、聚焦关闭按钮；关闭后恢复', () => {
    const trigger = document.createElement('button')
    document.body.append(trigger)
    trigger.focus()

    render(<ImageViewer />)
    act(() => openPreview(images, 0))

    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(screen.getByLabelText('关闭预览'))

    act(() => closePreview())

    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(trigger)
  })

  it('卸载后不再响应键盘', () => {
    const { unmount } = render(<ImageViewer />)
    act(() => openPreview(images, 0))

    unmount()
    fireEvent.keyDown(window, { key: 'ArrowRight' })

    expect(getPreviewState()?.index).toBe(0)
  })

  it('集合切换由 store 驱动，不依赖触发元素', () => {
    render(<ImageViewer />)
    act(() => {
      openPreview(images, 2)
      stepPreview(1)
    })

    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/a.webp')
  })
})

describe('静态 HTML 增强', () => {
  const shell = `
    <div class="prose">
      <div class="md-gallery md-gallery--gallery" data-gallery-id="g1">
        <ul class="md-gallery__track">
          <li class="md-gallery__item"><a class="md-gallery__link" href="/a.webp"><img src="/a.webp" alt="一" /></a></li>
          <li class="md-gallery__item"><a class="md-gallery__link" href="/b.webp"><img src="/b.webp" alt="二" /></a></li>
        </ul>
      </div>
      <figure><img src="/plain.webp" alt="普通图片" /></figure>
    </div>
  `

  it('相册容器被 React 接管，索引与预览可用', () => {
    document.body.innerHTML = shell
    const { unmount } = render(
      <>
        <MediaEnhancer />
        <ImageViewer />
      </>,
    )

    const gallery = document.querySelector('.md-gallery') as HTMLElement
    expect(gallery.querySelector('.md-gallery__root')).toBeTruthy()
    expect(gallery.querySelectorAll('.md-gallery__dot')[0]?.getAttribute('aria-current')).toBe('true')

    fireEvent.click(gallery.querySelector('.md-gallery__link') as HTMLElement)
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/a.webp')

    unmount()
  })

  it('普通图片取得预览语义，点击打开预览', () => {
    document.body.innerHTML = shell
    render(
      <>
        <MediaEnhancer />
        <ImageViewer />
      </>,
    )

    const image = document.querySelector('img[src="/plain.webp"]') as HTMLImageElement
    expect(image.classList.contains('md-image')).toBe(true)
    expect(image.getAttribute('role')).toBe('button')

    fireEvent.click(image)
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/plain.webp')
  })

  it('普通图片支持键盘打开预览', () => {
    document.body.innerHTML = shell
    render(
      <>
        <MediaEnhancer />
        <ImageViewer />
      </>,
    )

    const image = document.querySelector('img[src="/plain.webp"]') as HTMLImageElement
    fireEvent.keyDown(image, { key: 'Enter' })

    expect(getPreviewState()?.images[0]?.src).toBe('/plain.webp')
  })

  it('加载失败的图片被标记为占位状态', () => {
    document.body.innerHTML = shell
    render(<MediaEnhancer />)

    const image = document.querySelector('img[src="/plain.webp"]') as HTMLImageElement
    fireEvent.error(image)

    expect(image.classList.contains('md-image--broken')).toBe(true)
  })

  it('StrictMode 重复执行 effect 不会叠出第二份相册', () => {
    document.body.innerHTML = shell
    const { unmount } = render(
      <StrictMode>
        <MediaEnhancer />
        <ImageViewer />
      </StrictMode>,
    )

    const gallery = document.querySelector('.md-gallery') as HTMLElement
    expect(gallery.querySelectorAll('.md-gallery__root')).toHaveLength(1)
    expect(gallery.querySelectorAll('.md-gallery__mount')).toHaveLength(1)

    unmount()

    expect(gallery.querySelector('.md-gallery__mount')).toBeNull()
    expect(gallery.getAttribute('data-enhanced')).toBeNull()
  })

  it('卸载后恢复服务端结构并移除监听', () => {
    document.body.innerHTML = shell
    const { unmount } = render(
      <>
        <MediaEnhancer />
        <ImageViewer />
      </>,
    )

    const gallery = document.querySelector('.md-gallery') as HTMLElement
    unmount()

    expect(gallery.querySelector('.md-gallery__root')).toBeNull()
    expect(gallery.querySelector('.md-gallery__track')).toBeTruthy()
    expect(gallery.getAttribute('data-enhanced')).toBeNull()

    fireEvent.click(document.querySelector('img[src="/plain.webp"]') as HTMLImageElement)
    expect(getPreviewState()).toBeNull()
  })
})
