/**
 * The settings-facing catalog projection: what the page shows, and what it can
 * say about each model without asking the Host again.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { catalogReading } from '../src/catalog/reading.ts'
import { parseCatalogReading } from '../src/catalog/contract.ts'
import { OpencodeGoCatalog } from '../src/catalog/index.ts'
import { offlineDocument, startMockGateway, stubModelsDev, modelsDevDocument } from './mock-gateway.ts'
import type { MockGateway } from './mock-gateway.ts'

const gateways: MockGateway[] = []
afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.close()))
})

async function gateway(options?: Parameters<typeof startMockGateway>[0]): Promise<MockGateway> {
  const started = await startMockGateway(options)
  gateways.push(started)
  return started
}

const DEFAULTS = { contextWindow: 262_144, maxTokens: 32_768, input: ['text'] as const }

describe('settings catalog reading', () => {
  it('keeps unconfigurable models visible, counts what the page shows, and sorts new first', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'glm-5', 'brand-new', 'broken'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
      'glm-5': { name: 'GLM-5', reasoning: true, status: 'deprecated', limit: { context: 1000, output: 100 } },
      'brand-new': { name: 'Brand New', reasoning: true, release_date: '2026-09-23', limit: { context: 1000, output: 100 } },
      broken: { name: 'Broken', reasoning: true },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL,
        refreshMs: 60_000,
        defaults: DEFAULTS,
        overrides: { broken: 'nonsense' },
        readDocument: offlineDocument(),
      })
      const snapshot = await catalog.snapshot()
      // The clock is injected: `brand-new` shipped 2026-09-23 and the "newly
      // shipped" window is seven days, so an un-injected reading silently
      // reclassifies it once the wall clock passes 2026-09-30.
      const reading = catalogReading(snapshot, {}, undefined, Date.parse('2026-09-26T00:00:00Z'))
      expect(reading.stale).toBe(false)
      expect(reading.models.map(model => model.id)).toEqual(['brand-new', 'glm-5.3', 'broken', 'glm-5'])
      expect(reading.counts).toEqual({ total: 4, enabled: 2, deprecated: 1, unconfigured: 1, inferred: 0 })
      expect(reading.models.find(model => model.id === 'broken')?.configurationMissing).toContain('nonsense')
      expect(reading.models.find(model => model.id === 'brand-new')?.protocolSource).toBeDefined()
      // An explicit switch flips the enabled count without touching the list.
      expect(catalogReading(snapshot, { 'glm-5': true }).counts.enabled).toBe(3)
    } finally {
      stub.restore()
    }
  })

  it('marks the recommended few when nobody configured switches', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'glm-5'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
      'glm-5': { name: 'GLM-5', reasoning: true, status: 'deprecated', limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL,
        refreshMs: 60_000,
        defaults: DEFAULTS,
        overrides: {},
        readDocument: offlineDocument(),
      })
      const snapshot = await catalog.snapshot()
      const reading = catalogReading(snapshot, {})
      // Neither id carries a transcribed quota, so the default keeps the
      // non-deprecated one; an explicit switch still wins either way.
      expect(reading.models.find(model => model.id === 'glm-5.3')?.recommended).toBe(true)
      expect(reading.models.find(model => model.id === 'glm-5')?.recommended).toBe(false)
      expect(reading.counts.enabled).toBe(1)
      expect(catalogReading(snapshot, { 'glm-5.3': false }).counts.enabled).toBe(0)
    } finally {
      stub.restore()
    }
  })

  it('carries declared input modalities to the page and omits the unstated ones', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'kimi-k3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': {
        name: 'GLM-5.3', reasoning: true,
        modalities: { input: ['text', 'image', 'audio'] },
        limit: { context: 1000, output: 100 },
      },
      'kimi-k3': { name: 'Kimi K3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL, refreshMs: 60_000, defaults: DEFAULTS, overrides: {},
        readDocument: offlineDocument(),
      })
      const reading = catalogReading(await catalog.snapshot(), {})
      const declared = reading.models.find(model => model.id === 'glm-5.3')!
      expect(declared.inputModalities).toEqual(['text', 'image', 'audio'])
      // Silence travels as an absent key, not as an empty list: the client
      // asks for the key before it renders a line.
      const partial = reading.models.find(model => model.id === 'kimi-k3')!
      expect(Object.hasOwn(partial, 'inputModalities')).toBe(false)
    } finally {
      stub.restore()
    }
  })

  it('marks a retained reading stale and names the failure', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({ baseURL: server.baseURL, refreshMs: 60_000, defaults: DEFAULTS, overrides: {}, readDocument: offlineDocument() })
      await catalog.snapshot()
      // Fail the live listing rather than closing the socket: a closed port
      // races the HTTP client's keep-alive pool and occasionally completes.
      server.setListingStatus(500)
      const stale = await catalog.snapshot(true)
      const reading = catalogReading(stale, {}, 'the live model listing is unreachable')
      expect(reading.stale).toBe(true)
      expect(reading.error).toBe('the live model listing is unreachable')
      expect(reading.models).toHaveLength(1)
    } finally {
      stub.restore()
    }
  })

  it('takes the Go-tier allowance from the gateway listing ahead of document and seed', async () => {
    const server = await gateway({
      listing: ['glm-5.3', 'beam-free'],
      listingDetail: [
        {
          id: 'glm-5.3', object: 'model', created: 0, owned_by: 'opencode',
          go: { monthly_usage: { go: 42, 'go-plus': 200, 'go-teams': 500 } },
        },
        { id: 'beam-free', object: 'model', created: 0, owned_by: 'opencode', go: { monthly_usage: null } },
      ],
    })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
      'beam-free': { name: 'Beam Free', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL, refreshMs: 60_000, defaults: DEFAULTS, overrides: {},
        readDocument: offlineDocument({ 'glm-5.3': { monthlyUsd: 15 } }),
      })
      const reading = catalogReading(await catalog.snapshot(), {})
      // 网关一手数字既压过文档的 15，也压过种子的 15；保留三档供套餐切换。
      expect(reading.quotaSource).toBe('gateway')
      expect(reading.models.find(model => model.id === 'glm-5.3')?.goQuota).toEqual({
        monthlyUsd: 42,
        byPlan: { go: 42, 'go-plus': 200, 'go-teams': 500 },
      })
      // 免费模型在网关里是 null，展示为无上限，且没有请求数可供展示。
      expect(reading.models.find(model => model.id === 'beam-free')?.goQuota).toEqual({ monthlyUsd: 'unlimited' })
      expect(JSON.stringify(reading)).not.toContain('monthlyRequests')
    } finally {
      stub.restore()
    }
  })

  it('takes allowances and the documented protocol from the live document', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'mystery-model'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL, refreshMs: 60_000, defaults: DEFAULTS, overrides: {},
        readDocument: offlineDocument(
          { 'glm-5.3': { monthlyUsd: 15 } },
          { 'mystery-model': 'anthropic-messages' },
        ),
      })
      const reading = catalogReading(await catalog.snapshot(), {})
      expect(reading.quotaSource).toBe('document')
      expect(reading.models.find(model => model.id === 'glm-5.3')?.goQuota)
        .toEqual({ monthlyUsd: 15 })
      // No installed entry and no models.dev record: the provider's own
      // endpoint table outranks the family guess.
      expect(reading.models.find(model => model.id === 'mystery-model')?.protocolSource).toBe('document')
    } finally {
      stub.restore()
    }
  })

  it('falls back to the frozen seed when no document has ever been read', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL, refreshMs: 60_000, defaults: DEFAULTS, overrides: {},
        readDocument: async () => { throw new Error('the document is unreachable') },
      })
      const reading = catalogReading(await catalog.snapshot(), {})
      // A cold start with no network still answers for the models the seed
      // lists, and the source says where those numbers came from.
      expect(reading.quotaSource).toBe('seed')
      expect(reading.models.find(model => model.id === 'glm-5.3')?.goQuota)
        .toEqual({ monthlyUsd: 15 })
    } finally {
      stub.restore()
    }
  })

  it('keeps the last parsed document when a refetch fails', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    let failing = false
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL, refreshMs: 0, defaults: DEFAULTS, overrides: {},
        readDocument: async () => {
          if (failing) throw new Error('the document is gone')
          return { quotas: new Map([['glm-5.3', { monthlyUsd: 15 }]]), protocols: new Map() }
        },
      })
      expect(catalogReading(await catalog.snapshot(), {}).quotaSource).toBe('document')
      failing = true
      const stale = catalogReading(await catalog.snapshot(true), {})
      expect(stale.quotaSource).toBe('document')
      expect(stale.models.find(model => model.id === 'glm-5.3')?.goQuota).toEqual({ monthlyUsd: 15 })
    } finally {
      stub.restore()
    }
  })

  it('round-trips through the wire validator', () => {
    const reading = {
      models: [{ id: 'glm-5.3', name: 'GLM-5.3', contextWindow: 1000, maxTokens: 100, protocolSource: 'builtin' as const, assumedLimits: false, recommended: true }],
      stale: false,
      degradations: [],
      fetchedAtMs: 1,
      quotaSource: 'seed' as const,
      counts: { total: 1, enabled: 1, deprecated: 0, unconfigured: 0, inferred: 0 },
    }
    expect(parseCatalogReading(reading)).toEqual(reading)
    expect(() => parseCatalogReading({ ...reading, counts: { total: -1 } })).toThrow(/invalid catalog count/)
    expect(() => parseCatalogReading({ ...reading, models: [{ name: 'no id' }] })).toThrow(/invalid catalog model/)
  })

  it('reports a degraded source instead of reading as complete', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL,
        refreshMs: 60_000,
        defaults: DEFAULTS,
        overrides: {},
        readDocument: async () => { throw new Error('the document moved') },
      })
      const reading = catalogReading(await catalog.snapshot(true), {})
      // A degraded reading that looks whole is the one state a user cannot
      // act on: the protocol is a guess and the thinking levels are missing,
      // and neither says so.
      expect(reading.degradations.map(degradation => degradation.source)).toContain('document')
      expect(reading.degradations[0]?.reason).toMatch(/the document moved/)
    } finally {
      stub.restore()
    }
  })
})
