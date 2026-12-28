/**
 * Wire contract for the usage Remote.
 *
 * Two readings are exposed, and they answer different questions: `readWindows`
 * asks the gateway what the account has left, and `readMeter` reports what this
 * process has actually spent since it started. Neither is a per-model quota —
 * the endpoint does not publish one — and the client labels them accordingly.
 *
 * @module @dan-ai-studio/dshopencodego/usage/contract
 */

import type { RemoteResult, TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type { GoMeter } from './meter.ts'
import type { GoUsageWindows, UsageWindow } from './windows.ts'
import { remoteCodec } from '../remote-codec.ts'

export type { GoMeter, MeterModelEntry, MeterTotals } from './meter.ts'
export type { GoUsageWindows, UsageWindow } from './windows.ts'

/** Validate one window on the way back from the Host. */
function parseWindow(value: unknown, key: string): UsageWindow {
  if (value === null || typeof value !== 'object') throw new Error(`invalid usage window "${key}"`)
  const row = value as Record<string, unknown>
  if ((row['status'] !== 'ok' && row['status'] !== 'rate-limited')
    || typeof row['percent'] !== 'number' || !Number.isFinite(row['percent'])
    || typeof row['resetsAt'] !== 'string') {
    throw new Error(`invalid usage window "${key}"`)
  }
  return { status: row['status'], percent: row['percent'], resetsAt: row['resetsAt'] }
}

/** Validate a windows reading crossing the wire. */
export function parseUsageWindows(value: unknown): GoUsageWindows {
  if (value === null || typeof value !== 'object') throw new Error('invalid usage reading')
  const row = value as Record<string, unknown>
  return {
    ...typeof row['source'] === 'string' ? { source: row['source'] } : {},
    rolling: parseWindow(row['rolling'], 'rolling'),
    weekly: parseWindow(row['weekly'], 'weekly'),
    monthly: parseWindow(row['monthly'], 'monthly'),
  }
}

function parseTotals(value: unknown): GoMeter['totals'] {
  if (value === null || typeof value !== 'object') throw new Error('invalid meter totals')
  const row = value as Record<string, unknown>
  const count = (key: string): number => {
    const entry = row[key]
    if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0) throw new Error(`invalid meter field "${key}"`)
    return entry
  }
  // Counted fields the host omits when it has nothing to say: an absent count
  // means "not reported", which is not the same reading as a zero, so the
  // omission has to survive the wire.
  const optionalCount = (key: string): number | undefined => row[key] === undefined ? undefined : count(key)
  const reasoningTokens = optionalCount('reasoningTokens')
  const gatewayCalls = optionalCount('gatewayCalls')
  const gatewayCostUsd = optionalCount('gatewayCostUsd')
  const gatewayListCostUsd = optionalCount('gatewayListCostUsd')
  const gatewayAllowanceUsd = optionalCount('gatewayAllowanceUsd')
  const billingSource = typeof row['billingSource'] === 'string' ? row['billingSource'] : undefined
  const gatewayEstimated = row['gatewayEstimated'] === true ? true : undefined
  const parseBilled = (raw: unknown): GoMeter['totals']['gatewayBilledTokens'] => {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid meter field "gatewayBilledTokens"')
    const billed = raw as Record<string, unknown>
    const field = (key: string): number | undefined => {
      const entry = billed[key]
      if (entry === undefined) return undefined
      if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0) {
        throw new Error(`invalid meter field "gatewayBilledTokens.${key}"`)
      }
      return entry
    }
    const input = field('input')
    const output = field('output')
    if (input === undefined || output === undefined) throw new Error('invalid meter field "gatewayBilledTokens"')
    const reasoning = field('reasoning')
    const cacheRead = field('cacheRead')
    const cacheWrite = field('cacheWrite')
    return {
      input,
      output,
      ...reasoning === undefined ? {} : { reasoning },
      ...cacheRead === undefined ? {} : { cacheRead },
      ...cacheWrite === undefined ? {} : { cacheWrite },
    }
  }
  const gatewayBilledTokens = row['gatewayBilledTokens'] === undefined ? undefined : parseBilled(row['gatewayBilledTokens'])
  return {
    calls: count('calls'),
    inputTokens: count('inputTokens'),
    outputTokens: count('outputTokens'),
    cacheReadTokens: count('cacheReadTokens'),
    cacheWriteTokens: count('cacheWriteTokens'),
    totalTokens: count('totalTokens'),
    ...reasoningTokens === undefined ? {} : { reasoningTokens },
    ...gatewayCalls === undefined ? {} : { gatewayCalls },
    ...gatewayCostUsd === undefined ? {} : { gatewayCostUsd },
    ...gatewayListCostUsd === undefined ? {} : { gatewayListCostUsd },
    ...gatewayAllowanceUsd === undefined ? {} : { gatewayAllowanceUsd },
    ...billingSource === undefined ? {} : { billingSource },
    ...gatewayEstimated === undefined ? {} : { gatewayEstimated },
    ...gatewayBilledTokens === undefined ? {} : { gatewayBilledTokens },
  }
}

/** Validate a meter reading crossing the wire. */
export function parseGoMeter(value: unknown): GoMeter {
  if (value === null || typeof value !== 'object') throw new Error('invalid meter reading')
  const row = value as Record<string, unknown>
  if (typeof row['sinceMs'] !== 'number' || typeof row['atMs'] !== 'number' || !Array.isArray(row['models'])) {
    throw new Error('invalid meter reading')
  }
  return {
    sinceMs: row['sinceMs'],
    atMs: row['atMs'],
    totals: parseTotals(row['totals']),
    models: row['models'].map((entry: unknown) => {
      if (entry === null || typeof entry !== 'object') throw new Error('invalid meter model entry')
      const model = (entry as Record<string, unknown>)['model']
      if (typeof model !== 'string') throw new Error('invalid meter model entry')
      return { model, ...parseTotals(entry) }
    }),
  }
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    'dshopencodego/usage-unavailable': {
      /** Whether retrying the same read could succeed. */
      readonly retryable: boolean
      /** Whether a previously displayed reading stays valid. */
      readonly retainPrevious: boolean
      /** Identity of the reading the client already holds, when any. */
      readonly source?: string
    }
  }
  interface TypertRemoteNamespaceMap {
    opencodeGoUsage: {
      readWindows(): Promise<RemoteResult<GoUsageWindows>>
      readMeter(): Promise<RemoteResult<GoMeter>>
    }
  }
}

/** Codec shape accepted by both released and source DSH builds. */
/** Remote methods this package owns, mounted together by the plugin. */
export const usageRemote: TypertRemoteContribution = {
  package: '@dan-ai-studio/dshopencodego',
  descriptors: [
    {
      id: '@dan-ai-studio/dshopencodego#opencodeGoUsage/readWindows',
      service: 'opencodeGoUsage',
      namespace: 'opencodeGoUsage',
      method: 'readWindows',
      invocation: { kind: 'direct' },
      parameters: [],
    result: remoteCodec('@dan-ai-studio/dshopencodego#GoUsageWindows', parseUsageWindows),
    },
    {
      id: '@dan-ai-studio/dshopencodego#opencodeGoUsage/readMeter',
      service: 'opencodeGoUsage',
      namespace: 'opencodeGoUsage',
      method: 'readMeter',
      invocation: { kind: 'direct' },
      parameters: [],
    result: remoteCodec('@dan-ai-studio/dshopencodego#GoMeter', parseGoMeter),
    },
  ],
}
