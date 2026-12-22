import { describe, expect, it } from 'vitest'
import {
  extractGatewayTelemetry,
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
})
