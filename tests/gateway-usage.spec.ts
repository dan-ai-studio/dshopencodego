import { describe, expect, it } from 'vitest'
import {
  extractGatewayTelemetry,
  MAX_PLAIN_BODY_CHARS,
  MAX_SSE_EVENT_CHARS,
  MAX_SSE_LINE_CHARS,
  observeGatewayTelemetry,
  parseGatewayTelemetryValue,
  readGatewayTelemetry,
  telemetryFromPayload,
} from '../src/gateway-usage.ts'
import { parseGoMeter } from '../src/usage/contract.ts'
import { UsageMeter } from '../src/usage/meter.ts'

const OPENCODE = {
  usage: {
    prompt_tokens: 12,
    completion_tokens: 3,
    cost: 0,
    opencode: { billing_source: 'go-plus', list_cost: 0.0123, allowance: 0.011 },
  },
}

describe('gateway telemetry parsing', () => {
  it('reads cost, list cost, allowance, and billing source', () => {
    expect(parseGatewayTelemetryValue(OPENCODE.usage)).toEqual({
      costUsd: 0, listCostUsd: 0.0123, allowanceUsd: 0.011, billingSource: 'go-plus',
    })
    expect(parseGatewayTelemetryValue({ prompt_tokens: 1 })).toBeUndefined()
    expect(parseGatewayTelemetryValue(null)).toBeUndefined()
    expect(parseGatewayTelemetryValue({
      cost: -1, opencode: { list_cost: 'x', allowance: Number.NaN, billing_source: '' },
    })).toEqual({})
  })

  it('finds the extension nested under Chat, Messages, or Responses shapes', () => {
    expect(extractGatewayTelemetry(OPENCODE)).toMatchObject({ billingSource: 'go-plus' })
    expect(extractGatewayTelemetry({ type: 'response.completed', response: { usage: OPENCODE.usage } }))
      .toMatchObject({ allowanceUsd: 0.011 })
    expect(extractGatewayTelemetry({ type: 'message_delta', usage: OPENCODE.usage }))
      .toMatchObject({ listCostUsd: 0.0123 })
    expect(extractGatewayTelemetry({ data: [OPENCODE] })).toMatchObject({ billingSource: 'go-plus' })
    expect(extractGatewayTelemetry({ usage: [{ opencode: { allowance: 0.2 } }] })).toMatchObject({ allowanceUsd: 0.2 })
  })

  it('reads the estimated flag and gateway-billed tokens from the usage extension', () => {
    expect(parseGatewayTelemetryValue({
      cost: 0.25,
      opencode: {
        billing_source: 'byok',
        list_cost: 0.25,
        estimated: true,
        tokens: { input: 1200, output: 300, reasoning: 120, cache_read: 8000, cache_write_5m: 10, cache_write_1h: 5 },
      },
    })).toEqual({
      costUsd: 0.25,
      listCostUsd: 0.25,
      billingSource: 'byok',
      estimated: true,
      billedTokens: { input: 1200, output: 300, reasoning: 120, cacheRead: 8000, cacheWrite: 15 },
    })
    // Malformed token blocks are omitted rather than rejected as a whole.
    expect(parseGatewayTelemetryValue({ opencode: { tokens: { input: '1200', output: 2 } } })).toEqual({})
  })

  it('ignores DONE, malformed payloads, and unrelated usage objects', () => {
    expect(telemetryFromPayload('[DONE]')).toBeUndefined()
    expect(telemetryFromPayload('not json')).toBeUndefined()
    expect(telemetryFromPayload('{"usage":{"prompt_tokens":1}}')).toBeUndefined()
    expect(extractGatewayTelemetry(null)).toBeUndefined()
    const deep = { a: { b: { c: { d: { e: { f: { g: { h: { i: { usage: OPENCODE.usage } } } } } } } } } }
    expect(extractGatewayTelemetry(deep)).toBeUndefined()
  })

  it('reads SSE incrementally and keeps the final, richer usage event', async () => {
    const first = `data: ${JSON.stringify({ usage: { opencode: { billing_source: 'go' } } })}\n\n`
    const second = `data: ${JSON.stringify({ usage: OPENCODE.usage })}\n\n`
    const response = new Response(first + 'event: ping\ndata: {}\n\n' + second + 'data: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
    await expect(readGatewayTelemetry(response)).resolves.toEqual({
      costUsd: 0, listCostUsd: 0.0123, allowanceUsd: 0.011, billingSource: 'go-plus',
    })
  })

  it('reads a non-streaming JSON body and tolerates absent bodies', async () => {
    await expect(readGatewayTelemetry(Response.json(OPENCODE))).resolves.toMatchObject({ billingSource: 'go-plus' })
    expect(await readGatewayTelemetry(new Response(null, { status: 204 }))).toBeUndefined()
    const broken = new Response('{"usage":', { headers: { 'content-type': 'application/json' } })
    await expect(readGatewayTelemetry(broken)).resolves.toBeUndefined()
    expect(observeGatewayTelemetry(new Response('no', { status: 500 }))).toBeUndefined()
    const observed = observeGatewayTelemetry(Response.json(OPENCODE))
    expect(observed).toBeDefined()
    await expect(observed).resolves.toMatchObject({ allowanceUsd: 0.011 })
  })

  it('joins multi-line data fields and strips a leading BOM', async () => {
    const payload = JSON.stringify({ usage: OPENCODE.usage }, null, 2)
    // One `data:` line per JSON line: the event payload is the lines joined
    // back with a newline, which is exactly what a pretty-printed body does.
    const body = `\uFEFF${payload.split('\n').map(line => `data: ${line}`).join('\n')}\n\n`
    await expect(readGatewayTelemetry(new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    }))).resolves.toMatchObject({ allowanceUsd: 0.011 })
  })

  it('handles CRLF and UTF-8 split across chunks, and ignores comments', async () => {
    const payload = `data: ${JSON.stringify({ usage: { cost: 0, opencode: { allowance: 0.5, billing_source: 'go' } } })}`
    const text = `: keep-alive\r\n\r\n${payload}\r\n\r\n`
    const bytes = new TextEncoder().encode(text)
    const chunks: Uint8Array[] = []
    // One byte per chunk: every CRLF pair and multi-byte sequence is split.
    for (const byte of bytes) chunks.push(Uint8Array.of(byte))
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk)
        controller.close()
      },
    })
    await expect(readGatewayTelemetry(new Response(stream, {
      headers: { 'content-type': 'text/event-stream; charset=utf-8' },
    }))).resolves.toEqual({ costUsd: 0, allowanceUsd: 0.5, billingSource: 'go' })
  })

  it('stays bounded on an oversized line, event, or plain body', async () => {
    const hugeLine = `data: ${'x'.repeat(MAX_SSE_LINE_CHARS + 10)}\n\n`
    const good = `data: ${JSON.stringify({ usage: OPENCODE.usage })}\n\n`
    await expect(readGatewayTelemetry(new Response(hugeLine + good, {
      headers: { 'content-type': 'text/event-stream' },
    }))).resolves.toMatchObject({ allowanceUsd: 0.011 })
    const hugeEvent = `${'data: x\n'.repeat(Math.ceil(MAX_SSE_EVENT_CHARS / 7) + 2)}\n`
    await expect(readGatewayTelemetry(new Response(hugeEvent, {
      headers: { 'content-type': 'text/event-stream' },
    }))).resolves.toBeUndefined()
    const hugePlain = 'y'.repeat(MAX_PLAIN_BODY_CHARS + 1)
    await expect(readGatewayTelemetry(new Response(hugePlain, {
      headers: { 'content-type': 'application/json' },
    }))).resolves.toBeUndefined()
  })

  it('classifies an unlabelled body by its first bytes', async () => {
    const sseBody = `data: ${JSON.stringify({ usage: OPENCODE.usage })}\n\n`
    // No content type at all: the frame prefix says SSE.
    await expect(readGatewayTelemetry(new Response(sseBody)))
      .resolves.toMatchObject({ allowanceUsd: 0.011 })
    // Octet-stream with an SSE payload (a proxy rewrote the type).
    await expect(readGatewayTelemetry(new Response(sseBody, {
      headers: { 'content-type': 'application/octet-stream' },
    }))).resolves.toMatchObject({ allowanceUsd: 0.011 })
    // No content type and a JSON body: read as one plain document.
    await expect(readGatewayTelemetry(new Response(JSON.stringify(OPENCODE))))
      .resolves.toMatchObject({ billingSource: 'go-plus' })
  })
})

