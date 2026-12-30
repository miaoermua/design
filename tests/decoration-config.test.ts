import { describe, expect, it } from 'vitest'

import {
  BACKGROUND_OPACITY_MAX,
  DEFAULT_THEME_CONFIG,
  MOURNING_DATES_MAX,
  cloneDefaultThemeConfig,
  isMourningDay,
  parseAmbient,
  parseBackground,
  parseDecoration,
  parseMourning,
  parseThemeConfig,
} from '@/core/config/theme'

describe('decoration 默认值', () => {
  it('三个子模块都默认关闭，互不影响', () => {
    expect(DEFAULT_THEME_CONFIG.decoration).toEqual({
      ambient: { enabled: false, effect: null },
      background: { enabled: false, image: null, opacity: 0.1 },
      mourning: { enabled: false, dates: [] },
    })
    expect(cloneDefaultThemeConfig().decoration).toEqual(DEFAULT_THEME_CONFIG.decoration)
  })

  it('snippet 缺失时整份配置里 decoration 仍是关闭状态', () => {
    const config = parseThemeConfig(undefined)
    expect(config.decoration.ambient.enabled).toBe(false)
    expect(config.decoration.ambient.effect).toBeNull()
    expect(config.decoration.background.enabled).toBe(false)
    expect(config.decoration.background.image).toBeNull()
    expect(config.decoration.mourning.enabled).toBe(false)
    expect(config.decoration.mourning.dates).toEqual([])
  })

  it('旧 snippet 没有 decoration 字段时照常降级为关闭', () => {
    const config = parseThemeConfig({ site: { favicon: null } })
    expect(config.decoration).toEqual(DEFAULT_THEME_CONFIG.decoration)
  })
})

describe('parseAmbient', () => {
  const fallback = cloneDefaultThemeConfig().decoration.ambient

  it('只有显式 enabled: true 才开启', () => {
    expect(parseAmbient({ enabled: true, effect: 'snow' }, fallback).enabled).toBe(true)
    expect(parseAmbient({ enabled: false, effect: 'snow' }, fallback).enabled).toBe(false)
    expect(parseAmbient({ effect: 'snow' }, fallback).enabled).toBe(false)
    expect(parseAmbient({ enabled: 'yes', effect: 'snow' }, fallback).enabled).toBe(false)
    expect(parseAmbient('nonsense', fallback).enabled).toBe(false)
  })

  it('已注册的效果键原样通过', () => {
    expect(parseAmbient({ effect: 'snow' }, fallback).effect).toBe('snow')
    expect(parseAmbient({ effect: 'redPaper' }, fallback).effect).toBe('redPaper')
    expect(parseAmbient({ effect: 'maple' }, fallback).effect).toBe('maple')
    expect(parseAmbient({ effect: 'ginkgo' }, fallback).effect).toBe('ginkgo')
    expect(parseAmbient({ effect: 'blossom' }, fallback).effect).toBe('blossom')
  })

  it('未注册的效果键返回 null，不回退到任何已知效果', () => {
    expect(parseAmbient({ effect: 'firefly' }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: 'NONE' }, fallback).effect).toBeNull()
    // 大小写敏感：键名以注册表为准
    expect(parseAmbient({ effect: 'Snow' }, fallback).effect).toBeNull()
  })

  it('未配置 / 空值 / 非法类型一律返回 null', () => {
    expect(parseAmbient({}, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: '' }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: '   ' }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: 42 }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: null }, fallback).effect).toBeNull()
  })

  it('enabled 与 effect 独立降级，互不影响', () => {
    const config = parseAmbient({ enabled: true, effect: 'firefly' }, fallback)
    expect(config.enabled).toBe(true)
    expect(config.effect).toBeNull()
  })
})

