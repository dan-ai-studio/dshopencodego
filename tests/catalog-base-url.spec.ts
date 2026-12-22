/**
 * Protocol-specific inference bases: the gateway's per-model `base_url` wins
 * for inference, while a custom configured gateway keeps its own address.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { CONSOLE_BASE_URL, DEFAULT_BASE_URL } from '../src/catalog/constants.ts'
import { OpencodeGoCatalog } from '../src/catalog/index.ts'
import { modelBaseURL } from '../src/catalog/metadata.ts'
import { readGatewayBaseURLs } from '../src/catalog/gateway.ts'
import { offlineDocument, startMockGateway, stubModelsDev, modelsDevDocument } from './mock-gateway.ts'
import type { MockGateway } from './mock-gateway.ts'

const gateways: MockGateway[] = []
afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.close()))
})

const DEFAULTS = { contextWindow: 128_000, maxTokens: 8192, input: ['text'] as const }

describe('readGatewayBaseURLs', () => {
  it('keeps only http(s) URLs, keyed by id and wire protocol, first one wins', () => {
    const bases = readGatewayBaseURLs({
      data: [
        {
          id: 'a',
          api: {
            'chat-completions': { base_url: 'https://opencode.ai/inference/go/openai/v1/', sdk: { aisdk: '@ai-sdk/openai-compatible' } },
            messages: { base_url: 'https://opencode.ai/inference/go/anthropic', sdk: { aisdk: '@ai-sdk/anthropic' } },
            responses: { base_url: 'https://opencode.ai/inference/go/openai/v1' },
          },
        },
        { id: 'b', api: { 'chat-completions': { base_url: 'not a url' } } },
        { id: 'c', api: { 'chat-completions': { base_url: 'file:///etc/passwd' } } },
        { id: '', api: { 'chat-completions': { base_url: 'https://x.example/v1' } } },
        { id: 'd' },
      ],
    })
    expect([...bases.keys()]).toEqual(['a'])
    expect([...bases.get('a')!]).toEqual([
      ['openai-completions', 'https://opencode.ai/inference/go/openai/v1'],
      ['anthropic-messages', 'https://opencode.ai/inference/go/anthropic'],
      ['openai-responses', 'https://opencode.ai/inference/go/openai/v1'],
    ])
    expect(readGatewayBaseURLs({ object: 'list' }).size).toBe(0)
  })
})

describe('modelBaseURL', () => {
  it('keeps custom gateways verbatim and recognises official ones', () => {
    expect(modelBaseURL('openai-completions', 'http://127.0.0.1:8787/v1/')).toBe('http://127.0.0.1:8787/v1')
    expect(modelBaseURL('anthropic-messages', 'http://127.0.0.1:8787/v1')).toBe('http://127.0.0.1:8787')
    expect(modelBaseURL('openai-completions', DEFAULT_BASE_URL)).toBe('https://opencode.ai/inference/go/openai/v1')
    expect(modelBaseURL('openai-responses', DEFAULT_BASE_URL)).toBe('https://opencode.ai/inference/go/openai/v1')
    expect(modelBaseURL('anthropic-messages', DEFAULT_BASE_URL)).toBe('https://opencode.ai/inference/go/anthropic')
    expect(modelBaseURL('openai-completions', CONSOLE_BASE_URL)).toBe('https://opencode.ai/inference/openai/v1')
    expect(modelBaseURL('anthropic-messages', CONSOLE_BASE_URL)).toBe('https://opencode.ai/inference/anthropic')
  })

  it('follows an advertised base only when it stays under the official origin', () => {
    expect(modelBaseURL('openai-completions', DEFAULT_BASE_URL, 'https://opencode.ai/inference/go/openai/v1/'))
      .toBe('https://opencode.ai/inference/go/openai/v1')
    // A listing that points elsewhere never redirects the credential.
    expect(modelBaseURL('openai-completions', DEFAULT_BASE_URL, 'https://evil.example/openai/v1'))
      .toBe('https://opencode.ai/inference/go/openai/v1')
    expect(modelBaseURL('openai-completions', DEFAULT_BASE_URL, 'not a url'))
      .toBe('https://opencode.ai/inference/go/openai/v1')
  })
})

describe('catalog inference base', () => {
  it('sends each model to the protocol base its gateway row declares', async () => {
    const server = await startMockGateway({
      listingDetail: [
        {
          id: 'chat-model', type: 'chat',
          recommended_api: 'chat-completions',
          api: { 'chat-completions': { base_url: 'https://opencode.ai/inference/go/openai/v1', sdk: { aisdk: '@ai-sdk/openai-compatible' } } },
        },
        {
          id: 'messages-model', type: 'chat',
          recommended_api: 'messages',
          api: { messages: { base_url: 'https://opencode.ai/inference/go/anthropic', sdk: { aisdk: '@ai-sdk/anthropic' } } },
        },
      ],
    })
    gateways.push(server)
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const catalog = new OpencodeGoCatalog({
        baseURL: server.baseURL, refreshMs: 60_000, defaults: DEFAULTS, overrides: {},
        readDocument: offlineDocument(),
      })
      const snapshot = await catalog.snapshot()
      expect(snapshot.facts.get('chat-model')?.inferenceBaseURL).toBe('https://opencode.ai/inference/go/openai/v1')
      expect(snapshot.facts.get('messages-model')?.inferenceBaseURL).toBe('https://opencode.ai/inference/go/anthropic')
    } finally {
      stub.restore()
    }
  })
})
