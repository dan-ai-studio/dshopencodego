/**
 * Settings-page controller: the write path, its coalescing, its refusals, and
 * its read-only degradation. These are the behaviours a human would notice as
 * "it saved", "it lagged" or "it lied", so they are asserted against fake
 * remotes rather than a browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SectionController, API_KEY_REF, FOLLOW_UP_MS, VISIBILITY_WRITE_DELAY_MS } from '../src/client/Section.tsx'
import type { SectionServices, SettingsScopeLike } from '../src/client/Section.tsx'
import { MAX_KEEP_ALIVE_TIMEOUT_MS } from '../src/config.ts'
import { DEFAULT_REQUEST_LOG_MAX_ENTRIES, MAX_REQUEST_LOG_MAX_ENTRIES, MIN_REQUEST_LOG_MAX_ENTRIES } from '../src/config.ts'
import type { CatalogReading } from '../src/catalog/contract.ts'

const READING: CatalogReading = {
  models: [
    { id: 'glm-5.3', name: 'GLM-5.3', protocolSource: 'builtin', assumedLimits: false },
    { id: 'glm-5', name: 'GLM-5', deprecated: true },
  ],
  stale: false,
  degradations: [],
  fetchedAtMs: 1,
  quotaSource: 'seed',
  counts: { total: 2, enabled: 1, deprecated: 1, unconfigured: 0, inferred: 0 },
}

interface Harness {
  readonly services: SectionServices
  readonly writes: Array<{ field: string; value: unknown }>
  readonly setWritable: (writable: boolean) => void
  readonly setVisibilityValue: (value: Record<string, boolean>) => void
  readonly failRefresh: () => void
}

function harness(options: {
  withScope?: boolean
  rejectWrites?: boolean
  rejectFirstWrite?: boolean
  /** Override the catalog reading the fake Host hands out. */
  reading?: () => CatalogReading
} = {}): Harness {
  const writes: Array<{ field: string; value: unknown }> = []
  let writable = true
  let visibility: Record<string, boolean> = { 'glm-5': true }
  let refreshFails = false
  const listeners = new Set<() => void>()
  const scope: SettingsScopeLike = {
    getSnapshot: () => ({
      status: 'ready',
      value: { modelVisibility: visibility, refreshMinutes: 60 },
      revision: 1,
      writable,
    }),
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    set: async (field, value) => {
      writes.push({ field, value })
      if (options.rejectWrites === true) return false
      if (options.rejectFirstWrite === true && writes.length === 1) return false
      return true
    },
  }
  const services: SectionServices = {
    remote: {
      opencodeGoCatalog: {
        read: async () => ({ ok: true, value: options.reading === undefined ? READING : options.reading() }),
        refresh: async () => (refreshFails
          ? { ok: false, error: new Error('the listing is unreachable') as never }
          : { ok: true, value: READING }),
      },
      credentials: {
        describe: async () => ({ ok: true, value: { [API_KEY_REF]: { configured: true } } }),
        set: async () => ({ ok: true, value: undefined }),
        unset: async () => ({ ok: true, value: undefined }),
      },
      opencodeGoUpdate: {
        readUpdate: async () => ({ ok: true, value: { current: '0.1.22', latest: '0.1.22', available: false, checkedAt: 0, checked: true } }),
        refreshUpdate: async () => ({ ok: true, value: { current: '0.1.22', latest: '0.1.22', available: false, checkedAt: 0, checked: true } }),
      },
    },
    pluginManager: {
      current: {
        inspect: async () => ({}),
        removeBundle: async () => ({ ok: true, value: {} }),
        installBundle: async () => ({ ok: true, value: { application: 'applied' } }),
      },
    },
    scope: options.withScope === false ? undefined : scope,
  }
  return {
    services,
    writes,
    setWritable: (next) => {
      writable = next
      for (const listener of listeners) listener()
    },
    setVisibilityValue: (next) => {
      visibility = next
      for (const listener of listeners) listener()
    },
    failRefresh: () => { refreshFails = true },
  }
}

/** Let the controller's constructor-time reads settle. */
const settle = async (): Promise<void> => { await vi.advanceTimersByTimeAsync(0) }