describe('parseBackground', () => {
  const fallback = cloneDefaultThemeConfig().decoration.background
  const image = 'https://cdn.example.com/folio/winter.webp'

  it('只接受 https 绝对地址', () => {
    expect(parseBackground({ image }, fallback).image).toBe(image)
    expect(parseBackground({ image: 'http://cdn.example.com/a.webp' }, fallback).image).toBeNull()
    expect(parseBackground({ image: 'javascript:alert(1)' }, fallback).image).toBeNull()
    expect(parseBackground({ image: 'data:image/png;base64,AAAA' }, fallback).image).toBeNull()
    expect(parseBackground({ image: '//cdn.example.com/a.webp' }, fallback).image).toBeNull()
    expect(parseBackground({ image: '/local/a.webp' }, fallback).image).toBeNull()
  })

  it('未配置 / 空值 / 非法类型时 image 为 null', () => {
    expect(parseBackground({}, fallback).image).toBeNull()
    expect(parseBackground({ image: '' }, fallback).image).toBeNull()
    expect(parseBackground({ image: '   ' }, fallback).image).toBeNull()
    expect(parseBackground({ image: 42 }, fallback).image).toBeNull()
    expect(parseBackground('nonsense', fallback).image).toBeNull()
  })

  it('enabled 只有显式 true 才开启', () => {
    expect(parseBackground({ enabled: true, image }, fallback).enabled).toBe(true)
    expect(parseBackground({ enabled: false, image }, fallback).enabled).toBe(false)
    expect(parseBackground({ image }, fallback).enabled).toBe(false)
    expect(parseBackground({ enabled: 'yes', image }, fallback).enabled).toBe(false)
  })

  it('opacity 钳制在 0–上限，非法值回退默认', () => {
    expect(parseBackground({ image, opacity: 0.2 }, fallback).opacity).toBe(0.2)
    expect(parseBackground({ image, opacity: 0 }, fallback).opacity).toBe(0)
    expect(parseBackground({ image, opacity: 1 }, fallback).opacity).toBe(BACKGROUND_OPACITY_MAX)
    expect(parseBackground({ image, opacity: 99 }, fallback).opacity).toBe(BACKGROUND_OPACITY_MAX)
    expect(parseBackground({ image, opacity: -1 }, fallback).opacity).toBe(0)
    expect(parseBackground({ image, opacity: '0.5' }, fallback).opacity).toBe(0.1)
    expect(parseBackground({ image, opacity: Number.NaN }, fallback).opacity).toBe(0.1)
    expect(parseBackground({ image }, fallback).opacity).toBe(0.1)
  })
})

describe('parseMourning', () => {
  const fallback = cloneDefaultThemeConfig().decoration.mourning

  it('显式 enabled: true 才启用', () => {
    expect(parseMourning({ enabled: true, dates: ['12-13'] }, fallback).enabled).toBe(true)
    expect(parseMourning({ enabled: false, dates: ['12-13'] }, fallback).enabled).toBe(false)
    expect(parseMourning({ dates: ['12-13'] }, fallback).enabled).toBe(false)
    expect(parseMourning({ enabled: 'yes' }, fallback).enabled).toBe(false)
  })

  it('两种写法都接受：MM-DD 每年、YYYY-MM-DD 一次性', () => {
    expect(parseMourning({ dates: ['12-13'] }, fallback).dates).toEqual(['12-13'])
    expect(parseMourning({ dates: ['2026-12-30'] }, fallback).dates).toEqual(['2026-12-30'])
    expect(parseMourning({ dates: ['12-13', '2026-12-30', '04-04'] }, fallback).dates).toEqual([
      '12-13',
      '2026-12-30',
      '04-04',
    ])
    // 闰日按每年写法合法
    expect(parseMourning({ dates: ['02-29'] }, fallback).dates).toEqual(['02-29'])
  })

  it('非法日期逐条丢弃，不影响其他条目', () => {
    const config = parseMourning(
      { dates: ['12-13', '13-40', '2026-02-30', '2026-13-01', '12-32', 'abc', '', 42, null] },
      fallback,
    )
    expect(config.dates).toEqual(['12-13'])
  })

  it('去重且保持书写顺序', () => {
    expect(parseMourning({ dates: ['12-13', '12-13', '04-04'] }, fallback).dates).toEqual([
      '12-13',
      '04-04',
    ])
  })

  it('超长列表按顺序截断到 MOURNING_DATES_MAX 条', () => {
    const many = Array.from({ length: MOURNING_DATES_MAX + 5 }, (_, i) => {
      const month = String(Math.floor(i / 28) + 1).padStart(2, '0')
      const day = String((i % 28) + 1).padStart(2, '0')
      return `${month}-${day}`
    })
    expect(parseMourning({ dates: many }, fallback).dates).toHaveLength(MOURNING_DATES_MAX)
  })

  it('单个字符串等价于单元素列表（dates: 12-30）', () => {
    expect(parseMourning({ dates: '12-30' }, fallback).dates).toEqual(['12-30'])
    expect(parseMourning({ dates: '2026-12-30' }, fallback).dates).toEqual(['2026-12-30'])
    expect(parseMourning({ dates: '13-40' }, fallback).dates).toEqual([])
  })

  it('dates 缺失 / 非法类型时为空数组，不抛错', () => {
    expect(parseMourning({ enabled: true }, fallback).dates).toEqual([])
    expect(parseMourning({ enabled: true, dates: 42 }, fallback).dates).toEqual([])
    expect(parseMourning('nonsense', fallback).dates).toEqual([])
  })
})

