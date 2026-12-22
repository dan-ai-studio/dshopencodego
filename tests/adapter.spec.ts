/**
 * Adapter contract, asserted on real sockets.
 *
 * Every header and body assertion here is made against a request a real pi-ai
 * transport sent to a real HTTP server, which is the only way to prove the
 * gateway's mandatory session header actually reaches the wire.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { OpencodeGoAdapter } from '../src/adapter.ts'
import { providerHeaders, opencodeSessionValue, SESSION_AFFINITY_HEADER, SESSION_HEADER } from '../src/session-header.ts'
import { classifyPiAiError, mapStopReason, mapUsage } from '../src/conversion/stream.ts'
import { toPiAssistant, toPiReplayState } from '../src/conversion/replay.ts'
import { isModelEnabled, sortModels } from '../src/models.ts'
import type { OpencodeGoConfig } from '../src/config.ts'
import type { GenerateOptions, Message, StreamChunk } from '@deepseek-ai/dsh-llm'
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

function configFor(baseURL: string, overrides: Partial<OpencodeGoConfig> = {}): OpencodeGoConfig {
  return {
    enabled: true,
    modelVisibility: {},
    apiKeyEnv: 'OPENCODE_GO_API_KEY',
    baseURL,
    refreshMinutes: 60,
    streamIdleTimeoutMs: 30_000,
    keepAliveTimeoutMs: 600_000,
    connectTimeoutMs: 10_000,
    modelLimits: {},
    modelProtocols: {},
    goPlan: 'go',
    requestGzip: false,
    pinnedAddresses: {},
    requestLogEnabled: false,
    requestLogDebug: false,
    requestLogMaxEntries: 200,
    ...overrides,
  }
}

/** A catalog document covering one model per protocol. */
const DOCUMENT = modelsDevDocument({
  'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 128_000, output: 8_192 } },
  'minimax-m3': {
    name: 'MiniMax-M3', reasoning: true, provider: { npm: '@ai-sdk/anthropic' },
    limit: { context: 200_000, output: 8_192 },
  },
  'grok-4.7': {
    name: 'Grok 4.7', reasoning: true, provider: { npm: '@ai-sdk/openai' },
    limit: { context: 500_000, output: 64_000 },
  },
})

function userMessage(text: string): GenerateOptions['messages'][number] {
  return { role: 'user', content: [{ type: 'text', text }] }
}

function options(model: string, extra: Partial<GenerateOptions> = {}): GenerateOptions {
  return {
    provider: 'opencode-go',
    model,
    messages: [userMessage('hi')],
    ...extra,
  }
}

async function collect(stream: AsyncIterable<StreamChunk>): Promise<StreamChunk[]> {
  const chunks: StreamChunk[] = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}

function adapterFor(server: MockGateway, config: Partial<OpencodeGoConfig> = {}): OpencodeGoAdapter {
  return new OpencodeGoAdapter({
    config: () => configFor(server.baseURL, config),
    resolveApiKey: async () => 'test-key',
    readDocument: offlineDocument(),
  })
}

