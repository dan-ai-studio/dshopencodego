/**
 * Catalog contract: the four-level protocol ladder, online metadata parsing,
 * and the caching/failure behaviour of the live snapshot.
 *
 * The gateway is a real HTTP server and models.dev is intercepted at the fetch
 * boundary, so these tests exercise the same code path a session does.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getBuiltinModels } from '@earendil-works/pi-ai/providers/all'
import type { Api, Model } from '@earendil-works/pi-ai'
import { OpencodeGoCatalog, discoverCatalogModels } from '../src/catalog/index.ts'
import { readOnlineMetadata, toPiModel } from '../src/catalog/metadata.ts'
import { decideProtocol, inferProtocol, protocolOfNpm } from '../src/catalog/protocol.ts'
import { offlineDocument, startMockGateway, stubModelsDev, modelsDevDocument } from './mock-gateway.ts'
import type { MockGateway } from './mock-gateway.ts'

const DEFAULTS = { contextWindow: 262_144, maxTokens: 32_768, input: ['text'] as const }

const gateways: MockGateway[] = []
afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.close()))
})

async function gateway(options?: Parameters<typeof startMockGateway>[0]): Promise<MockGateway> {
  const started = await startMockGateway(options)
  gateways.push(started)
  return started
}

function catalogFor(baseURL: string, overrides: Record<string, string> = {}, observers = {}): OpencodeGoCatalog {
  return new OpencodeGoCatalog({
    baseURL,
    refreshMs: 60_000,
    defaults: DEFAULTS,
    overrides,
    observers,
    readDocument: offlineDocument({ 'glm-5.3': { monthlyUsd: 60 } }),
  })
}

describe('protocol ladder', () => {
  it('prefers the installed entry over the online hint', () => {
    expect(decideProtocol('minimax-m2.7', { builtin: 'openai-completions', online: 'anthropic-messages' }))
      .toEqual({ api: 'openai-completions', source: 'builtin' })
  })

  it('falls back to the online hint when nothing is installed', () => {
    expect(decideProtocol('minimax-m2.5', { online: 'anthropic-messages' }))
      .toEqual({ api: 'anthropic-messages', source: 'online' })
  })

  it('lets an explicit override win over every source', () => {
    expect(decideProtocol('glm-5', { builtin: 'openai-completions', online: 'anthropic-messages', override: 'openai-responses' }))
      .toEqual({ api: 'openai-responses', source: 'override' })
  })

  it('infers only the two families the installed catalog agrees on', () => {
    for (const id of ['grok-4.5', 'gpt-6-luna', 'muse-spark-1.4']) expect(inferProtocol(id)).toBe('openai-responses')
    // Qwen and MiniMax are deliberately not family rules: the catalog serves
    // qwen3.8-flash and minimax-m3 over messages while serving qwen3.6-plus,
    // qwen3.7-max and minimax-m2.7 over completions.
    for (const id of ['qwen3.9-max', 'minimax-m4', 'deepseek-flash', 'hy3-preview']) {
      expect(inferProtocol(id)).toBe('openai-completions')
    }
  })

  it('maps the three AI SDK package names models.dev uses', () => {
    expect(protocolOfNpm('@ai-sdk/anthropic')).toBe('anthropic-messages')
    expect(protocolOfNpm('@ai-sdk/openai')).toBe('openai-responses')
    expect(protocolOfNpm('@ai-sdk/openai-compatible')).toBe('openai-completions')
    expect(protocolOfNpm('@ai-sdk/google')).toBeUndefined()
    expect(protocolOfNpm(undefined)).toBeUndefined()
  })
})

describe('online metadata parsing', () => {
  const sources = { builtin: new Map(), defaults: DEFAULTS, overrides: {} }

  it('takes protocol, capacities, modalities, pricing and lifecycle from models.dev', () => {
    const { models, errors } = readOnlineMetadata(modelsDevDocument({
      'glm-5.3': {
        name: 'GLM-5.3', reasoning: true, modalities: { input: ['text', 'image'] },
        limit: { context: 1_000_000, output: 131_072 },
        cost: { input: 1.4, output: 4.4, cache_read: 0.26 },
        release_date: '2026-09-01', interleaved: { field: 'reasoning_content' },
        reasoning_options: [{ type: 'effort', values: ['low', 'high'] }],
      },
    }), sources)
    expect(errors.size).toBe(0)
    const facts = models.get('glm-5.3')!
    expect(facts).toMatchObject({
      api: 'openai-completions', protocolSource: 'online', contextWindow: 1_000_000, maxTokens: 131_072,
      input: ['text', 'image'], reasoning: true, deprecated: false, assumedLimits: false, releaseDate: '2026-09-01',
    })
    expect(facts.cost).toEqual({ input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 })
    expect(facts.compat).toMatchObject({
      supportsStore: false, maxTokensField: 'max_tokens', requiresReasoningContentOnAssistantMessages: true,
    })
    expect(facts.thinkingLevelMap).toMatchObject({ low: 'low', high: 'high', off: null })
  })

  it('exposes no level the document does not state', () => {
    // MiMo's document names no options at all. Inventing a level would put a
    // value on the wire the gateway may reject, so the model offers none and
    // the request carries no reasoning_effort.
    const builtin = new Map(getBuiltinModels('opencode-go').map(model => [model.id, model]))
    const { models } = readOnlineMetadata(modelsDevDocument({
      'mimo-v2.6-flash': {
        name: 'MiMo-V2.6-Flash', reasoning: true, reasoning_options: [],
        limit: { context: 1_048_576, output: 131_072 },
      },
    }), { ...sources, builtin })
    const facts = models.get('mimo-v2.6-flash')!
    expect(facts.thinkingLevelMap).toMatchObject({ off: null, minimal: null, low: null, medium: null, high: null })
  })

  it('takes levels only from stated effort values', () => {
    // A toggle says the model can think, not how the wire spells a level, so
    // it contributes nothing; the effort values beside it are kept verbatim.
    const { models } = readOnlineMetadata(modelsDevDocument({
      'qwen3.8-max': {
        name: 'Qwen3.8-Max', reasoning: true,
        reasoning_options: [{ type: 'toggle' }, { type: 'effort', values: ['low', 'medium', 'xhigh'] }, { type: 'budget_tokens' }],
      },
      'qwen3.7-max': {
        name: 'Qwen3.7-Max', reasoning: true,
        reasoning_options: [{ type: 'toggle' }, { type: 'budget_tokens' }],
      },
    }), sources)
    expect(models.get('qwen3.8-max')?.thinkingLevelMap).toMatchObject({ off: null, low: 'low', medium: 'medium', xhigh: 'xhigh' })
    expect(models.get('qwen3.7-max')?.thinkingLevelMap).toMatchObject({ off: null, low: null, medium: null, high: null })
  })

  it('keeps the installed level map when the document names no options', () => {
    // An absent `reasoning_options` list is silence, not "no levels": the
    // installed entry's map survives, so the settings page keeps offering the
    // levels the wire already accepts instead of dropping the control.
    const builtin = new Map(Object.entries({
      'steady-model': { api: 'openai-completions', thinkingLevelMap: { off: null, low: 'low', high: 'high' } },
    })) as unknown as ReadonlyMap<string, Model<Api>>
    const { models, errors } = readOnlineMetadata(modelsDevDocument({
      'steady-model': { name: 'Steady', reasoning: true, limit: { context: 1000, output: 100 } },
    }), { ...sources, builtin })
    expect(errors.size).toBe(0)
    expect(models.get('steady-model')?.thinkingLevelMap).toMatchObject({ off: null, low: 'low', high: 'high' })
  })

  it('marks a model whose capacities no source states as assumed', () => {
    const { models } = readOnlineMetadata(modelsDevDocument({ 'mystery-model': { reasoning: true } }), sources)
    const facts = models.get('mystery-model')!
    expect(facts).toMatchObject({ assumedLimits: true, contextWindow: DEFAULTS.contextWindow, maxTokens: DEFAULTS.maxTokens })
  })

  it('gives Responses models the affinity format the gateway needs', () => {
    const { models } = readOnlineMetadata(modelsDevDocument({
      'grok-4.7': { reasoning: true, provider: { npm: '@ai-sdk/openai' }, limit: { context: 500_000, output: 500_000 } },
    }), sources)
    expect(models.get('grok-4.7')!.compat).toMatchObject({ sessionAffinityFormat: 'openai-nosession' })
  })

  it('marks a deprecated model and keeps it addressable', () => {
    const { models } = readOnlineMetadata(modelsDevDocument({
      'glm-5': { reasoning: true, status: 'deprecated', limit: { context: 1000, output: 100 } },
    }), sources)
    expect(models.get('glm-5')).toMatchObject({ deprecated: true, api: 'openai-completions' })
  })

  it('keeps the declared input modalities and drops ones it cannot name', () => {
    const { models } = readOnlineMetadata(modelsDevDocument({
      'mimo-v2.6-flash': {
        reasoning: true,
        modalities: { input: ['text', 'image', 'audio', 'video', 'pdf'] },
        limit: { context: 1_048_576, output: 131_072 },
      },
      'glm-5.3': { reasoning: true, modalities: { input: ['text', 'image'] }, limit: { context: 1000, output: 100 } },
      'text-only': { reasoning: true, modalities: { input: ['text'] }, limit: { context: 1000, output: 100 } },
      'unknown-only': { reasoning: true, modalities: { input: ['hologram'] }, limit: { context: 1000, output: 100 } },
      'no-modalities': { reasoning: true, limit: { context: 1000, output: 100 } },
    }), sources)
    expect(models.get('mimo-v2.6-flash')!.inputModalities).toEqual(['text', 'image', 'audio', 'video', 'pdf'])
    expect(models.get('glm-5.3')!.inputModalities).toEqual(['text', 'image'])
    // A single declared modality is still a declaration, not an omission.
    expect(models.get('text-only')!.inputModalities).toEqual(['text'])
    // A modality this build cannot label is dropped, and a list naming none of
    // them stays unstated instead of rendering a raw token.
    expect(models.get('unknown-only')!.inputModalities).toBeUndefined()
    expect(models.get('no-modalities')!.inputModalities).toBeUndefined()
  })

  it('isolates a bad entry instead of discarding the document', () => {
    const { models, errors } = readOnlineMetadata(modelsDevDocument({
      good: { reasoning: true, limit: { context: 1000, output: 100 } },
      bad: { reasoning: true, limit: { context: 'many', output: 0 } },
    }), { ...sources, overrides: { bad: 'not-a-protocol' } })
    expect([...models.keys()]).toEqual(['good'])
    expect(errors.get('bad')).toContain('not-a-protocol')
  })

  it('refuses a document with no opencode-go models object', () => {
    expect(() => readOnlineMetadata({ 'opencode-go': {} }, sources)).toThrow(/models object/)
  })

  it('inherits wire quirks from a known sibling in the same family', () => {
    const builtin = new Map([['deepseek-v4-flash', {
      id: 'deepseek-v4-flash', api: 'openai-completions', compat: { thinkingFormat: 'deepseek' },
    }]]) as never
    const { models } = readOnlineMetadata(modelsDevDocument({
      'deepseek-v4.1-flash': {
        reasoning: true, family: 'deepseek', limit: { context: 1000, output: 100 },
      },
    }), { builtin, defaults: DEFAULTS, overrides: {} })
    expect(models.get('deepseek-v4.1-flash')!.compat).toMatchObject({ thinkingFormat: 'deepseek' })
  })

  it('keeps the Anthropic base URL free of the /v1 the SDK appends', () => {
    const { models } = readOnlineMetadata(modelsDevDocument({
      'minimax-m3': { reasoning: true, provider: { npm: '@ai-sdk/anthropic' }, limit: { context: 1000, output: 100 } },
    }), sources)
    const model = toPiModel(models.get('minimax-m3')!, 'https://opencode.ai/zen/go/v1')
    expect(model.api).toBe('anthropic-messages')
    expect(model.baseUrl).toBe('https://opencode.ai/zen/go')
  })
})

describe('live catalog', () => {
  it('takes membership from the gateway and capability from models.dev', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'minimax-m2.5', 'kimi-k3', 'brand-new-model'] })
    const stub = stubModelsDev(modelsDevDocument({
      // Known to the installed catalog: level 1 supplies the protocol, level 2
      // still supplies the capacities.
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
      // Absent from the installed catalog, present online with an explicit
      // protocol hint: level 2 supplies both.
      'minimax-m2.5': {
        name: 'MiniMax-M2.5', reasoning: true, provider: { npm: '@ai-sdk/anthropic' },
        limit: { context: 200_000, output: 65_536 },
      },
    }))
    try {
      const snapshot = await catalogFor(server.baseURL).snapshot()
      expect([...snapshot.facts.keys()]).toEqual(['glm-5.3', 'minimax-m2.5', 'kimi-k3', 'brand-new-model'])
      expect(snapshot.live).toBe(true)
      expect(snapshot.facts.get('glm-5.3')).toMatchObject({
        protocolSource: 'builtin', api: 'openai-completions', contextWindow: 1000, assumedLimits: false,
      })
      expect(snapshot.facts.get('minimax-m2.5')).toMatchObject({
        protocolSource: 'online', api: 'anthropic-messages', contextWindow: 200_000,
      })
      // kimi-k3 is absent from this document but present in the installed
      // catalog: the ladder's first rung supplies its protocol and capacities.
      expect(snapshot.facts.get('kimi-k3')).toMatchObject({ protocolSource: 'builtin', assumedLimits: false })
      // brand-new-model is described by nothing at all: the family rule picks
      // the gateway's own default protocol and the route sizes it.
      expect(snapshot.facts.get('brand-new-model')).toMatchObject({
        api: 'openai-completions', protocolSource: 'inferred', assumedLimits: true,
      })
    } finally {
      stub.restore()
    }
  })

  it('follows the gateway when the provider adds or retires models', async () => {
    // Membership comes from the gateway listing, never from the bundled
    // fallback data — so a model the provider adds shows up without a plugin
    // release, and one it retires disappears, even though `pi-ai`'s catalog is
    // compiled into the bundle and therefore frozen at build time.
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = catalogFor(server.baseURL)
      expect([...(await catalog.snapshot()).facts.keys()]).toEqual(['glm-5.3'])

      // The provider publishes two models this build has never seen.
      server.setListing(['glm-5.3', 'brand-new', 'another-new'])
      const added = await catalog.snapshot(true)
      expect([...added.facts.keys()].sort()).toEqual(['another-new', 'brand-new', 'glm-5.3'])
      // No metadata source describes them, so they are marked as inferred
      // rather than silently presented as known.
      expect(added.facts.get('brand-new')?.protocolSource).toBe('inferred')

      // The provider retires two of them.
      server.setListing(['another-new'])
      const retired = await catalog.snapshot(true)
      expect([...retired.facts.keys()]).toEqual(['another-new'])
    } finally {
      stub.restore()
    }
  })

  it('turns a gateway-declared protocol into first-party evidence for a new model', async () => {
    // A model the installed catalog and models.dev both miss would normally be
    // only `inferred`. The gateway's own `recommended_api` is the provider's word,
    // so it promotes that id to `document` evidence — with no endpoint table
    // read at all — and the model is not served on a guessed protocol.
    const server = await gateway({ listingDetail: [
      { id: 'brand-new', recommended_api: 'responses', api: { responses: { sdk: { aisdk: '@ai-sdk/openai' } } } },
      { id: 'image-only', recommended_api: 'generate-content', api: { 'generate-content': { sdk: { aisdk: '@ai-sdk/google' } } } },
    ] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const snapshot = await catalogFor(server.baseURL).snapshot()
      expect(snapshot.facts.get('brand-new')).toMatchObject({
        api: 'openai-responses', protocolSource: 'document', assumedLimits: true,
      })
      // An image protocol the plugin cannot drive stays inferred; the id is
      // still listed and still callable over the gateway's default.
      expect(snapshot.facts.get('image-only')?.protocolSource).toBe('inferred')
    } finally {
      stub.restore()
    }
  })

  it('keeps a gateway-declared protocol when a stale endpoint table disagrees', async () => {
    // The gateway's recommended_api and the endpoint table are both first-party,
    // but a live per-model declaration is more current than a docs table. An
    // outdated table must not send a Responses model over Chat Completions.
    const server = await gateway({ listingDetail: [
      { id: 'brand-new', recommended_api: 'responses', api: { responses: { sdk: { aisdk: '@ai-sdk/openai' } } } },
    ] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL,
        refreshMs: 60_000,
        defaults: DEFAULTS,
        overrides: {},
        observers: {},
        readDocument: offlineDocument({}, { 'brand-new': 'openai-completions' }),
      })
      const snapshot = await catalog.snapshot()
      expect(snapshot.facts.get('brand-new')).toMatchObject({
        api: 'openai-responses', protocolSource: 'document',
      })
    } finally {
      stub.restore()
    }
  })

  it('lets the endpoint table fill a protocol the gateway and models.dev leave open', async () => {
    // The docs table still decides ids that no per-model declaration covers.
    const server = await gateway({ listing: ['brand-new'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL,
        refreshMs: 60_000,
        defaults: DEFAULTS,
        overrides: {},
        observers: {},
        readDocument: offlineDocument({}, { 'brand-new': 'openai-responses' }),
      })
      const snapshot = await catalog.snapshot()
      expect(snapshot.facts.get('brand-new')).toMatchObject({
        api: 'openai-responses', protocolSource: 'document',
      })
    } finally {
      stub.restore()
    }
  })

  it('keeps a models.dev protocol when a stale endpoint table disagrees', async () => {
    // A beta model can be described by models.dev before the docs table is
    // updated. Its published npm package is more current than the old table.
    const server = await gateway({ listing: ['subq-savant-1.4-free'] })
    const stub = stubModelsDev(modelsDevDocument({
      'subq-savant-1.4-free': {
        name: 'SubQ Savant 1.4 Free', provider: { npm: '@ai-sdk/openai' },
        limit: { context: 4_194_304, output: 4_194_304 },
      },
    }))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL,
        refreshMs: 60_000,
        defaults: DEFAULTS,
        overrides: {},
        observers: {},
        readDocument: offlineDocument({}, { 'subq-savant-1.4-free': 'openai-completions' }),
      })
      const snapshot = await catalog.snapshot()
      const fact = snapshot.facts.get('subq-savant-1.4-free')
      // The protocol still comes from models.dev's own data, never from the
      // stale endpoint table. Where that data arrives from depends on how
      // current the installed pi-ai is: from 1.9 on, opencode-go's models are
      // bundled in `dist/providers/data/opencode-go.json`, so this model
      // resolves as `builtin` and the online fetch is never consulted. Both
      // sources are the same catalog; only the transport differs.
      expect(fact).toMatchObject({ api: 'openai-responses' })
      expect(['builtin', 'online']).toContain(fact?.protocolSource)
    } finally {
      stub.restore()
    }
  })

  it('serves a cached snapshot inside the refresh interval', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = catalogFor(server.baseURL)
      await catalog.snapshot()
      await catalog.snapshot()
      expect(server.requests.filter(request => request.path.endsWith('/models'))).toHaveLength(1)
      expect(stub.requests).toHaveLength(1)
    } finally {
      stub.restore()
    }
  })

  it('revalidates when an unknown model is requested', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = catalogFor(server.baseURL)
      await catalog.snapshot()
      server.setListing(['glm-5.3', 'brand-new'])
      const snapshot = await catalog.forModel('brand-new')
      expect(snapshot.facts.has('brand-new')).toBe(true)
      expect(server.requests.filter(request => request.path.endsWith('/models'))).toHaveLength(2)
    } finally {
      stub.restore()
    }
  })

  it('does not refetch the catalog for an id that keeps failing to resolve', async () => {
    // The host resolves a model on every list and on every new session, and
    // the metadata document is megabytes. An id that will never resolve — a
    // mistyped id, a retired model, a stale session entry — must not make
    // every one of those resolutions refetch the whole document. This is the
    // difference between a plugin that starts slow and a host that gets
    // slower the longer it runs.
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = catalogFor(server.baseURL)
      await catalog.snapshot()
      const before = server.requests.filter(request => request.path.endsWith('/models')).length
      await catalog.forModel('never-published')
      await catalog.forModel('never-published')
      await catalog.forModel('never-published')
      const after = server.requests.filter(request => request.path.endsWith('/models')).length
      // One revalidation, not three.
      expect(after - before).toBe(1)
    } finally {
      stub.restore()
    }
  })

  it('revalidates when a cold catalog cannot serve the requested model', async () => {
    // The pre-warmed case above compares the awaited snapshot with what was
    // cached before it — a comparison that is only ever true when something
    // was cached at all. On a cold catalog nothing is cached, so the check was
    // false and the revalidation was skipped: the id fell through as
    // UNKNOWN_MODEL instead of being retried. That is what an intermittent
    // adapter failure looked like in practice: the first build had simply
    // raced the listing, and the model was never re-read.
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = catalogFor(server.baseURL)
      const forces: boolean[] = []
      const original = catalog.snapshot.bind(catalog)
      vi.spyOn(catalog, 'snapshot').mockImplementation((force?: boolean) => {
        forces.push(force === true)
        // The model appears only after the first build, which is what a
        // metadata race looks like from the catalog's side.
        if (force === true) server.setListing(['glm-5.3', 'brand-new'])
        return original(force)
      })
      const snapshot = await catalog.forModel('brand-new')
      expect(snapshot.facts.has('brand-new')).toBe(true)
      expect(forces).toEqual([false, true])
    } finally {
      stub.restore()
    }
  })

  it('does not revalidate a model the first snapshot already serves', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = catalogFor(server.baseURL)
      const forces: boolean[] = []
      const original = catalog.snapshot.bind(catalog)
      vi.spyOn(catalog, 'snapshot').mockImplementation((force?: boolean) => {
        forces.push(force === true)
        return original(force)
      })
      const snapshot = await catalog.forModel('glm-5.3')
      expect(snapshot.facts.has('glm-5.3')).toBe(true)
      expect(forces).toEqual([false])
    } finally {
      stub.restore()
    }
  })

  it('keeps the last successful listing when the gateway fails, and refuses explicit discovery', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    const fallbacks: unknown[] = []
    try {
      const catalog = catalogFor(server.baseURL, {}, { onFallback: (detail: unknown) => fallbacks.push(detail) })
      const first = await catalog.snapshot()
      // A failed first read would leave nothing to keep, and the assertions
      // below would then fail on an empty map instead of here.
      expect(first.live).toBe(true)
      // Fail the live listing instead of closing the socket: a closed port
      // races the HTTP client's keep-alive pool and occasionally completes.
      server.setListingStatus(500)
      const stale = await catalog.snapshot(true)
      expect(stale.live).toBe(false)
      expect([...stale.facts.keys()]).toEqual(['glm-5.3'])
      expect(fallbacks).toHaveLength(1)
      await expect(discoverCatalogModels(catalog)).rejects.toMatchObject({ code: 'DISCOVERY_FAILED' })
    } finally {
      stub.restore()
    }
  })

  it('keeps the last good listing when the gateway answers with an empty list', async () => {
    // A schema drift that renames the id field, or a gateway that starts
    // answering { data: [] }, must not clear the model list. The serving path
    // treats an empty listing like an outage: it keeps the last good snapshot,
    // marks it stale, and reports the fallback.
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    const fallbacks: unknown[] = []
    try {
      const catalog = catalogFor(server.baseURL, {}, { onFallback: (detail: unknown) => fallbacks.push(detail) })
      const first = await catalog.snapshot()
      expect(first.live).toBe(true)
      expect([...first.facts.keys()]).toEqual(['glm-5.3'])
      // Same healthy HTTP response, but now advertising nothing.
      server.setListing([])
      const stale = await catalog.snapshot(true)
      expect(stale.live).toBe(false)
      expect([...stale.facts.keys()]).toEqual(['glm-5.3'])
      expect(fallbacks).toHaveLength(1)
      expect(String((fallbacks[0] as { error?: unknown }).error)).toContain('no models')
    } finally {
      stub.restore()
    }
  })

  it('reports an unconfigured id instead of failing the whole listing', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'bad-model'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { reasoning: true, limit: { context: 1000, output: 100 } },
      'bad-model': { reasoning: true },
    }))
    const reported: { id: string; reason: string }[] = []
    try {
      const catalog = catalogFor(server.baseURL, { 'bad-model': 'nonsense' }, {
        onUnconfigured: (detail: { id: string; reason: string }[]) => reported.push(...detail),
      })
      const snapshot = await catalog.snapshot()
      expect(snapshot.live).toBe(true)
      expect([...snapshot.facts.keys()]).toEqual(['glm-5.3'])
      expect(snapshot.unavailable.get('bad-model')).toContain('nonsense')
      expect(reported).toHaveLength(1)
      await expect(catalog.forModel('bad-model')).rejects.toMatchObject({ code: 'MODEL_METADATA_UNAVAILABLE' })
    } finally {
      stub.restore()
    }
  })

  it('refuses a model whose builtin protocol this plugin does not implement', async () => {
    // pi-ai's builtin catalog is wider than this plugin's three protocols:
    // 1.5.0 labels `gemini-4-argon` as `google-generative-ai`,
    // which `buildProvider` has no entry for. It used to reach the model list
    // through an unchecked cast and be advertised as fully configurable, so
    // the refusal only arrived when a stream was attempted. Refusing it up
    // front — with the reason — is the same treatment a malformed record gets,
    // and the rest of the listing must be unaffected.
    const server = await gateway({ listing: ['glm-5.3', 'gemini-4-argon'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const snapshot = await catalogFor(server.baseURL).snapshot()
      expect(snapshot.live).toBe(true)
      expect(snapshot.facts.has('gemini-4-argon')).toBe(false)
      expect(snapshot.unavailable.get('gemini-4-argon')).toContain('google-generative-ai')
      expect(snapshot.facts.has('glm-5.3')).toBe(true)
    } finally {
      stub.restore()
    }
  })

  it('survives a models.dev outage after one successful read', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 4096, output: 512 } },
    }))
    const fallbacks: unknown[] = []
    try {
      const catalog = catalogFor(server.baseURL, {}, { onFallback: (detail: unknown) => fallbacks.push(detail) })
      const first = await catalog.snapshot()
      expect(first.facts.get('glm-5.3')).toMatchObject({ contextWindow: 4096, assumedLimits: false })
      stub.restore()
      const failing = stubModelsDev({}, 500)
      try {
        const second = await catalog.snapshot(true)
        // The last successful document is better evidence than the installed
        // catalog alone, so its capacities survive the outage.
        expect(second.facts.get('glm-5.3')).toMatchObject({ contextWindow: 4096, maxTokens: 512, assumedLimits: false })
        expect(second.live).toBe(true)
        expect(fallbacks).toHaveLength(1)
      } finally {
        failing.restore()
      }
    } finally {
      stub.restore()
    }
  })

  it('builds a pi-ai provider holding exactly the callable models', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'kimi-k3'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 1000, output: 100 } },
    }))
    try {
      const snapshot = await catalogFor(server.baseURL).snapshot()
      expect(snapshot.provider.id).toBe('opencode-go')
      expect(snapshot.provider.getModels().map(model => model.id).sort()).toEqual(['glm-5.3', 'kimi-k3'])
      expect(snapshot.provider.getModels().find(model => model.id === 'glm-5.3')!.baseUrl)
        .toBe(server.baseURL)
    } finally {
      stub.restore()
    }
  })
})