describe('isMourningDay', () => {
  const on = (dates: string[]) => ({ enabled: true, dates })

  it('MM-DD 命中年份无关的每年当天', () => {
    expect(isMourningDay(on(['12-13']), '2026-12-13')).toBe(true)
    expect(isMourningDay(on(['12-13']), '2030-12-13')).toBe(true)
    expect(isMourningDay(on(['12-13']), '2026-12-14')).toBe(false)
  })

  it('YYYY-MM-DD 只命中那一年那一天', () => {
    expect(isMourningDay(on(['2026-12-30']), '2026-12-30')).toBe(true)
    expect(isMourningDay(on(['2026-12-30']), '2027-12-30')).toBe(false)
  })

  it('两种写法混写时任一命中即可', () => {
    const mourning = on(['12-13', '2026-12-30'])
    expect(isMourningDay(mourning, '2026-12-30')).toBe(true)
    expect(isMourningDay(mourning, '2026-12-13')).toBe(true)
    expect(isMourningDay(mourning, '2026-12-29')).toBe(false)
  })

  it('未启用或列表为空时恒为 false', () => {
    expect(isMourningDay({ enabled: false, dates: ['12-13'] }, '2026-12-13')).toBe(false)
    expect(isMourningDay(on([]), '2026-12-13')).toBe(false)
  })
})

describe('parseDecoration', () => {
  const fallback = cloneDefaultThemeConfig().decoration

  it('三个子模块独立解析、独立降级', () => {
    const config = parseDecoration(
      {
        ambient: { enabled: true, effect: 'firefly' },
        background: { enabled: true, image: 'http://insecure.example.com/a.webp' },
        mourning: { enabled: true, dates: ['13-40'] },
      },
      fallback,
    )
    // ambient 配错效果不影响 background，background 配错地址也不影响 ambient
    expect(config.ambient).toEqual({ enabled: true, effect: null })
    expect(config.background).toEqual({ enabled: true, image: null, opacity: 0.1 })
    // mourning 配错日期不影响另外两个，只丢掉非法条目
    expect(config.mourning).toEqual({ enabled: true, dates: [] })
  })

  it('只配一个子模块时另一个保持默认关闭', () => {
    const onlyBackground = parseDecoration({ background: { enabled: true } }, fallback)
    expect(onlyBackground.background.enabled).toBe(true)
    expect(onlyBackground.ambient).toEqual(fallback.ambient)

    const onlyAmbient = parseDecoration({ ambient: { enabled: true, effect: 'snow' } }, fallback)
    expect(onlyAmbient.ambient).toEqual({ enabled: true, effect: 'snow' })
    expect(onlyAmbient.background).toEqual(fallback.background)

    const onlyMourning = parseDecoration(
      { mourning: { enabled: true, dates: ['12-13'] } },
      fallback,
    )
    expect(onlyMourning.mourning).toEqual({ enabled: true, dates: ['12-13'] })
    expect(onlyMourning.ambient).toEqual(fallback.ambient)
    expect(onlyMourning.background).toEqual(fallback.background)
  })

  it('非对象输入整体降级', () => {
    expect(parseDecoration('nonsense', fallback)).toEqual(fallback)
    expect(parseDecoration(null, fallback)).toEqual(fallback)
  })

  it('parseThemeConfig 透传 decoration 配置', () => {
    const config = parseThemeConfig({
      decoration: {
        ambient: { enabled: true, effect: 'ginkgo' },
        background: { enabled: true, image: 'https://cdn.example.com/a.webp', opacity: 0.15 },
        mourning: { enabled: true, dates: ['12-13'] },
      },
    })
    expect(config.decoration).toEqual({
      ambient: { enabled: true, effect: 'ginkgo' },
      background: { enabled: true, image: 'https://cdn.example.com/a.webp', opacity: 0.15 },
      mourning: { enabled: true, dates: ['12-13'] },
    })
  })
})