describe('session header invariants', () => {
  it('sends the exact Harness session id', () => {
    expect(opencodeSessionValue('session-7f3a')).toBe('session-7f3a')
  })

  it('never invents a shared constant when there is no session id', () => {
    const first = opencodeSessionValue(undefined)
    const second = opencodeSessionValue('')
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    expect(first).not.toBe(second)
  })

  it('keeps the Harness user-agent and lets nothing override the session header', () => {
    const headers = providerHeaders('session-abc')
    expect(headers[SESSION_HEADER]).toBe('session-abc')
    expect(headers[SESSION_AFFINITY_HEADER]).toBe('session-abc')
    expect(headers['user-agent']).toMatch(/^deepseek-harness\//)
  })
})

describe('adapter on the wire', () => {
  it('carries the session header on a Chat Completions request', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const chunks = await collect(adapterFor(server).stream(options('glm-5.3', { sessionId: 'session-wire' as never })))
      const request = server.requests.find(entry => entry.path.endsWith('/chat/completions'))
      expect(request).toBeDefined()
      expect(request!.headers[SESSION_HEADER]).toBe('session-wire')
      expect(request!.headers[SESSION_AFFINITY_HEADER]).toBe('session-wire')
      expect(request!.headers['user-agent']).toMatch(/^deepseek-harness\//)
      expect(request!.headers.authorization).toBe('Bearer test-key')
      expect((request!.body as { model?: string }).model).toBe('glm-5.3')
      expect(chunks.some(chunk => chunk.type === 'text-delta')).toBe(true)
      const finish = chunks.at(-1)
      expect(finish).toMatchObject({ type: 'finish', reason: { kind: 'stop' } })
    } finally {
      stub.restore()
    }
  })

  it('carries the session header on an Anthropic Messages request', async () => {
    const server = await gateway({ listing: ['minimax-m3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      await collect(adapterFor(server).stream(options('minimax-m3', { sessionId: 'session-messages' as never })))
      const request = server.requests.find(entry => entry.path.endsWith('/v1/messages'))
      expect(request).toBeDefined()
      expect(request!.headers[SESSION_HEADER]).toBe('session-messages')
      expect(request!.headers[SESSION_AFFINITY_HEADER]).toBe('session-messages')
      expect(request!.headers['x-api-key']).toBe('test-key')
    } finally {
      stub.restore()
    }
  })

  it('carries the session header on an OpenAI Responses request', async () => {
    const server = await gateway({ listing: ['grok-4.7'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const chunks = await collect(adapterFor(server).stream(options('grok-4.7', { sessionId: 'session-responses' as never })))
      const request = server.requests.find(entry => entry.path.endsWith('/responses'))
      expect(request).toBeDefined()
      expect(request!.headers[SESSION_HEADER]).toBe('session-responses')
      expect(request!.headers[SESSION_AFFINITY_HEADER]).toBe('session-responses')
      expect(request!.headers['user-agent']).toMatch(/^deepseek-harness\//)
      expect(request!.headers.authorization).toBe('Bearer test-key')
      expect(server.requests.some(entry => entry.path.endsWith('/chat/completions'))).toBe(false)
      // The Responses event vocabulary is translated like the other two:
      // text arrives as deltas, and the terminal event carries usage.
      expect(chunks.filter(chunk => chunk.type === 'text-delta').map(chunk => chunk.text).join(''))
        .toBe('hello from responses')
      expect(chunks.find(chunk => chunk.type === 'usage')).toMatchObject({
        usage: { inputTokens: 6, outputTokens: 4, cacheReadTokens: 3 },
      })
      expect(chunks.at(-1)).toMatchObject({ type: 'finish', reason: { kind: 'stop' } })
    } finally {
      stub.restore()
    }
  })

  it('carries stop sequences on a Chat Completions request', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      await collect(adapterFor(server).stream(options('glm-5.3', { stop: ['\n\nHuman:'] })))
      // The same adapter must not carry the sequences into a request that
      // named none, so a later caller cannot inherit them.
      await collect(adapterFor(server).stream(options('glm-5.3')))
      const requests = server.requests.filter(entry => entry.path.endsWith('/chat/completions'))
      expect(requests).toHaveLength(2)
      expect((requests[0]!.body as { stop?: string[] }).stop).toEqual(['\n\nHuman:'])
      expect((requests[1]!.body as { stop?: string[] }).stop).toBeUndefined()
    } finally {
      stub.restore()
    }
  })

  it('refuses stop sequences on a protocol with no stop parameter', async () => {
    // Anthropic defines `stop_sequences`, but pi-ai's Anthropic adapter
    // exposes no such option and ignores `samplingParams`; guessing a body
    // field the gateway may reject is worse than refusing.
    const server = await gateway({ listing: ['minimax-m3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      await expect(collect(adapterFor(server).stream(options('minimax-m3', { stop: ['x'] }))))
        .rejects.toMatchObject({ code: 'UNSUPPORTED_OPTION' })
      expect(server.requests.some(entry => entry.path.endsWith('/v1/messages'))).toBe(false)
    } finally {
      stub.restore()
    }
  })

  it('refuses stop sequences on an OpenAI Responses model', async () => {
    const server = await gateway({ listing: ['grok-4.7'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      await expect(collect(adapterFor(server).stream(options('grok-4.7', { stop: ['x'] }))))
        .rejects.toMatchObject({ code: 'UNSUPPORTED_OPTION' })
      expect(server.requests.some(entry => entry.path.endsWith('/responses'))).toBe(false)
    } finally {
      stub.restore()
    }
  })

  it('gives each session-less request its own value', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const adapter = adapterFor(server)
      await collect(adapter.stream(options('glm-5.3')))
      await collect(adapter.stream(options('glm-5.3')))
      const values = server.requests
        .filter(entry => entry.path.endsWith('/chat/completions'))
        .map(entry => entry.headers[SESSION_HEADER])
      expect(values).toHaveLength(2)
      expect(values[0]).not.toBe(values[1])
    } finally {
      stub.restore()
    }
  })

  it('maps cache reads out of the provider usage', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const chunks = await collect(adapterFor(server).stream(options('glm-5.3')))
      const usage = chunks.find(chunk => chunk.type === 'usage')
      expect(usage).toMatchObject({ usage: { inputTokens: 6, outputTokens: 3, cacheReadTokens: 5 } })
    } finally {
      stub.restore()
    }
  })

  it('streams a tool call with its id, name, and raw argument JSON', async () => {
    const server = await gateway({ listing: ['glm-5.3'], toolCall: true })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const chunks = await collect(adapterFor(server).stream(options('glm-5.3')))
      const deltas = chunks.filter(chunk => chunk.type === 'tool-call-delta')
      expect(deltas.length).toBeGreaterThan(0)
      expect(deltas[0]).toMatchObject({ id: 'call_1', name: 'read_file' })
      const end = chunks.find(chunk => chunk.type === 'block-end' && chunk.block.type === 'tool-call')
      expect(end).toMatchObject({ block: { type: 'tool-call', id: 'call_1', name: 'read_file', arguments: '{"path":"a.txt"}' } })
      expect(chunks.at(-1)).toMatchObject({ type: 'finish', reason: { kind: 'tool-calls' } })
    } finally {
      stub.restore()
    }
  })

  it('treats an explicit "off" effort as no effort at all', async () => {
    // A session that asks for "off" must not turn into a reasoning_effort the
    // gateway rejects; MiMo offers low/medium/high and nothing else.
    const server = await gateway({ listing: ['mimo-v2.6-flash'] })
    const stub = stubModelsDev(modelsDevDocument({
      'mimo-v2.6-flash': {
        name: 'MiMo-V2.6-Flash', reasoning: true, reasoning_options: [],
        limit: { context: 1_048_576, output: 131_072 },
      },
    }))
    try {
      const chunks = await collect(adapterFor(server).stream(options('mimo-v2.6-flash', { reasoningEffort: 'off' as never })))
      expect(chunks.some(chunk => chunk.type === 'text-delta')).toBe(true)
      const request = server.requests.find(entry => entry.path.endsWith('/chat/completions'))
      expect(request).toBeDefined()
      expect(JSON.stringify(request!.body)).not.toContain('reasoning_effort')
    } finally {
      stub.restore()
    }
  })

  it('offers no reasoning control when the document names no levels', async () => {
    const server = await gateway({ listing: ['mimo-v2.6-flash'] })
    const stub = stubModelsDev(modelsDevDocument({
      'mimo-v2.6-flash': {
        name: 'MiMo-V2.6-Flash', reasoning: true, reasoning_options: [],
        limit: { context: 1_048_576, output: 131_072 },
      },
    }))
    try {
      const info = await adapterFor(server).resolveModel('opencode-go', 'mimo-v2.6-flash')
      expect(info.reasoning).toBeUndefined()
    } finally {
      stub.restore()
    }
  })

  it('exposes only a configured per-model output cap as a request default', async () => {
    const server = await gateway({ listing: ['mimo-v2.6-flash'] })
    const stub = stubModelsDev(modelsDevDocument({
      'mimo-v2.6-flash': {
        name: 'MiMo-V2.6-Flash', reasoning: true, limit: { context: 1_048_576, output: 131_072 },
      },
    }))
    try {
      const advertised = await adapterFor(server).resolveModel('opencode-go', 'mimo-v2.6-flash')
      // A catalog output ceiling sizes the model but is not a request default:
      // compaction must not reserve it against the same context window.
      expect(advertised.defaultMaxTokens).toBeUndefined()
      const capped = await adapterFor(server, { modelLimits: { 'mimo-v2.6-flash': { maxTokens: 8_192 } } })
        .resolveModel('opencode-go', 'mimo-v2.6-flash')
      expect(capped.defaultMaxTokens).toBe(8_192)
    } finally {
      stub.restore()
    }
  })

  it('sizes an undescribed model from the raised route defaults', async () => {
    // Mirrors llm-pi-ai's raised guess for a model no source sizes: 1M input,
    // 128K output. The gateway listing names the id; every other source is
    // silent, so the route defaults are what size it.
    const server = await gateway({ listing: ['zz-new'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const resolved = await adapterFor(server).resolveModel('opencode-go', 'zz-new')
      expect(resolved.context).toMatchObject({ contextWindow: 1_000_000 })
      expect(resolved.defaultMaxTokens).toBeUndefined()
    } finally {
      stub.restore()
    }
  })

  it('does not expose an output ceiling that fills the whole context', async () => {
    // A beta gateway entry declares output == context. The catalog still sizes
    // the model, but exposing that number as a request default gives compaction
    // no message budget, so only an explicit per-model cap may become one.
    const server = await gateway({ listing: ['subq-savant-1.4-free'] })
    const stub = stubModelsDev(modelsDevDocument({
      'subq-savant-1.4-free': {
        name: 'SubQ Savant 1.4 Free',
        limit: { context: 4_194_304, output: 4_194_304 },
      },
    }))
    try {
      const resolved = await adapterFor(server).resolveModel('opencode-go', 'subq-savant-1.4-free')
      expect(resolved.context).toEqual({ contextWindow: 4_194_304 })
      expect(resolved.defaultMaxTokens).toBeUndefined()
    } finally {
      stub.restore()
    }
  })

  it('owns a retry policy only while one is configured', async () => {
    const server = await gateway({ listing: [] })
    // Absent configuration leaves the host's own default in force.
    expect(adapterFor(server).providerRetryPolicy('opencode-go')).toBeUndefined()
    const configured = adapterFor(server, { retryPolicy: { mode: 'normal', maxRetries: 2 } })
    expect(configured.providerRetryPolicy('opencode-go')).toMatchObject({ mode: 'normal', maxRetries: 2 })
    // A policy the host would reject fails where it is configured, not later.
    expect(() => adapterFor(server, { retryPolicy: { mode: 'normal', maxRetries: -1 } })
      .providerRetryPolicy('opencode-go')).toThrow()
  })

  it('rejects a non-finite idle timeout before reading the credential', async () => {
    // `NaN` passes the profile schema, so without this guard it would reach
    // `idleWatchdog` mid-request — after the credential read — as a bare
    // assertion error. Failing here fails before any of that.
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      let keys = 0
      const adapter = new OpencodeGoAdapter({
        config: () => configFor(server.baseURL, { streamIdleTimeoutMs: NaN }),
        resolveApiKey: async () => { keys += 1; return 'test-key' },
        readDocument: offlineDocument(),
      })
      await expect(collect(adapter.stream(options('glm-5.3')))).rejects.toMatchObject({ code: 'INVALID_CONFIG' })
      expect(keys).toBe(0)
      expect(server.requests.some(entry => entry.path.endsWith('/chat/completions'))).toBe(false)
    } finally {
      stub.restore()
    }
  })

  it('refuses a request without a credential instead of sending it', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const adapter = new OpencodeGoAdapter({
        config: () => configFor(server.baseURL),
        resolveApiKey: async () => undefined,
        readDocument: offlineDocument(),
      })
      await expect(collect(adapter.stream(options('glm-5.3')))).rejects.toMatchObject({ code: 'MISSING_CREDENTIAL' })
      expect(server.requests.some(entry => entry.path.endsWith('/chat/completions'))).toBe(false)
    } finally {
      stub.restore()
    }
  })

  it('reports a provider error with a classified code', async () => {
    const server = await gateway({
      listing: ['glm-5.3'],
      failInference: { status: 400, body: { error: { message: 'invalid request: bad tool schema' } } },
    })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const chunks = await collect(adapterFor(server).stream(options('glm-5.3')))
      const finish = chunks.at(-1)
      expect(finish).toMatchObject({ type: 'finish', reason: { kind: 'error', failure: { code: 'INVALID_REQUEST' } } })
    } finally {
      stub.restore()
    }
  })

  it('withdraws a deprecated model from the picker unless switched on', async () => {
    const server = await gateway({ listing: ['glm-5.3', 'glm-5'] })
    const stub = stubModelsDev(modelsDevDocument({
      'glm-5.3': { name: 'GLM-5.3', reasoning: true, limit: { context: 128_000, output: 8_192 } },
      'glm-5': { name: 'GLM-5', reasoning: true, status: 'deprecated', limit: { context: 100_000, output: 8_192 } },
    }))
    try {
      const listed = await adapterFor(server).listModels('opencode-go')
      expect(listed.map(model => model.id)).toEqual(['glm-5.3'])
      const switchedOn = await adapterFor(server, { modelVisibility: { 'glm-5': true } }).listModels('opencode-go')
      expect(switchedOn.map(model => model.id).sort()).toEqual(['glm-5', 'glm-5.3'])
    } finally {
      stub.restore()
    }
  })

  it('exposes reasoning levels with a default only where omitting one would disable thinking', async () => {
    // The id must be one the installed catalog actually knows: this case is
    // about the builtin rung supplying protocol, capacities and the DeepSeek
    // thinking format when no document entry exists. It used to name
    // `deepseek-v4-flash`, which the provider has since retired and pi-ai
    // 1.3.0 dropped from its builtin list — so the model fell through to
    // inference and the case measured nothing.
    const server = await gateway({ listing: ['deepseek-v4.1-flash'] })
    const stub = stubModelsDev(modelsDevDocument({}))
    try {
      const info = await adapterFor(server).resolveModel('opencode-go', 'deepseek-v4.1-flash')
      expect(info.reasoning?.efforts.length).toBeGreaterThan(0)
      expect(info.reasoning?.defaultEffort).toBe('high')
    } finally {
      stub.restore()
    }
  })

  it('honours a per-model protocol override', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const adapter = adapterFor(server, { modelProtocols: { 'glm-5.3': 'anthropic-messages' } })
      await collect(adapter.stream(options('glm-5.3')))
      expect(server.requests.some(entry => entry.path.endsWith('/v1/messages'))).toBe(true)
      expect(server.requests.some(entry => entry.path.endsWith('/chat/completions'))).toBe(false)
    } finally {
      stub.restore()
    }
  })
})

