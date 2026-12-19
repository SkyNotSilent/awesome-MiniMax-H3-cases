import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import projectStats from '../data/project-stats.json'
import tutorialGuides from '../data/tutorial-guides.json'
import { latestReleaseWindow } from '../shared/release-window.mjs'
import { matchesAddedDate } from './updates'
import App from './App'
import { startGoogleLogin } from './account-navigation'
vi.mock('./account-navigation', () => ({ startGoogleLogin: vi.fn() }))
import { languagePreferenceKey, provenanceLabel } from './i18n'
import type { TutorialGuide } from './types'
import { selectTutorialSpotlights } from './tutorial-spotlight'

vi.mock('../data/cases.json', async (importOriginal) => {
  const original = await importOriginal<typeof import('../data/cases.json')>()
  const originalCases = (original as unknown as { default: Array<{ id: string }> }).default
  const fixtureIds = new Set([
    'official-t2va-starship',
    'official-ref2va-lamb',
    'official-fl2va-ramen',
    'x-icreat-time-freeze-diner',
    'x-2087443463432466682',
    'x-yukyuk-h3-seedance-same-prompt',
    'x-2086641782839005498',
    'x-2090180874222588332',
    'x-2086477914699170293',
  ])

  return {
    default: originalCases.filter((item) => fixtureIds.has(item.id)),
  }
})

function renderAt(pathname: string) {
  window.history.replaceState({}, '', pathname)
  return render(<App />)
}

// The update strip button also mentions 本次新增, so target the filter chip itself.
function releaseChip() {
  return within(screen.getByRole('group', { name: '本站收录时间' })).getByRole('button', { name: /本次新增/ })
}

const latestUpdateSummary = [
  projectStats.latestUpdate.casesAdded ? `新增 ${projectStats.latestUpdate.casesAdded} 个案例` : '',
  projectStats.latestUpdate.promptsAdded ? `${projectStats.latestUpdate.promptsAdded} 条完整 Prompt` : '',
  projectStats.latestUpdate.tutorialsAdded ? `新增 ${projectStats.latestUpdate.tutorialsAdded} 篇教程` : '',
].filter(Boolean).slice(0, 2).join(' · ')
const latestTutorials = tutorialGuides.filter(item => matchesAddedDate(item.addedAt, 'release', latestReleaseWindow(tutorialGuides.map(guide => guide.addedAt).sort().at(-1)) ?? {}))
const projectTutorials = tutorialGuides.filter(item => item.guideType === 'project' && item.evidence.status === 'active')
const [, latestMonth, latestDay] = projectStats.latestUpdate.publishedAt.split('-').map(Number)
const latestUpdateDate = `${latestMonth}月${latestDay}日`

beforeEach(() => {
  vi.mocked(startGoogleLogin).mockClear()
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ enabled: true, user: null, csrfToken: null })))
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.localStorage.setItem(languagePreferenceKey, 'zh')
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  Object.defineProperty(window, 'IntersectionObserver', { configurable: true, value: undefined })
})

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  vi.useRealTimers()
  window.history.replaceState({}, '', '/')
  document.body.classList.remove('intro-open', 'modal-open')
  window.localStorage.clear()
  window.sessionStorage.clear()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
  delete window.twttr
})