/** Drive the coalescing window so the pending write reaches the fake scope. */
const flushWrites = async (): Promise<void> => { await vi.advanceTimersByTimeAsync(VISIBILITY_WRITE_DELAY_MS + 50) }

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('settings controller', () => {
  it('publishes a flip immediately and coalesces a burst into one write', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    controller.setVisibility('glm-5.3', true)
    // The switch state is visible before any write happens.
    expect(controller.snapshot().settings?.modelVisibility).toEqual({ 'glm-5': true, 'glm-5.3': true })
    expect(test.writes).toHaveLength(0)
    controller.setVisibility('glm-5', false)
    await flushWrites()
    // One write carrying the final dict, not one per click.
    expect(test.writes).toEqual([{ field: 'modelVisibility', value: { 'glm-5': false, 'glm-5.3': true } }])
  })

  it('writes the whole visibility dict so untouched switches survive', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    controller.setVisibility('glm-5.3', true)
    await flushWrites()
    expect(test.writes).toEqual([{ field: 'modelVisibility', value: { 'glm-5': true, 'glm-5.3': true } }])
    controller.setVisibility('glm-5', false)
    await flushWrites()
    expect(test.writes.at(-1)).toEqual({ field: 'modelVisibility', value: { 'glm-5': false, 'glm-5.3': true } })
  })

  it('select-all skips deprecated models and select-none clears everything', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    // A deprecated model arrives switched off; select-all must leave it off.
    test.setVisibilityValue({ 'glm-5': false })
    controller.setAllVisibility(true)
    await flushWrites()
    expect(test.writes.at(-1)).toEqual({ field: 'modelVisibility', value: { 'glm-5': false, 'glm-5.3': true } })
    controller.setAllVisibility(false)
    await flushWrites()
    expect(test.writes.at(-1)).toEqual({ field: 'modelVisibility', value: { 'glm-5': false, 'glm-5.3': false } })
  })

  it('retries a refused write once and reports it only if the retry fails too', async () => {
    const test = harness({ rejectWrites: true })
    const controller = new SectionController(test.services)
    await settle()
    controller.setVisibility('glm-5.3', true)
    await flushWrites()
    // The original attempt plus the settle-the-race retry.
    expect(test.writes).toHaveLength(2)
    expect(controller.snapshot().writeFailure).toEqual({ kind: 'rejected' })
    expect(controller.snapshot().saving).toBe(false)
  })

  it('clears the failure when the retry lands', async () => {
    const test = harness({ rejectFirstWrite: true })
    const controller = new SectionController(test.services)
    await settle()
    controller.setVisibility('glm-5.3', true)
    await flushWrites()
    expect(test.writes).toHaveLength(2)
    expect(controller.snapshot().writeFailure).toBeUndefined()
    expect(controller.snapshot().settings?.modelVisibility).toEqual({ 'glm-5': true, 'glm-5.3': true })
  })

  it('narrows the list without writing anything to the Host', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    expect(controller.snapshot().filter).toMatchObject({ query: '', showDeprecated: false, onlyEnabled: false })
    controller.setFilter({ query: 'glm', showDeprecated: true, onlyEnabled: true, sort: 'name' })
    expect(controller.snapshot().filter).toMatchObject({
      query: 'glm', showDeprecated: true, onlyEnabled: true, sort: 'name',
    })
    await flushWrites()
    expect(test.writes).toHaveLength(0)
  })

  it('refuses an out-of-range refresh interval without writing', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    await controller.setRefreshMinutes(0)
    await controller.setRefreshMinutes(7 * 24 * 60 + 1)
    await controller.setRefreshMinutes(1.5)
    expect(test.writes).toHaveLength(0)
    await controller.setRefreshMinutes(30)
    expect(test.writes).toEqual([{ field: 'refreshMinutes', value: 30 }])
  })

  it('writes the idle time in milliseconds and refuses one out of range', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    // The page speaks in seconds and the setting is stored in milliseconds:
    // a person can tell whether a number of seconds is right, and a person
    // cannot tell whether a number of milliseconds is.
    await controller.setKeepAliveTimeoutSeconds(0)
    await controller.setKeepAliveTimeoutSeconds(MAX_KEEP_ALIVE_TIMEOUT_MS / 1000 + 1)
    await controller.setKeepAliveTimeoutSeconds(1.5)
    expect(test.writes).toHaveLength(0)
    await controller.setKeepAliveTimeoutSeconds(30)
    expect(test.writes).toEqual([{ field: 'keepAliveTimeoutMs', value: 30_000 }])
  })

  it('writes the connect timeout in milliseconds and refuses one out of range', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    await controller.setConnectTimeoutSeconds(0)
    await controller.setConnectTimeoutSeconds(1.5)
    await controller.setConnectTimeoutSeconds(2_147_484)
    expect(test.writes).toHaveLength(0)
    await controller.setConnectTimeoutSeconds(15)
    expect(test.writes).toEqual([{ field: 'connectTimeoutMs', value: 15_000 }])
  })

  it('exposes no image-budget setting at all', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    // The plugin names DSH's own budgets on the wire instead of offering a
    // preset, so the page has no such switch and nothing to write.
    expect(Object.hasOwn(controller.snapshot().settings ?? {}, 'imageBudgetPreset')).toBe(false)
  })

  it('leaves the request log off with a bounded retention unless told otherwise', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    // An old profile never wrote these fields, so the page must read as
    // off with the documented retention — not as missing.
    expect(controller.snapshot().settings).toMatchObject({
      requestLogEnabled: false,
      requestLogDebug: false,
      requestLogMaxEntries: DEFAULT_REQUEST_LOG_MAX_ENTRIES,
    })
    await controller.setRequestLogEnabled(true)
    await controller.setRequestLogDebug(true)
    expect(test.writes).toEqual([
      { field: 'requestLogEnabled', value: true },
      { field: 'requestLogDebug', value: true },
    ])
    expect(controller.snapshot().settings).toMatchObject({
      requestLogEnabled: true,
      requestLogDebug: true,
    })
  })

  it('writes the request-log retention in entries and refuses one out of range', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    await controller.setRequestLogMaxEntries(MIN_REQUEST_LOG_MAX_ENTRIES - 1)
    await controller.setRequestLogMaxEntries(MAX_REQUEST_LOG_MAX_ENTRIES + 1)
    await controller.setRequestLogMaxEntries(1.5)
    expect(test.writes).toHaveLength(0)
    await controller.setRequestLogMaxEntries(100)
    expect(test.writes).toEqual([{ field: 'requestLogMaxEntries', value: 100 }])
  })

  it('writes the Go plan and the gzip switch, defaults go-plan to Go', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    expect(controller.snapshot().settings).toMatchObject({ goPlan: 'go', requestGzip: true })
    await controller.setGoPlan('go-plus')
    await controller.setRequestGzip(false)
    expect(test.writes).toEqual([
      { field: 'goPlan', value: 'go-plus' },
      { field: 'requestGzip', value: false },
    ])
    expect(controller.snapshot().settings).toMatchObject({ goPlan: 'go-plus', requestGzip: false })
    await controller.setGoPlan('nonsense' as never)
    expect(test.writes).toHaveLength(2)
  })

  it('stays read-only when there is no settings surface', async () => {
    const test = harness({ withScope: false })
    const controller = new SectionController(test.services)
    await settle()
    expect(controller.snapshot().writable).toBe(false)
    expect(controller.snapshot().settings).toBeUndefined()
    controller.setVisibility('glm-5.3', true)
    controller.setAllVisibility(true)
    await controller.setRefreshMinutes(30)
    await flushWrites()
    expect(test.writes).toHaveLength(0)
  })

  it('tracks the switches the Host reports back', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    test.setVisibilityValue({ 'glm-5.3': false })
    expect(controller.snapshot().settings?.modelVisibility).toEqual({ 'glm-5.3': false })
    test.setWritable(false)
    expect(controller.snapshot().writable).toBe(false)
  })

  it('keeps the previous reading when a refresh fails, and says why', async () => {
    const test = harness()
    const controller = new SectionController(test.services)
    await settle()
    expect(controller.snapshot().reading?.counts.total).toBe(2)
    test.failRefresh()
    await controller.load(true)
    expect(controller.snapshot().reading?.counts.total).toBe(2)
    expect(controller.snapshot().failure).toBe('the listing is unreachable')
    expect(controller.snapshot().loading).toBe(false)
  })

  it('re-reads a stale catalog until it turns live, then stops', async () => {
    // A mount that starts while the Host is still refreshing would
    // otherwise show yesterday's date until the reader thought to refresh
    // by hand. The follow-ups are plain reads: the Host's own back-off
    // decides how often the gateway is really asked.
    const stale = { ...READING, cached: true as const }
    let reads = 0
    const test = harness({ reading: () => (++reads <= 2 ? stale : READING) })
    const controller = new SectionController(test.services)
    await settle()
    // The constructor's read answered stale and armed the follow-up.
    expect(controller.snapshot().reading?.cached).toBe(true)
    await vi.advanceTimersByTimeAsync(FOLLOW_UP_MS)
    await vi.advanceTimersByTimeAsync(FOLLOW_UP_MS)
    expect(reads).toBe(3)
    expect(controller.snapshot().reading?.cached).toBeUndefined()
    // Live now: the timer is gone, and no further read happens.
    await vi.advanceTimersByTimeAsync(4 * FOLLOW_UP_MS)
    expect(reads).toBe(3)
    controller.dispose()
  })

  it('keeps following through a failed poll without touching the page', async () => {
    const stale = { ...READING, cached: true as const }
    let reads = 0
    const test = harness({
      reading: () => {
        reads += 1
        if (reads === 2) throw new Error('the Host is unreachable')
        return stale
      },
    })
    const controller = new SectionController(test.services)
    await settle()
    expect(controller.snapshot().reading?.counts.total).toBe(2)
    // The failed follow-up neither clears the reading nor stops the watch.
    await vi.advanceTimersByTimeAsync(FOLLOW_UP_MS)
    expect(controller.snapshot().reading?.counts.total).toBe(2)
    await vi.advanceTimersByTimeAsync(FOLLOW_UP_MS)
    expect(reads).toBe(3)
    controller.dispose()
  })

  it('stops following when the page goes away', async () => {
    const stale = { ...READING, cached: true as const }
    let reads = 0
    const test = harness({ reading: () => { reads += 1; return stale } })
    const controller = new SectionController(test.services)
    await settle()
    expect(reads).toBe(1)
    controller.dispose()
    await vi.advanceTimersByTimeAsync(4 * FOLLOW_UP_MS)
    expect(reads).toBe(1)
  })
})