describe('stream mapping', () => {
  it('maps usage with cache fields only when non-zero', () => {
    expect(mapUsage({ input: 5, output: 2, cacheRead: 0, cacheWrite: 0, totalTokens: 7 } as never))
      .toEqual({ inputTokens: 5, outputTokens: 2, totalTokens: 7 })
  })

  it('classifies provider failures without guessing', () => {
    expect(classifyPiAiError('401 Unauthorized')).toBe('AUTH')
    expect(classifyPiAiError('429 rate limit exceeded')).toBe('RATE_LIMIT')
    expect(classifyPiAiError('socket hang up')).toBe('TRANSPORT')
    expect(classifyPiAiError('something odd')).toBe('PI_AI_ERROR')
  })

  it('classifies a 429 typed as server_error as SERVER, not a rate limit', () => {
    // Observed live: the gateway reports an unavailable upstream with status
    // 429 but `"type":"server_error"`. The typed failure wins over the status
    // code, because the remedy is waiting for the endpoint, not slowing down.
    expect(classifyPiAiError('429: {"type":"server_error","message":"Upstream request failed: Endpoint is unavailable."}'))
      .toBe('SERVER')
    // An untyped 429 keeps the rate-limit reading.
    expect(classifyPiAiError('429 Too Many Requests')).toBe('RATE_LIMIT')
  })

  it('reports an exhausted balance as account quota, not a transient limit', () => {
    // This gateway meters a prepaid balance, so the remedy is a top-up. Neither
    // quota code is retryable, so only the diagnosis the UI shows changes — and
    // the spelling is pinned because the host routes on this exact string.
    expect(classifyPiAiError('insufficient credits')).toBe('ACCOUNT_QUOTA')
    expect(classifyPiAiError('monthly quota exceeded')).toBe('ACCOUNT_QUOTA')
    expect(classifyPiAiError('429 rate limit exceeded')).not.toBe('ACCOUNT_QUOTA')
  })

  it('classifies a gateway internal_error as SERVER, so the host retries it', () => {
    // Observed live: the gateway answers a transient fault with its own
    // `internal_error` type and no status code. Every status-based rule
    // misses it, so it used to fall through to the catch-all — a code the
    // host has no remedy for, failing a turn the gateway asked to retry.
    expect(classifyPiAiError('[internal_error] Internal server error. Please retry your request.'))
      .toBe('SERVER')
    expect(classifyPiAiError('Streaming response failed: [internal_error] Internal server error. Please retry your request.'))
      .toBe('SERVER')
    // The hyphenated spelling pi-ai's own retry table accepts is the same fault.
    expect(classifyPiAiError('internal-error: upstream unavailable')).toBe('SERVER')
    // An unrelated oddity still has no remedy and stays unrecognized.
    expect(classifyPiAiError('something odd')).toBe('PI_AI_ERROR')
  })

  it('ends a turn with a retryable code when the gateway fails inside the stream', async () => {
    // The live failure, reproduced on a real socket: the gateway opens the
    // stream and then reports its own transient fault inside it, so the
    // failure carries no status code at all. The transport flattens it to
    // text, and only the text is left to classify — which is why the rule
    // has to read the type the gateway wrote rather than a code that never
    // arrived.
    const server = await gateway({
      listing: ['glm-5.3'],
      streamBody: 'data: {"error":{"message":"Streaming response failed: [internal_error] Internal server error. Please retry your request."}}\n\n',
    })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const chunks = await collect(adapterFor(server).stream(options('glm-5.3')))
      const finish = chunks.at(-1)
      expect(finish).toMatchObject({
        type: 'finish',
        reason: { kind: 'error', failure: { code: 'SERVER' } },
      })
    } finally {
      stub.restore()
    }
  })

  it('turns a zero-content completion into an error, not an empty success', () => {
    expect(mapStopReason({ stopReason: 'stop', content: [], model: 'm', usage: {} } as never))
      .toMatchObject({ kind: 'error', failure: { code: expect.stringContaining('EMPTY_RESPONSE') } })
  })
})