describe('case-first routes', () => {
  it('starts with two beginner routes and features an author submission once in practical tutorials', () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-09-09T00:00:00Z'))
    renderAt('/tutorials/')
    const start = screen.getByRole('region', { name: '第一次使用 H3' })
    expect(within(start).getByRole('link', { name: /走云端路线/ })).toHaveAttribute('href', '/tutorials/rent-gpu-comfyui/')
    expect(within(start).getByRole('link', { name: /NVIDIA/ })).toHaveAttribute('href', '/tutorials/official-deployment/')
    expect(within(start).getByRole('link', { name: /Apple Silicon/ })).toHaveAttribute('href', '/tutorials/mac-native/')
    expect(screen.getAllByRole('heading', { name: 'MiniMax Director：用时间轴制作多镜头有声视频' })).toHaveLength(1)
    expect(screen.getByText('作者新投稿')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '投稿教程' })).toHaveAttribute('href', expect.stringContaining('template=tutorial-submission.yml'))
    vi.restoreAllMocks()
  })
  it('keeps English author promotion isolated and retains attribution on the detail page', () => {
    renderAt('/en/tutorials/minimax-director-timeline/')
    expect(screen.getByRole('link', { name: 'Author and more work' })).toHaveAttribute('href', 'https://github.com/imbutus')
    expect(screen.getByRole('link', { name: 'Submission' })).toHaveAttribute('href', expect.stringContaining('/issues/16'))
    expect(screen.queryByText('作者投稿')).not.toBeInTheDocument()
  })
  it('renders the case browser underneath a two-second intro and then removes the intro', () => {
    vi.useFakeTimers()
    renderAt('/')

    expect(document.querySelector('.intro-splash')).toHaveAttribute('aria-label', 'MiniMax H3 Cases & Guides')
    expect(screen.getByRole('heading', { name: '先看 MiniMax H3 的真实效果。' })).toBeInTheDocument()
    expect(screen.getByText('舰桥上的跃迁余震')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(1_600))
    expect(document.querySelector('.intro-splash')).toHaveClass('is-leaving')
    act(() => vi.advanceTimersByTime(500))
    expect(document.querySelector('.intro-splash')).not.toBeInTheDocument()
  })

  it('frames the intro with the prompt split and daily update rhythm', () => {
    renderAt('/')

    expect(Number(document.querySelector('.intro-proof-cases strong')?.textContent)).toBeGreaterThan(0)
    expect(document.querySelector('.intro-proof-cases em')).toHaveTextContent('完整公开 Prompt')
    expect(document.querySelector('.intro-proof-cases em')).toHaveTextContent('暂未收录完整 Prompt')
    expect(document.querySelector('.intro-proof-update strong')).toHaveTextContent('DAILY')
    expect(screen.getByText('每天持续更新')).toBeInTheDocument()
    expect(screen.getByText('持续发现 · 核验 · 发布')).toBeInTheDocument()
    expect(document.querySelector('.intro-proof-connection path')).toBeInTheDocument()
    expect(screen.getByText(/个真实案例，每天持续增长/)).toBeInTheDocument()
  })

  it.each([
    ['/', '暂未收录完整 Prompt'],
    ['/en/', 'COMPLETE PROMPT NOT COLLECTED'],
  ])('describes the missing Prompt as not collected on %s', (path, label) => {
    renderAt(path)
    expect(document.querySelector('.intro-proof-cases em')).toHaveTextContent(label)
  })

  it.each([
    ['zh', '本库暂未收录'],
    ['en', 'Not collected in this library'],
  ] as const)('labels missing Prompt provenance as not collected in %s', (language, label) => {
    expect(provenanceLabel('not-published', language)).toBe(label)
  })

  it('dismisses the intro immediately when the visitor interacts', () => {
    renderAt('/')

    expect(document.querySelector('.intro-splash')).toHaveAttribute('aria-label', 'MiniMax H3 Cases & Guides')
    fireEvent.pointerDown(window)

    expect(document.querySelector('.intro-splash')).not.toBeInTheDocument()
    expect(document.body).not.toHaveClass('intro-open')
  })

  it('dismisses the intro immediately on wheel or swipe intent', () => {
    renderAt('/')

    fireEvent.wheel(window, { deltaY: 120 })

    expect(document.querySelector('.intro-splash')).not.toBeInTheDocument()
    expect(document.body).not.toHaveClass('intro-open')
  })

  it('switches language in place without replaying the intro or reloading the document', () => {
    renderAt('/')
    fireEvent.pointerDown(window)
    expect(document.querySelector('.intro-splash')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: '切换到英文' }))
    expect(window.location.pathname).toBe('/en/')
    expect(screen.getByRole('heading', { name: 'See what MiniMax H3 actually makes.' })).toBeInTheDocument()
    expect(document.querySelector('.intro-splash')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Switch to Chinese' }))
    expect(window.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { name: '先看 MiniMax H3 的真实效果。' })).toBeInTheDocument()
    expect(window.localStorage.getItem(languagePreferenceKey)).toBe('zh')
  })

  it('keeps the home page focused on cases and removes template and collection-method sections', () => {
    renderAt('/')
    expect(screen.getByRole('link', { name: '案例' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: '教程' })).toHaveAttribute('href', '/tutorials/')
    expect(screen.queryByRole('link', { name: '创作者' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '常见问题' })).toHaveAttribute('href', '/faq/')
    expect(screen.getByRole('link', { name: '在 GitHub 查看源码' })).toHaveAttribute(
      'href',
      'https://github.com/SkyNotSilent/awesome-minimax-h3-cases',
    )
    expect(screen.getByRole('link', { name: 'MiniMax H3 Cases & Guides' }).querySelector('img')).toHaveAttribute(
      'src',
      '/icon.svg',
    )
    expect(screen.queryByText('从单个案例，提炼可复用镜头协议。')).not.toBeInTheDocument()
    expect(screen.queryByText('收录方式')).not.toBeInTheDocument()
    expect(screen.queryByText('从案例，走到真正跑起来。')).not.toBeInTheDocument()
  })

  it('renders translated style and scene chips without duplicate React keys', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderAt('/')

    const duplicateKeyWarning = consoleError.mock.calls.some((call) => call.join(' ').includes('same key'))
    expect(duplicateKeyWarning).toBe(false)
    consoleError.mockRestore()
  })

  it('uses duration as the primary case filter', () => {
    renderAt('/')
    expect(screen.queryByRole('button', { name: /全模态参考/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /5 秒及以下/ }))
    expect(screen.getByText('粉色西装与黑色羔羊')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /6–10 秒/ }))
    expect(screen.getByText('舰桥上的跃迁余震')).toBeInTheDocument()
    expect(screen.queryByText('粉色西装与黑色羔羊')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /11–15 秒/ }))
    expect(screen.getByText('餐厅时间冻结与逆向复原')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /超过 15 秒/ }))
    expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
    expect(screen.queryByText('餐厅时间冻结与逆向复原')).not.toBeInTheDocument()
  })

  it('filters to complete public prompts and composes with duration filters', () => {
    renderAt('/')
    const promptSwitch = screen.getByRole('switch', { name: '只看有 Prompt' })
    expect(promptSwitch).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('同提示词 H3 与 Seedance 对比')).toBeInTheDocument()

    fireEvent.click(promptSwitch)
    expect(promptSwitch).toHaveAttribute('aria-checked', 'true')
    expect(window.location.search).toBe('?prompt=1')
    expect(screen.queryByText('同提示词 H3 与 Seedance 对比')).not.toBeInTheDocument()
    expect(screen.getByText('舰桥上的跃迁余震')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /5 秒及以下/ }))
    expect(screen.getByText('粉色西装与黑色羔羊')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
  })

  it('restores the prompt-only switch from the public URL', () => {
    renderAt('/?prompt=1')
    expect(screen.getByRole('switch', { name: '只看有 Prompt' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByText('同提示词 H3 与 Seedance 对比')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '切换到英文' })).toHaveAttribute('href', '/en/?prompt=1')
  })

  it('combines shareable quick collections with the primary filters', () => {
    renderAt('/?collection=official')
    expect(screen.getByRole('button', { name: '官方案例' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('舰桥上的跃迁余震')).toBeInTheDocument()
    expect(screen.queryByText('餐厅时间冻结与逆向复原')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /5 秒及以下/ }))
    expect(screen.getByText('粉色西装与黑色羔羊')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
    expect(new URLSearchParams(window.location.search).get('collection')).toBe('official')
    expect(new URLSearchParams(window.location.search).get('duration')).toBe('UP_TO_5')
  })

  it('renders editor picks from the explicit ordered catalog without requiring a Prompt', () => {
    renderAt('/?collection=featured')

    const cards = [...document.querySelectorAll('.case-card')]
    expect(cards).toHaveLength(3)
    expect(cards.map((card) => card.querySelector('h2')?.textContent)).toEqual([
      '粉色西装与黑色羔羊',
      '舰桥上的跃迁余震',
      '同提示词 H3 与 Seedance 对比',
    ])
    expect(cards.every((card) => card.querySelector('.featured-label')?.textContent === '精选')).toBe(true)
    expect(screen.queryByText('餐厅时间冻结与逆向复原')).not.toBeInTheDocument()
  })

  it('puts 全部 first in the added-date row and hosts the prompt switch there', () => {
    renderAt('/')
    const addedDate = screen.getByRole('group', { name: '本站收录时间' })
    expect(within(addedDate).getAllByRole('button').map((button) => button.textContent)).toEqual([
      '全部', '本次新增1', '近 7 天', '近 30 天',
    ])
    expect(within(addedDate).queryByRole('button', { name: '今天' })).not.toBeInTheDocument()
    expect(within(addedDate).getByRole('switch', { name: '只看有 Prompt' })).toBeInTheDocument()
    expect(within(screen.getByLabelText('案例筛选')).queryByRole('switch')).not.toBeInTheDocument()
  })

  it('shows the latest release under 本次新增 for every visitor without storing visit state', () => {
    renderAt('/')

    const addedDate = screen.getByRole('group', { name: '本站收录时间' })
    expect(within(addedDate).getByRole('button', { name: /^全部$/ })).toHaveAttribute('aria-pressed', 'true')
    const release = releaseChip()
    expect(release).toBeEnabled()
    expect(release).toHaveTextContent('本次新增1')
    expect(document.querySelector('.update-strip')).toBeInTheDocument()
    expect(screen.getByText(`最近一次更新于 ${latestUpdateDate} · ${latestUpdateSummary}`)).toBeInTheDocument()
    expect(screen.queryByText(/新增 0/)).not.toBeInTheDocument()
    const cards = document.querySelectorAll('.case-card')
    expect(cards[0]).toHaveTextContent('羊皮纸上的绝地光明史诗')
    expect(cards[0]).toHaveTextContent('新收录')
    expect(cards[1]).not.toHaveTextContent('新收录')
    expect(screen.getByText('舰桥上的跃迁余震')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /查看本次新增的 1 个案例/ }))
    expect(release).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('按最近一次收录显示，每次发布后自动更新。')).toHaveClass('is-visible')
    expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
    expect(screen.queryByText('两种生成模型再次对照')).not.toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
    expect(window.location.search).toBe('?added=release')
    expect(window.localStorage.getItem('minimax-h3-cases-seen-through-v2')).toBeNull()
    expect(window.sessionStorage.getItem('minimax-h3-update-session-v2')).toBeNull()

    cleanup()
    renderAt('/?added=release')
    expect(releaseChip()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
    expect(screen.queryByText('两种生成模型再次对照')).not.toBeInTheDocument()
  })

  it('maps retired update links onto the latest release', () => {
    renderAt('/?added=unseen&since=2026-08-10T05%3A52%3A30.476Z&through=2026-08-20T12%3A20%3A35.382Z')
    expect(releaseChip()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
    expect(screen.queryByText('两种生成模型再次对照')).not.toBeInTheDocument()
    expect(window.location.search).toBe('?added=release')

    cleanup()
    renderAt('/?added=today')
    expect(releaseChip()).toHaveAttribute('aria-pressed', 'true')
    expect(window.location.search).toBe('?added=release')
  })

  it('maps legacy collection links onto the primary filters', () => {
    renderAt('/?collection=long')
    expect(screen.getByRole('button', { name: /超过 15 秒/ })).toHaveClass('active')
    expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
    expect(window.location.search).toBe('?duration=OVER_15')

    cleanup()
    renderAt('/?collection=prompt')
    expect(screen.getByRole('switch', { name: '只看有 Prompt' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByText('同提示词 H3 与 Seedance 对比')).not.toBeInTheDocument()
    expect(window.location.search).toBe('?prompt=1')
  })

  it('lights the quick-collection label while a collection is active and clears it on click', () => {
    renderAt('/')
    const collections = screen.getByRole('group', { name: '快速集合' })
    const label = collections.querySelector('.case-collections-label') as HTMLButtonElement
    expect(label).toBeDisabled()
    expect(label).not.toHaveClass('is-active')

    fireEvent.click(within(collections).getByRole('button', { name: '编辑精选' }))
    expect(label).toBeEnabled()
    expect(label).toHaveClass('is-active')
    expect(label).toHaveAccessibleName('退出快速集合')

    fireEvent.click(label)
    expect(label).toBeDisabled()
    expect(within(collections).getByRole('button', { name: '全部' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(collections).getByRole('button', { name: '编辑精选' })).toHaveAttribute('aria-pressed', 'false')
    expect(window.location.search).toBe('?added=all')
  })

  it('treats quick collections as isolated folders that reset the filters above them', () => {
    renderAt('/')
    const collections = screen.getByRole('group', { name: '快速集合' })
    const folders = collections.querySelector(':scope > div') as HTMLElement
    expect(within(folders).getAllByRole('button').map((button) => button.textContent)).toEqual([
      '全部', '编辑精选', '最新收录', '官方案例', '我的收藏',
    ])
    expect(within(collections).getByRole('button', { name: '全部' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: /5 秒及以下/ }))
    fireEvent.click(screen.getByRole('switch', { name: '只看有 Prompt' }))
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), { target: { value: '羔羊' } })
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()

    fireEvent.click(within(collections).getByRole('button', { name: '官方案例' }))
    expect(within(collections).getByRole('button', { name: '官方案例' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('舰桥上的跃迁余震')).toBeInTheDocument()
    expect(screen.getByText('粉色西装与黑色羔羊')).toBeInTheDocument()
    expect(screen.queryByText('餐厅时间冻结与逆向复原')).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: '只看有 Prompt' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByPlaceholderText('搜索案例、场景或创作者…')).toHaveValue('')
    expect(screen.getByRole('button', { name: /全部时长/ })).toHaveClass('active')
    expect(new URLSearchParams(window.location.search).get('collection')).toBe('official')
    expect(new URLSearchParams(window.location.search).get('duration')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /5 秒及以下/ }))
    expect(screen.getByText('粉色西装与黑色羔羊')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()

    fireEvent.click(within(collections).getByRole('button', { name: '官方案例' }))
    expect(within(collections).getByRole('button', { name: '官方案例' })).toHaveAttribute('aria-pressed', 'false')
    expect(window.location.search).toBe('?added=all')
    expect(screen.getByRole('button', { name: /全部时长/ })).toHaveClass('active')
    expect(screen.getByText('餐厅时间冻结与逆向复原')).toBeInTheDocument()
  })

  it('keeps date browsing available when local storage is unavailable', () => {
    const originalStorage = window.localStorage
    const unavailableStorage = {
      getItem() { throw new Error('blocked') },
      setItem() { throw new Error('blocked') },
      removeItem() { throw new Error('blocked') },
      clear() { throw new Error('blocked') },
      key() { return null },
      length: 0,
    }
    Object.defineProperty(window, 'localStorage', { configurable: true, value: unavailableStorage })
    // With storage blocked the stored 'zh' preference is unreadable, so pin the
    // visitor language too; otherwise jsdom's en-US redirects '/' to the English home.
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['zh-CN'] })
    try {
      renderAt('/')
      expect(document.querySelector('.update-strip')).toBeInTheDocument()
      expect(releaseChip()).toBeEnabled()
      expect(releaseChip()).toHaveTextContent('本次新增1')
      expect(screen.getByRole('button', { name: '近 7 天' })).toBeEnabled()
      fireEvent.click(releaseChip())
      expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
      expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
    } finally {
      cleanup()
      Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage })
      Reflect.deleteProperty(navigator, 'languages')
    }
  })

  it('combines added-date presets with case filters and removes invalid URL state', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 7, 23, 12, 0, 0))
    renderAt('/?added=7d')

    expect(screen.getByRole('button', { name: '近 7 天' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('羊皮纸上的绝地光明史诗')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()

    for (const invalid of ['bogus', 'constructor']) {
      cleanup()
      renderAt(`/?added=${invalid}`)
      expect(within(screen.getByRole('group', { name: '本站收录时间' })).getByRole('button', { name: /^全部$/ })).toHaveAttribute('aria-pressed', 'true')
      expect(window.location.search).toBe('?added=all')
    }

    cleanup()
    renderAt('/?added=release&since=2026-08-20T00%3A00%3A00.000Z&through=2026-08-19T00%3A00%3A00.000Z')
    expect(releaseChip()).toHaveAttribute('aria-pressed', 'true')
    expect(window.location.search).toBe('?added=release')
  })

  it('requires Google sign-in for favorites and leaves old browser data untouched', async () => {
    window.localStorage.setItem('minimax-h3-favorite-cases', JSON.stringify(['official-t2va-starship']))
    renderAt('/')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Google 登录' })).not.toBeDisabled())
    const starship = screen.getByText('舰桥上的跃迁余震').closest('article')!
    fireEvent.click(within(starship).getByRole('button', { name: '收藏案例' }))
    expect(startGoogleLogin).toHaveBeenCalledWith(expect.stringContaining('/'))
    expect(JSON.parse(window.sessionStorage.getItem('minimax-h3-pending-favorite')!)).toMatchObject({ id: 'official-t2va-starship' })
    expect(JSON.parse(window.localStorage.getItem('minimax-h3-favorite-cases')!)).toEqual(['official-t2va-starship'])
    cleanup()
    renderAt('/?collection=favorites')
    expect(await screen.findByText('登录后查看你的收藏')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
  })

  it('explains an empty account collection and sync across devices', async () => {
    vi.mocked(fetch).mockImplementation(async input => new Response(JSON.stringify(String(input)==='/api/auth/session'
      ? { enabled:true,user:{id:'account-a',name:'A',email:'a@example.com',picture:null},csrfToken:'csrf' }
      : { userId:'account-a',favorites:[] })))
    renderAt('/?collection=favorites')
    expect(await screen.findByText('你当前还没有收藏。')).toBeInTheDocument()
    expect(screen.getByText('点击案例卡片右上角的星标即可收藏；收藏与你的账号绑定，并在不同设备上同步。')).toBeInTheDocument()
  })

  it('keeps generic no-match copy when account favorites are narrowed', async () => {
    vi.mocked(fetch).mockImplementation(async input => new Response(JSON.stringify(String(input)==='/api/auth/session'
      ? { enabled:true,user:{id:'account-a',name:'A',email:'a@example.com',picture:null},csrfToken:'csrf' }
      : { userId:'account-a',favorites:['official-t2va-starship'] })))
    renderAt('/?collection=favorites')
    await screen.findByText('舰桥上的跃迁余震')
    fireEvent.click(screen.getByRole('button', { name: /超过 15 秒/ }))
    expect(screen.getByText('换一个关键词或筛选条件试试。')).toBeInTheDocument()
    expect(screen.queryByText('你当前还没有收藏。')).not.toBeInTheDocument()
  })

  it('searches across localized case metadata', () => {
    renderAt('/')
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), {
      target: { value: '焦点转移' },
    })
    expect(screen.getByText('拉面与家庭晚餐')).toBeInTheDocument()
    expect(screen.queryByText('粉色西装与黑色羔羊')).not.toBeInTheDocument()
  })

  it('loads the hosted video and keeps an X icon link to the original post', async () => {
    renderAt('/')
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), {
      target: { value: '时间冻结' },
    })
    fireEvent.click(screen.getByRole('button', { name: '查看 餐厅时间冻结与逆向复原 详情' }))
    expect(screen.getByText('原始 Prompt · 创作者原文')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '复制 Prompt' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /在 X 打开原帖/ })).toHaveAttribute(
      'href',
      'https://x.com/icreat_ai/status/2085297962977227011',
    )
    expect(screen.getByText('正在加载站内视频…')).toBeInTheDocument()
  })

  it('retries transient hosted-video failures before offering a manual retry', () => {
    vi.useFakeTimers()
    renderAt('/en/')
    fireEvent.change(screen.getByPlaceholderText('Search cases, scenes, or creators…'), {
      target: { value: 'rewinds' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'View details for The Diner That Rewinds' }))
    const player = document.querySelector('video[src*="/media/"]') as HTMLVideoElement

    fireEvent.error(player)
    act(() => { vi.advanceTimersByTime(400) })
    expect(player.getAttribute('src')).toContain('playbackRetry=1')
    expect(screen.queryByText('Video is temporarily unavailable')).not.toBeInTheDocument()

    fireEvent.error(player)
    act(() => { vi.advanceTimersByTime(1_000) })
    expect(player.getAttribute('src')).toContain('playbackRetry=2')

    fireEvent.error(player)
    act(() => { vi.advanceTimersByTime(2_200) })
    expect(player.getAttribute('src')).toContain('playbackRetry=3')

    fireEvent.error(player)
    expect(screen.getByText('Video is temporarily unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry video' }))
    expect(player.getAttribute('src')).toContain('playbackRetry=4')
    fireEvent.canPlay(player)
    expect(screen.queryByText('Video is temporarily unavailable')).not.toBeInTheDocument()
  })

  it('issues no fetch for the hosted video and removes the player when the dialog closes', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    renderAt('/')
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), {
      target: { value: '时间冻结' },
    })
    const open = screen.getByRole('button', { name: '查看 餐厅时间冻结与逆向复原 详情' })

    // A press starts the player early, but a cancelled press must dispose it.
    fireEvent.pointerDown(open)
    expect(document.querySelectorAll('video[src*="/media/"]')).toHaveLength(1)
    fireEvent.pointerCancel(open)
    expect(document.querySelectorAll('video[src*="/media/"]')).toHaveLength(0)
    fireEvent.pointerDown(open)
    fireEvent.pointerLeave(open)
    expect(document.querySelectorAll('video[src*="/media/"]')).toHaveLength(0)

    // Press followed by click reuses the single prepared player.
    fireEvent.pointerDown(open)
    fireEvent.click(open)
    const players = document.querySelectorAll('video[src*="/media/"]')
    expect(players).toHaveLength(1)
    expect(fetchSpy.mock.calls.some(([input]) => String(input instanceof Request ? input.url : input).includes('/media/'))).toBe(false)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelectorAll('video[src*="/media/"]')).toHaveLength(0)
    fetchSpy.mockRestore()
  })

  it('disposes a prepared player that is never opened once its TTL elapses', () => {
    vi.useFakeTimers()
    renderAt('/')
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), {
      target: { value: '时间冻结' },
    })
    fireEvent.pointerDown(screen.getByRole('button', { name: '查看 餐厅时间冻结与逆向复原 详情' }))
    expect(document.querySelectorAll('video[src*="/media/"]')).toHaveLength(1)
    act(() => { vi.advanceTimersByTime(4_100) })
    expect(document.querySelectorAll('video[src*="/media/"]')).toHaveLength(0)
  })

  it('links a creator-verbatim Prompt back to the original X reply', () => {
    renderAt('/')
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), {
      target: { value: '赛博特工' },
    })
    fireEvent.click(screen.getByRole('button', { name: '查看 赛博特工从剪影显现在数据面板 详情' }))

    expect(screen.getByRole('link', { name: /查看 Prompt 原帖/ })).toHaveAttribute(
      'href',
      'https://x.com/adithatipalli/status/2086478122241962266',
    )
  })

  it('shows video and source details when a complete prompt has not been collected', () => {
    const view = renderAt('/')
    fireEvent.change(screen.getByPlaceholderText('搜索案例、场景或创作者…'), {
      target: { value: 'YukYuk' },
    })
    fireEvent.click(screen.getByRole('button', { name: '查看 同提示词 H3 与 Seedance 对比 详情' }))

    expect(screen.getByText('本库暂未收录完整 Prompt；本页展示视频和公开信息。')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '复制 Prompt' })).not.toBeInTheDocument()
    expect(view.container.querySelector('.dialog-copy pre')).not.toBeInTheDocument()
    expect(screen.getByText('正在加载站内视频…')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /在 X 打开原帖/ })).toHaveAttribute(
      'href',
      'https://x.com/YukYukID/status/2085553970702074050',
    )
  })

  it('keeps all setup guides discoverable after creator promotion ends without duplicating filtered results', () => {
    const laptop = tutorialGuides.find(item => item.id === 'h3-8gb-laptop-workflows')!
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(laptop.addedAt) + 14 * 86400000)
    renderAt('/tutorials/')
    const start = screen.getByRole('region', { name: '第一次使用 H3' })
    const href = `/tutorials/${laptop.id}/`
    expect(start.querySelectorAll(`a[href="${href}"]`)).toHaveLength(1)
    const search = screen.getByRole('textbox', { name: '搜索教程' })
    expect(search.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('.tutorial-active-filter')).toHaveTextContent(`${tutorialGuides.length} 篇教程`)

    fireEvent.change(search, { target: { value: laptop.title.zh } })
    expect(document.querySelectorAll('.foundation-route-card')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { name: laptop.title.zh })).toHaveLength(1)
    expect(document.querySelector('.tutorial-active-filter')).toHaveTextContent('1 篇教程')
    fireEvent.click(screen.getByRole('button', { name: '重置筛选' }))
    expect(search).toHaveValue('')
    expect(start.querySelector(`a[href="${href}"]`)).toBeInTheDocument()
  })

  it('opens the guide directly from a filtered shortcut without resetting the search on a fragment change', () => {
    const laptop = tutorialGuides.find(item => item.id === 'h3-8gb-laptop-workflows')!
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(laptop.addedAt) + 14 * 86400000)
    renderAt('/tutorials/')
    const search = screen.getByRole('textbox', { name: '搜索教程' })
    fireEvent.change(search, { target: { value: 'FlowForgeLabAi' } })
    const start = screen.getByRole('region', { name: '第一次使用 H3' })
    expect(within(start).getByRole('link', { name: /8GB 笔记本/ })).toHaveAttribute('href', '/tutorials/h3-8gb-laptop-workflows/')
    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apple Silicon' }))
    expect(within(start).getByRole('link', { name: /Apple Silicon/ })).toHaveAttribute('href', '/tutorials/mac-native/')
  })

  it('puts requirements before steps and links only to sections present in the guide', () => {
    renderAt('/tutorials/mac-native/')
    const preparation = screen.getByRole('heading', { name: '前置条件' })
    const firstStep = document.getElementById('step-1')!
    expect(preparation.compareDocumentPosition(firstStep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const contents = screen.getByRole('navigation', { name: '本篇目录' })
    expect(within(contents).getByRole('link', { name: '命令' })).toHaveAttribute('href', '#commands')
    expect(within(contents).getByRole('link', { name: '故障排查' })).toHaveAttribute('href', '#troubleshooting')
    for (const link of contents.querySelectorAll('a')) {
      expect(document.getElementById(link.hash.slice(1))).toBeInTheDocument()
    }

    cleanup()
    renderAt('/en/tutorials/train-ref2va-lora/')
    const short = screen.getByRole('navigation', { name: 'On this page' })
    expect(within(short).queryByRole('link', { name: 'Commands' })).not.toBeInTheDocument()
    expect(within(short).queryByRole('link', { name: 'Steps' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('can jump to the same chapter again after scrolling away on mobile', () => {
    renderAt('/tutorials/mac-native/')
    const select = screen.getByRole('combobox', { name: '本篇目录' })
    const steps = document.getElementById('steps')!
    steps.scrollIntoView = vi.fn()
    fireEvent.change(select, { target: { value: 'steps' } })
    expect(window.location.hash).toBe('#steps')
    expect(steps.scrollIntoView).not.toHaveBeenCalled()
    fireEvent.change(select, { target: { value: 'steps' } })
    expect(steps.scrollIntoView).toHaveBeenCalledOnce()
  })

  it('saves and resets step completion per tutorial across reloads and languages', () => {
    renderAt('/tutorials/mac-native/')
    const first = screen.getAllByRole('checkbox')[0]
    expect(first).toHaveAccessibleName()
    fireEvent.click(first)
    expect(screen.getByRole('progressbar', { name: '学习进度' })).toHaveValue(1)
    expect(first).toBeChecked()

    cleanup()
    renderAt('/tutorials/official-deployment/')
    expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked()
    cleanup()
    renderAt('/en/tutorials/mac-native/')
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Reset progress' }))
    expect(screen.getByRole('progressbar')).toHaveValue(0)
    cleanup()
    renderAt('/tutorials/mac-native/')
    expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked()
  })

  it('keeps the checklist usable when the browser blocks local storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    renderAt('/tutorials/official-deployment/')
    const first = screen.getAllByRole('checkbox')[0]
    fireEvent.click(first)
    expect(first).toBeChecked()
    act(() => {
      window.history.pushState(null, '', '#commands')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked()
    fireEvent.click(first)
    expect(first).not.toBeChecked()
  })

  it('shares hardware filters across both learning tracks and retains the chosen track on refresh', () => {
    const view = renderAt('/tutorials/?track=run')
    expect(document.querySelectorAll('.foundation-route-card')).toHaveLength(tutorialGuides.filter(item => ['setup', 'project'].includes(item.guideType) && item.learningTrack === 'run' && item.evidence.status === 'active').length)
    expect(screen.queryByRole('heading', { name: 'H3 Prompt：把镜头、对白与声音写清楚' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apple Silicon' }))
    expect(within(screen.getByRole('region', { name: '第一次使用 H3' })).getByRole('link', { name: /Apple Silicon/ })).toBeInTheDocument()
    expect(window.location.search).toContain('track=run')
    view.unmount()
    renderAt('/tutorials/?track=create')
    expect(document.querySelectorAll('.foundation-route-card')).toHaveLength(projectTutorials.filter(item => item.learningTrack === 'create').length)
  })

  it('shows dated source evidence, chapters and case links without claiming a generation test', () => {
    const view = renderAt('/tutorials/nvidia-comfyui/')
    expect(screen.getByRole('heading', { name: '视频章节' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /26:11/ })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=G3YHSvXZP_g&t=1571')
    expect(screen.getByText('未进行生成实测')).toBeInTheDocument()
    expect(screen.getByText('适用版本')).toBeInTheDocument()
    view.unmount()
    renderAt('/en/tutorials/train-ref2va-lora/')
    expect(screen.getByRole('status')).toHaveTextContent('needs review')
    expect(screen.queryByRole('heading', { name: 'Commands' })).not.toBeInTheDocument()
  })

  it('publishes Tutorials and FAQ as standalone pages', () => {
    const tutorials = renderAt('/tutorials/')
    expect(screen.getByRole('heading', { name: 'MiniMax H3 教程' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '第一次使用，从这里开始' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '直接做一个作品' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '更多教程' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '第一次使用 H3' })).getByRole('link', { name: /NVIDIA/ })).toHaveAttribute('href', '/tutorials/official-deployment/')
    const spotlightIds = new Set(selectTutorialSpotlights(tutorialGuides as unknown as TutorialGuide[], Date.now()).map((item) => item.id))
    expect(document.querySelectorAll('.foundation-route-card')).toHaveLength(tutorialGuides.filter((item) => item.evidence.status === 'active' && (item.guideType === 'project' || spotlightIds.has(item.id))).length)
    expect(screen.getAllByRole('link', { name: /阅读全文/ }).length).toBeGreaterThan(10)
    expect(screen.getByRole('button', { name: '长文 2' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('heading', { name: '先看 MiniMax H3 的真实效果。' })).not.toBeInTheDocument()
    tutorials.unmount()

    renderAt('/faq/')
    expect(screen.getByRole('heading', { name: '先把边界讲清楚。' })).toBeInTheDocument()
    expect(screen.getByText('这里收录什么？')).toBeInTheDocument()
    expect(screen.getByText('这里展示的 Prompt 会被修改吗？')).toBeInTheDocument()
    expect(screen.queryByText('打开官方仓库')).not.toBeInTheDocument()
  }, 15_000)

  it('redirects retired creator profiles to localized case search while preserving filters', () => {
    renderAt('/en/creators/icreat_ai/?prompt=1')
    expect(window.location.pathname).toBe('/en/')
    expect(new URLSearchParams(window.location.search).get('q')).toBe('icreat_ai')
    expect(new URLSearchParams(window.location.search).get('prompt')).toBe('1')
    expect(document.querySelectorAll('.case-card:not(.case-card-skeleton)').length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'Creators' })).not.toBeInTheDocument()
    expect(document.querySelector('.creator-grid')).not.toBeInTheDocument()
  })

  it('uses the complete fixed taxonomy with facet counts, disabled zero values, and URL restoration', () => {
    renderAt('/?category=comparison&style=photoreal&scene=city')
    const details = document.querySelector('.advanced-filters') as HTMLDetailsElement
    details.open = true

    const panel = document.querySelector('.advanced-filters .filter-panel') as HTMLElement
    expect(within(panel).getByRole('button', { name: /模型对比/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel).getByRole('button', { name: /照片级写实/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel).getByRole('button', { name: /城市街景/ })).toHaveAttribute('aria-pressed', 'true')
    expect(panel.querySelectorAll('[data-filter-kind="category"] button')).toHaveLength(11)
    expect(panel.querySelectorAll('[data-filter-kind="style"] button')).toHaveLength(13)
    expect(panel.querySelectorAll('[data-filter-kind="scene"] button')).toHaveLength(15)
    const categoryGroup = panel.querySelector('[data-filter-kind="category"]') as HTMLElement
    expect(within(categoryGroup).getByRole('button', { name: /舞蹈/ })).toBeDisabled()
    expect(within(categoryGroup).getByRole('button', { name: /^全部/ })).not.toBeDisabled()
    expect(window.location.search).toContain('category=comparison')
    expect(window.location.search).toContain('style=photoreal')
    expect(window.location.search).toContain('scene=city')
  })

  it('removes illegal taxonomy URL values and preserves valid ones during language switching', () => {
    renderAt('/?category=not-real&style=anime&scene=not-real')
    expect(window.location.search).toBe('?style=anime')
    fireEvent.click(screen.getByRole('link', { name: '切换到英文' }))
    expect(window.location.pathname).toBe('/en/')
    expect(window.location.search).toBe('?style=anime')
  })

  it('filters tutorial routes without mixing them into the case catalog', () => {
    renderAt('/tutorials/')
    fireEvent.click(screen.getByRole('button', { name: '长视频' }))
    expect(screen.getByRole('heading', { name: 'H3 WebUI：Motion Context + 内置升频' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '4070 12GB：三段约 5 秒续接成 13 秒角色舞蹈' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Mac Studio 上用 Phosphene 跑 Turbo' })).not.toBeInTheDocument()
  })

  it('includes setup tutorials in filtered results and allows clearing every empty search', () => {
    renderAt('/tutorials/')
    const input = document.querySelector('.tutorial-search input') as HTMLInputElement
    fireEvent.change(input, { target: { value: '云端免部署' } })
    expect(document.querySelectorAll('.foundation-route-card, .community-tutorial-card')).toHaveLength(1)
    expect(document.querySelector('.tutorial-controls')!.compareDocumentPosition(document.querySelector('.foundation-route-card')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('.tutorial-empty')).not.toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'no-such-tutorial-xyz' } })
    const empty = document.querySelector('.tutorial-empty') as HTMLElement
    fireEvent.click(within(empty).getByRole('button'))
    expect(input.value).toBe('')
    expect(document.querySelector('.tutorial-empty')).not.toBeInTheDocument()
  })

  it('shows the latest tutorial release and upgrades an old snapshot URL', () => {
    // Keep the release fixture inside the 14-day author spotlight window.
    vi.spyOn(Date, 'now').mockReturnValue(Math.max(...latestTutorials.map(item => Date.parse(item.addedAt))))
    renderAt('/tutorials/?added=unseen&since=2026-08-22T00%3A00%3A00.000Z')

    expect(releaseChip()).toHaveAttribute('aria-pressed', 'true')
    expect(releaseChip()).toHaveTextContent(`本次新增${latestTutorials.length}`)
    const releaseSpotlightIds = new Set(selectTutorialSpotlights(latestTutorials as unknown as TutorialGuide[], Date.now()).map((item) => item.id))
    const releasePractical = latestTutorials.filter((item) => item.evidence.status === 'active' && (item.guideType === 'project' || item.guideType === 'setup' || releaseSpotlightIds.has(item.id)))
    expect(screen.getByRole('heading', { name: releasePractical.some((item) => item.guideType === 'setup') ? '入门与实战教程' : '直接做一个作品' })).toBeInTheDocument()
    expect(screen.getAllByText('新收录')).toHaveLength(latestTutorials.length)
    expect(document.querySelectorAll('.foundation-route-card')).toHaveLength(releasePractical.length)
    expect(window.location.search).toBe('?added=release')
    expect(window.localStorage.getItem('minimax-h3-tutorials-seen-through-v2')).toBeNull()

    cleanup()
    renderAt('/tutorials/')
    expect(within(screen.getByRole('group', { name: '本站收录时间' })).getByRole('button', { name: /^全部$/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByText('新收录')).toHaveLength(latestTutorials.length)
  })

  it('filters community tutorials by hardware and keeps the source behind the internal guide', () => {
    renderAt('/tutorials/')
    fireEvent.click(screen.getByRole('button', { name: '8GB 显存' }))
    expect(screen.getByRole('heading', { name: '4-bit + DiffSynth：最低 8GB 显存路线' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'RTX 4080 16GB：Pruned + INT8 低显存部署' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '4-bit + DiffSynth：最低 8GB 显存路线' })).toHaveAttribute(
      'href', '/tutorials/four-bit-eight-gb/',
    )
  })

  it('publishes a bilingual ecosystem page with dated Star snapshots', () => {
    renderAt('/tutorials/ecosystem/')
    expect(screen.getByRole('heading', { name: '教程与工具生态' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'MiniMax-AI / MiniMax-H3' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'OpenMontage' })).toBeInTheDocument()
    expect(screen.getAllByText(/Star 快照: 2026-08-23/).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /站内对应教程/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: '切换到英文' })).toHaveAttribute('href', '/en/tutorials/ecosystem/')
  })

  it('searches community guides and opens a source-checked detail page', () => {
    renderAt('/tutorials/')
    fireEvent.change(screen.getByPlaceholderText('搜索硬件、能力或工作流…'), { target: { value: 'Ref2VA LoRA' } })
    expect(screen.getByRole('heading', { name: 'H3 Ref2VA LoRA：用 AI Toolkit 训练视频 LoRA' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '从零装机到第一条带声视频' })).not.toBeInTheDocument()

    cleanup()
    renderAt('/tutorials/mac-native/')
    expect(screen.getByRole('heading', { name: 'Mac 从零运行 H3：纯 C + Metal' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '命令' })).toBeInTheDocument()
    expect(screen.getByText('make -j8 && mkdir -p outputs')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /查看参考资料/ })).toHaveAttribute('href', 'https://github.com/antirez/h3.c')
    expect(screen.getByRole('heading', { name: '完成标准' })).toBeInTheDocument()
    expect(screen.getAllByText(/outputs\/fox-fast\.mp4/).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('heading', { name: '预期结果' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '故障排查' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /复制命令/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: '相关工具与资源' })).toBeInTheDocument()
  })

  it('retains the captured original and hides placeholder steps for short guides', async () => {
    const original = (await import('../data/tutorial-originals/train-ref2va-lora.json')).default
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => (
      String(input).endsWith('/data/tutorial-originals/train-ref2va-lora.json')
        ? new Response(JSON.stringify(original), { status: 200, headers: { 'Content-Type': 'application/json' } })
        : new Response('{}', { status: 404 })
    ))
    renderAt('/tutorials/train-ref2va-lora/')
    expect(await screen.findByRole('heading', { name: 'Ostris 的原帖' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByText('1 / 5')).toBeInTheDocument()
    expect(document.querySelectorAll('.original-video video')).toHaveLength(5)
    expect(document.querySelector('.original-video video')).toHaveAttribute('src', expect.stringMatching(/^\/media\/tutorial-\d+\.mp4$/))
    expect(document.querySelector('.original-youtube iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/8Ug0dA4jXyY')
    expect(screen.getByRole('link', { name: /作者申请更正或下架/ })).toHaveAttribute('href', '/contact/#copyright')
    expect(screen.getByRole('heading', { name: '快速判断' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '执行步骤' })).not.toBeInTheDocument()
    fetchSpy.mockRestore()
  })

  it('lists skill packages with install commands and filters official ones', async () => {
    const skills = (await import('../data/skills.json')).default
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => (
      String(input).endsWith('/data/skills.json') ? new Response(JSON.stringify(skills), { status: 200 }) : new Response('{}', { status: 404 })
    ))
    renderAt('/skills/')
    expect(await screen.findByRole('heading', { name: 'MiniMax H3 Skills', level: 1 }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skills' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('article')).toHaveLength(skills.length)
    expect(screen.getByRole('button', { name: '复制安装命令: npx skills add MiniMax-AI/MiniMax-H3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '复制安装命令: npx skills add https://github.com/MiniMax-AI/cli/tree/main/skill/h3-video' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '复制安装命令: npx skills add T8mars/minimax-h3-prompt-skill-T8' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '官方' }))
    expect(screen.getAllByRole('article')).toHaveLength(skills.filter((item) => item.official).length)
    fetchSpy.mockRestore()
  })

  it('reproduces every SKILL.md of a package with anchors that match the sidebar', async () => {
    const skills = (await import('../data/skills.json')).default
    const original = (await import('../data/skill-originals/minimax-h3-official.json')).default
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/data/skills.json')) return new Response(JSON.stringify(skills), { status: 200 })
      if (url.endsWith('/data/skill-originals/minimax-h3-official.json')) return new Response(JSON.stringify(original), { status: 200 })
      return new Response('{}', { status: 404 })
    })
    renderAt('/skills/minimax-h3-official/')
    expect(await screen.findByRole('heading', { name: 'MiniMax H3 official skills', level: 2 }, { timeout: 8000 })).toBeInTheDocument()
    expect(document.querySelectorAll('.original-thread > li')).toHaveLength(9)
    expect(document.getElementById('skill-h3-prompt-writing')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'h3-prompt-writing' })).toHaveAttribute('href', '#skill-h3-prompt-writing')
    expect(screen.getByRole('link', { name: /返回 Skills/ })).toHaveAttribute('href', '/skills/')
    fetchSpy.mockRestore()
  })

  it('anchors the only skill of a single-skill package', async () => {
    const skills = (await import('../data/skills.json')).default
    const original = (await import('../data/skill-originals/h3lite.json')).default
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/data/skills.json')) return new Response(JSON.stringify(skills), { status: 200 })
      if (url.endsWith('/data/skill-originals/h3lite.json')) return new Response(JSON.stringify(original), { status: 200 })
      return new Response('{}', { status: 404 })
    })
    renderAt('/skills/h3lite/')
    expect(await screen.findByRole('heading', { name: 'h3lite', level: 2 }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'h3lite' })).toHaveAttribute('href', '#skill-h3lite')
    expect(document.getElementById('skill-h3lite')).not.toBeNull()
    fetchSpy.mockRestore()
  })

  it('ignores a format in the URL that has no tutorials', () => {
    renderAt('/tutorials/?format=video')
    expect(screen.getByRole('button', { name: '全部形式' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('link', { name: /阅读全文/ }).length).toBeGreaterThan(10)
  })

  it('filters tutorials by source format and keeps the choice in the URL', () => {
    renderAt('/tutorials/')
    fireEvent.click(screen.getByRole('button', { name: `开源仓库 ${tutorialGuides.filter((item) => item.source.platform === 'github').length}` }))
    expect(window.location.search).toContain('format=repository')
    expect(screen.getByRole('heading', { name: 'Mac 从零运行 H3：纯 C + Metal' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '从零装机到第一条带声视频' })).not.toBeInTheDocument()
  })

  it('distinguishes terminal commands from file paths and embeds an original walkthrough', () => {
    renderAt('/tutorials/official-deployment/')
    expect(screen.getAllByText('文件路径').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /复制路径/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /复制命令: python --version/ })).toBeInTheDocument()

    cleanup()
    renderAt('/tutorials/minimax-director-timeline/')
    expect(screen.getByRole('heading', { name: '原作者视频演示' })).toBeInTheDocument()
    expect(screen.getByTitle(/视频演示/)).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/XIKDfvoFcCY')
  })

  it('copies an AI task package and falls back to a manual text field', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    renderAt('/tutorials/mac-native/')
    fireEvent.click(screen.getByRole('button', { name: '复制给 AI' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce())
    expect(writeText.mock.calls[0][0]).toContain('目标:')
    expect(writeText.mock.calls[0][0]).toContain('https://github.com/antirez/h3.c')
    expect(writeText.mock.calls[0][0]).toContain('不得猜测缺失步骤')
    expect(screen.getByRole('button', { name: '已复制 AI 任务包' })).toBeInTheDocument()

    cleanup()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    renderAt('/tutorials/mac-native/')
    fireEvent.click(screen.getByRole('button', { name: '复制给 AI' }))
    expect((screen.getByRole('textbox', { name: '手动复制 AI 任务包' }) as HTMLTextAreaElement).value).toContain('执行约束')
  })

  it('renders a client-side 404 for an unknown tutorial slug', () => {
    renderAt('/tutorials/not-a-real-guide/')
    expect(screen.getByRole('heading', { name: '这篇教程不存在。' })).toBeInTheDocument()
  })
})

describe('language isolation', () => {
  it('renders the English home without duplicated Chinese case or interface copy', () => {
    renderAt('/en/')
    expect(document.documentElement).toHaveAttribute('lang', 'en')
    expect(screen.getByRole('heading', { name: 'See what MiniMax H3 actually makes.' })).toBeInTheDocument()
    expect(screen.getByText('After the Fleet Jumps')).toBeInTheDocument()
    expect(screen.queryByText('舰桥上的跃迁余震')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search cases, scenes, or creators…')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'With Prompt' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tutorials' })).toHaveAttribute('href', '/en/tutorials/')
    expect(screen.getByRole('link', { name: 'Switch to Chinese' })).toHaveAttribute('href', '/')
    expect(document.body.textContent).not.toMatch(/[\u3400-\u9fff]/u)
  })

  it('keeps the language switch on the equivalent standalone route', () => {
    renderAt('/en/tutorials/')
    expect(screen.getByRole('heading', { name: 'MiniMax H3 Tutorials' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Switch to Chinese' })).toHaveAttribute('href', '/tutorials/')
    expect(screen.queryByText('先选一条可靠起跑线。')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[\u3400-\u9fff]/u)
  })

  it('keeps the old toolkit URL as a client-side compatibility alias', () => {
    renderAt('/en/toolkit/')
    expect(screen.getByRole('heading', { name: 'MiniMax H3 Tutorials' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Switch to Chinese' })).toHaveAttribute('href', '/tutorials/')
  })

  it('keeps the language switch on the equivalent tutorial detail route', () => {
    renderAt('/en/tutorials/mac-native/')
    expect(screen.getByRole('heading', { name: 'Run H3 on Mac from zero with pure C + Metal' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Switch to Chinese' })).toHaveAttribute('href', '/tutorials/mac-native/')
    expect(screen.queryByText('Mac 从零运行 H3：纯 C + Metal')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[\u3400-\u9fff]/u)
  })

  it('keeps the English ecosystem route free of Chinese interface copy', () => {
    renderAt('/en/tutorials/ecosystem/')
    expect(screen.getByRole('heading', { name: 'Tutorial and Tool Ecosystem' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Switch to Chinese' })).toHaveAttribute('href', '/tutorials/ecosystem/')
    expect(document.body.textContent).not.toMatch(/[\u3400-\u9fff]/u)
  })

  it('localizes the hosted player and keeps the English X source button', async () => {
    renderAt('/en/')
    fireEvent.change(screen.getByPlaceholderText('Search cases, scenes, or creators…'), {
      target: { value: 'rewinds' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'View details for The Diner That Rewinds' }))
    expect(screen.getByText('Loading hosted video…')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open original post on X/ })).toHaveAttribute(
      'href',
      'https://x.com/icreat_ai/status/2085297962977227011',
    )
    expect(screen.queryByText('餐厅时间冻结与逆向复原')).not.toBeInTheDocument()
  })

  it('localizes the no-prompt state without exposing a fake prompt field', () => {
    const view = renderAt('/en/')
    fireEvent.change(screen.getByPlaceholderText('Search cases, scenes, or creators…'), {
      target: { value: 'YukYuk' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'View details for Same Prompt: H3 vs Seedance 2' }))

    expect(screen.getByText('A complete Prompt has not been collected here. This page shows the video and public details only.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy Prompt' })).not.toBeInTheDocument()
    expect(view.container.querySelector('.dialog-copy pre')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[\u3400-\u9fff]/u)
    expect(screen.getByText('Loading hosted video…')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open original post on X/ })).toHaveAttribute(
      'href',
      'https://x.com/YukYukID/status/2085553970702074050',
    )
  })
})

describe('shareable filters', () => {
  it.each(['category=comparison', 'style=photoreal', 'scene=city', 'category=invalid', 'q=H3', 'duration=OVER_15'])('does not attach a personal time window to %s', (filter) => {
    renderAt(`/?${filter}`)
    expect(new URLSearchParams(window.location.search).get('added')).not.toBe('release')
  })

  it('restores search and duration from a shared URL and popstate', () => {
    renderAt('/?q=starship&duration=OVER_15')
    expect(screen.getByRole('textbox')).toHaveValue('starship')
    act(() => {
      window.history.pushState({}, '', '/?q=ramen&duration=UP_TO_5')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getByRole('textbox')).toHaveValue('ramen')
    expect(new URLSearchParams(window.location.search).get('duration')).toBe('UP_TO_5')
  })
})
