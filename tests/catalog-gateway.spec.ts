/**
 * The gateway listing reader: ids out, duplicates collapsed, malformed
 * replies rejected — and every endpoint failure named DISCOVERY_FAILED.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { LlmError } from '@deepseek-ai/dsh-llm'
import { fetchModelIds, fetchModelListing, readGatewayProtocols, readGatewayQuotas, readModelIds, readModelListing } from '../src/catalog/gateway.ts'
import { GO_MODELS_FIXTURE } from './fixtures/go-models.ts'
import { startMockGateway } from './mock-gateway.ts'
import type { MockGateway } from './mock-gateway.ts'

const gateways: MockGateway[] = []
afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.close()))
})

describe('readModelIds', () => {
  it('reads ids in endpoint order and collapses duplicates', () => {
    expect(readModelIds({
      object: 'list',
      data: [
        { id: 'b', object: 'model' },
        { id: 'a', object: 'model' },
        { id: 'b', object: 'model' },
        { id: '', object: 'model' },
        { noid: true },
      ],
    })).toEqual(['b', 'a'])
  })

  it('rejects a body with no data array', () => {
    expect(() => readModelIds({ object: 'list' })).toThrow(/no "data" array/)
    expect(() => readModelIds(null)).toThrow(/no "data" array/)
  })

  it('keeps only the rows a chat turn can call', () => {
    // The live listing carries `embedding` and `decision` rows beside the chat
    // models. Their `recommended_api` is `embeddings` / `systemone`, which this
    // plugin cannot drive, and no protocol source describes them — so without
    // this filter `inferFamily` would guess them a chat protocol and the picker
    // would offer a model whose every request fails.
    expect(readModelIds({
      object: 'list',
      data: [
        { id: 'glm-5.4', type: 'chat' },
        { id: 'text-embedding-3-small', type: 'embedding' },
        { id: 'jev-1.14', type: 'decision' },
        { id: 'legacy-model' },
      ],
    })).toEqual(['glm-5.4', 'legacy-model'])
  })
})

describe('readGatewayProtocols', () => {
  it('maps recommended_api through its AI SDK package to a wire protocol', () => {
    const protocols = readGatewayProtocols({
      data: [
        { id: 'chat', recommended_api: 'chat-completions', api: { 'chat-completions': { sdk: { aisdk: '@ai-sdk/openai-compatible' } } } },
        { id: 'resp', recommended_api: 'responses', api: { responses: { sdk: { aisdk: '@ai-sdk/openai' } } } },
        { id: 'msg', recommended_api: 'messages', api: { messages: { sdk: { aisdk: '@ai-sdk/anthropic' } } } },
      ],
    })
    expect([...protocols]).toEqual([
      ['chat', 'openai-completions'],
      ['resp', 'openai-responses'],
      ['msg', 'anthropic-messages'],
    ])
  })

  it('omits protocols this plugin cannot drive, without failing the listing', () => {
    const protocols = readGatewayProtocols({
      data: [
        // generate-content is an image protocol; the model is still listed.
        { id: 'image', recommended_api: 'generate-content', api: { 'generate-content': { sdk: { aisdk: '@ai-sdk/google' } } } },
        { id: 'no-api', recommended_api: 'chat-completions' },
        { id: 'no-detail', recommended_api: 'responses', api: {} },
        { id: 'malformed', recommended_api: 42, api: { chat: { sdk: { aisdk: '@ai-sdk/openai-compatible' } } } },
        { id: 'chat', recommended_api: 'chat-completions', api: { 'chat-completions': { sdk: { aisdk: '@ai-sdk/openai-compatible' } } } },
      ],
    })
    expect([...protocols.keys()]).toEqual(['chat'])
  })

  it('names no protocol for a body with no data array', () => {
    expect(readGatewayProtocols({ object: 'list' }).size).toBe(0)
  })

  it('reads the recorded gateway fixture into 32 ids and 31 protocols', () => {
    const listing = readModelListing(GO_MODELS_FIXTURE)
    expect(listing.ids).toHaveLength(32)
    // Exactly one model declares generate-content, an image protocol this
    // plugin cannot drive — no protocol is claimed for it.
    expect(listing.protocols.size).toBe(31)
  })

  it('reads an empty listing as zero ids (the low-level reader stays literal)', () => {
    // Hardening against empty listings happens in the catalog's serving path,
    // not here: the diagnostic tooling calls fetchModelIds and relies on an
    // empty array to emit its precise "advertised no models" message.
    expect(readModelListing({ object: 'list', data: [] }).ids).toEqual([])
    expect(readModelListing({
      object: 'list',
      data: [{ model: 'x', object: 'model' }, { name: 'y' }],
    }).ids).toEqual([])
  })

  it('reads the protocols of the models shown in the console', () => {
    const { protocols } = readModelListing(GO_MODELS_FIXTURE)
    expect(protocols.get('deepseek-v4.1-flash')).toBe('openai-completions')
    expect(protocols.get('beam-free')).toBe('openai-completions')
    expect(protocols.get('hy4-flash-free')).toBe('openai-completions')
    expect(protocols.get('iceman-contributor-free')).toBe('openai-completions')
    expect(protocols.get('longcat-2.5-free')).toBe('openai-completions')
    expect(protocols.get('muse-spark-1.2-contributor')).toBe('openai-responses')
    expect(protocols.get('muse-spark-1.3-contributor')).toBe('openai-responses')
  })
})

describe('readGatewayQuotas', () => {
  it('reads Go, Go Plus and Go Teams from go.monthly_usage, and free models as unlimited', () => {
    const quotas = readGatewayQuotas({
      data: [
        { id: 'paid', go: { monthly_usage: { go: 42, 'go-plus': 500, 'go-teams': 900 } } },
        { id: 'free', go: { monthly_usage: null } },
        { id: 'no-go', recommended_api: 'chat-completions' },
        { id: 'malformed', go: { monthly_usage: { go: 'lots' } } },
        { id: 'not-object', go: 'nope' },
      ],
    })
    // The Go figure stays the backward-compatible primary value; all three
    // live tiers travel together, and null means no monetary limit.
    expect([...quotas]).toEqual([
      ['paid', { monthlyUsd: 42, byPlan: { go: 42, 'go-plus': 500, 'go-teams': 900 } }],
      ['free', { monthlyUsd: 'unlimited' }],
    ])
  })

  it('names no allowance for a body with no data array', () => {
    expect(readGatewayQuotas({ object: 'list' }).size).toBe(0)
  })
})

describe('fetchModelIds', () => {
  it('fetches the advertised ids', async () => {
    const server = await startMockGateway({ listing: ['x-1', 'x-2'] })
    gateways.push(server)
    await expect(fetchModelIds(server.baseURL)).resolves.toEqual(['x-1', 'x-2'])
    expect(server.requests.some(request => request.path.endsWith('/models'))).toBe(true)
  })

  it('fetches gateway-declared protocols alongside the ids', async () => {
    const server = await startMockGateway({ listingDetail: [
      { id: 'chat', recommended_api: 'chat-completions', api: { 'chat-completions': { sdk: { aisdk: '@ai-sdk/openai-compatible' } } } },
      { id: 'msg', recommended_api: 'messages', api: { messages: { sdk: { aisdk: '@ai-sdk/anthropic' } } } },
    ] })
    gateways.push(server)
    const listing = await fetchModelListing(server.baseURL)
    expect(listing.ids).toEqual(['chat', 'msg'])
    expect([...listing.protocols]).toEqual([
      ['chat', 'openai-completions'],
      ['msg', 'anthropic-messages'],
    ])
  })

  it('names an endpoint failure DISCOVERY_FAILED', async () => {
    const server = await startMockGateway({ listingStatus: 500 })
    gateways.push(server)
    const error = await fetchModelIds(server.baseURL).catch(error => error)
    expect(error).toBeInstanceOf(LlmError)
    expect((error as LlmError).code).toBe('DISCOVERY_FAILED')
    expect(String((error as LlmError).message)).toMatch(/HTTP 500/)
  })

  it('names an unreachable endpoint DISCOVERY_FAILED', async () => {
    const error = await fetchModelIds('http://127.0.0.1:1/v1').catch(error => error)
    expect(error).toBeInstanceOf(LlmError)
    expect((error as LlmError).code).toBe('DISCOVERY_FAILED')
  })
})