describe('replay round trip', () => {
  it('keeps signatures and degrades unusable state instead of failing', () => {
    const message = {
      role: 'assistant',
      content: [
        { type: 'text', text: 'answer' },
        { type: 'reasoning', text: 'thinking' },
        { type: 'tool-call', id: 'call_1', name: 'read_file', arguments: '{"path":"a.txt"}' },
      ],
      source: {
        kind: 'model',
        provider: 'opencode-go',
        model: 'glm-5.3',
        replayState: {
          response: {
            kind: 'pi-ai', version: 2, api: 'openai-completions', provider: 'opencode-go',
            model: 'glm-5.3', stopReason: 'toolUse',
          },
          blocks: [{ type: 'text', textSignature: 'sig-text' }, { type: 'reasoning', thinkingSignature: 'sig-think' }, { type: 'tool-call' }],
        },
      },
    } as unknown as Message
    const native = toPiAssistant(message)
    expect(native.content[0]).toMatchObject({ type: 'text', textSignature: 'sig-text' })
    expect(native.content[1]).toMatchObject({ type: 'thinking', thinkingSignature: 'sig-think' })
    expect(native.content[2]).toMatchObject({ type: 'toolCall', arguments: { path: 'a.txt' } })

    // A mismatched envelope degrades to provider-neutral content.
    const degraded = toPiAssistant({
      ...message,
      source: { ...message.source, replayState: { response: { kind: 'pi-ai', version: 1 }, blocks: [] } },
    } as unknown as Message)
    expect(degraded.api).toBe('dsh-foreign')
    expect(degraded.content).toHaveLength(3)
  })

  it('projects a completed response into an index-aligned envelope', () => {
    const envelope = toPiReplayState({
      api: 'openai-completions', provider: 'opencode-go', model: 'glm-5.3', stopReason: 'stop',
      content: [{ type: 'text', text: 'hi', textSignature: 's' }],
      usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2 },
    } as never, 'glm-5.3')
    expect(envelope).toMatchObject({
      response: { kind: 'pi-ai', version: 2, model: 'glm-5.3', stopReason: 'stop' },
      blocks: [{ type: 'text', textSignature: 's' }],
    })
  })
})