describe('gateway telemetry in the meter and wire contract', () => {
  it('accumulates reported amounts without treating missing reports as zero', () => {
    const meter = new UsageMeter()
    const usage = { inputTokens: 8, outputTokens: 2 }
    meter.record('m', usage)
    expect(meter.snapshot().totals.gatewayCalls).toBeUndefined()
    meter.record('m', usage, { costUsd: 0, listCostUsd: 0.01, allowanceUsd: 0.01, billingSource: 'go' })
    meter.record('m', usage, { costUsd: 0.02, listCostUsd: 0.03, allowanceUsd: 0.02, billingSource: 'go-plus' })
    const totals = meter.snapshot().totals
    expect(totals).toMatchObject({
      calls: 3, gatewayCalls: 2, gatewayCostUsd: 0.02, gatewayListCostUsd: 0.04,
      gatewayAllowanceUsd: 0.03, billingSource: 'go-plus',
    })
    expect(meter.snapshot().models[0]).toMatchObject({ gatewayCalls: 2, gatewayCostUsd: 0.02 })
  })

  it('round-trips the optional fields through parseGoMeter', () => {
    const meter = new UsageMeter()
    meter.record('m', { inputTokens: 1, outputTokens: 1 }, { costUsd: 0, allowanceUsd: 0.001, billingSource: 'go' })
    const value = meter.snapshot()
    expect(parseGoMeter(value)).toEqual(value)
    expect(parseGoMeter({
      sinceMs: 0, atMs: 0, models: [],
      totals: { calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0 },
    }).totals.gatewayCalls).toBeUndefined()
  })

  it('round-trips estimated and gateway-billed token fields through parseGoMeter', () => {
    const meter = new UsageMeter()
    meter.record('m', { inputTokens: 2, outputTokens: 1 }, {
      costUsd: 0.4,
      estimated: true,
      billedTokens: { input: 2, output: 1, reasoning: 1, cacheRead: 10, cacheWrite: 3 },
    })
    const value = meter.snapshot()
    expect(parseGoMeter(value)).toEqual(value)
    expect(parseGoMeter({ ...value, totals: { ...value.totals, gatewayEstimated: 'yes' } }).totals.gatewayEstimated).toBeUndefined()
    expect(() => parseGoMeter({ ...value, totals: { ...value.totals, gatewayBilledTokens: { input: -1, output: 0 } } })).toThrow(/invalid meter/)
  })
})