describe('prepareCall generation', () => {
  it('binds one generation and streams with the same session header', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const adapter = adapterFor(server)
      const prepared = await adapter.prepareCall('opencode-go', 'glm-5.3')
      expect(prepared.model).toMatchObject({ provider: 'opencode-go', id: 'glm-5.3' })
      // The catalog output figure is a capability, not a reservation.
      expect(prepared.model.defaultMaxTokens).toBeUndefined()
      const chunks = await collect(prepared.stream(options('glm-5.3', { sessionId: 'session-prepared' as never })))
      const request = server.requests.find(entry => entry.path.endsWith('/chat/completions'))
      expect(request).toBeDefined()
      expect(request!.headers[SESSION_HEADER]).toBe('session-prepared')
      expect(chunks.at(-1)).toMatchObject({ type: 'finish' })
    } finally {
      stub.restore()
    }
  })

  it('exposes only an explicitly configured output cap as the request default', async () => {
    const server = await gateway({ listing: ['glm-5.3'] })
    const stub = stubModelsDev(DOCUMENT)
    try {
      const adapter = adapterFor(server, { modelLimits: { 'glm-5.3': { maxTokens: 4_096 } } })
      const prepared = await adapter.prepareCall('opencode-go', 'glm-5.3')
      expect(prepared.model.defaultMaxTokens).toBe(4_096)
    } finally {
      stub.restore()
    }
  })

  it('never reserves a catalog output limit that equals the context window', async () => {
    const document = modelsDevDocument({
      'equal-limits': { name: 'Equal Limits', limit: { context: 1_000_000, output: 1_000_000 } },
    })
    const server = await gateway({ listing: ['equal-limits'] })
    const stub = stubModelsDev(document)
    try {
      const adapter = adapterFor(server)
      const prepared = await adapter.prepareCall('opencode-go', 'equal-limits')
      // The host reserves this against the same window; a catalog output figure
      // equal to the context must never become that reservation.
      expect(prepared.model.defaultMaxTokens).toBeUndefined()
      const chunks = await collect(prepared.stream(options('equal-limits', { sessionId: 'session-equal' as never })))
      expect(chunks.at(-1)).toMatchObject({ type: 'finish' })
    } finally {
      stub.restore()
    }
  })
})

describe('model summaries', () => {  it('defaults deprecated models off and always hides unconfigurable ones', () => {
    expect(isModelEnabled({ id: 'a' })).toBe(true)
    expect(isModelEnabled({ id: 'a', deprecated: true })).toBe(false)
    expect(isModelEnabled({ id: 'a', deprecated: true }, { a: true })).toBe(true)
    expect(isModelEnabled({ id: 'a', configurationMissing: 'why' }, { a: true })).toBe(false)
  })

  it('sorts new releases first and deprecated last', () => {
    const now = Date.parse('2026-09-24T00:00:00Z')
    const sorted = sortModels([
      { id: 'old', name: 'Old', deprecated: true },
      { id: 'plain', name: 'Plain' },
      { id: 'fresh', name: 'Fresh', releaseDate: '2026-09-23' },
    ], now)
    expect(sorted.map(model => model.id)).toEqual(['fresh', 'plain', 'old'])
  })
})
