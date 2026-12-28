/**
 * Wire contract for the catalog Remote.
 *
 * `read` serves the cached snapshot; `refresh` revalidates both sources first.
 * The distinction is the whole point of the settings page's refresh button: the
 * runtime TTL exists so sessions do not re-fetch on every request, and a human
 * asking "what does the gateway serve right now" must not be answered from
 * that cache.
 *
 * @module @dan-ai-studio/dshopencodego/catalog/contract
 */

import type { RemoteResult, TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type { ModelSummary } from '../models.ts'
import type { GoQuota } from '../go-limits.ts'
import { INPUT_MODALITIES } from './metadata.ts'
import { remoteCodec } from '../remote-codec.ts'
import type { InputModality } from './metadata.ts'
import type { CatalogReading } from './reading.ts'

export type { CatalogReading } from './reading.ts'

function parseGoQuota(value: unknown): GoQuota {
  if (value === null || typeof value !== 'object') throw new Error('invalid go quota')
  const row = value as Record<string, unknown>
  const usd = row['monthlyUsd']
  if (usd !== 'unlimited' && (typeof usd !== 'number' || !Number.isFinite(usd))) {
    throw new Error('invalid go quota monthlyUsd')
  }
  const rawPlans = row['byPlan']
  const byPlan: Partial<Record<'go' | 'go-plus' | 'go-teams', number | 'unlimited'>> = {}
  if (rawPlans !== null && typeof rawPlans === 'object' && !Array.isArray(rawPlans)) {
    for (const plan of ['go', 'go-plus', 'go-teams'] as const) {
      const entry = (rawPlans as Record<string, unknown>)[plan]
      if (entry === 'unlimited' || (typeof entry === 'number' && Number.isFinite(entry))) byPlan[plan] = entry
    }
  }
  return { monthlyUsd: usd as number | 'unlimited', ...Object.keys(byPlan).length === 0 ? {} : { byPlan } }
}

function parseCost(value: unknown): { input: number; output: number; cacheRead?: number; cacheWrite?: number } {
  if (value === null || typeof value !== 'object') throw new Error('invalid model cost')
  const row = value as Record<string, unknown>
  const rate = (key: string): number => {
    const entry = row[key]
    if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0) throw new Error(`invalid model cost "${key}"`)
    return entry
  }
  return {
    input: rate('input'),
    output: rate('output'),
    ...typeof row['cacheRead'] === 'number' ? { cacheRead: rate('cacheRead') } : {},
    ...typeof row['cacheWrite'] === 'number' ? { cacheWrite: rate('cacheWrite') } : {},
  }
}

/** Recognised input modalities out of one wire value; absent when none survive. */
function parseModalities(value: unknown): { inputModalities?: readonly InputModality[] } {
  if (!Array.isArray(value)) return {}
  const kept = INPUT_MODALITIES.filter(modality => (value as unknown[]).includes(modality))
  return kept.length === 0 ? {} : { inputModalities: kept }
}

function parseModel(value: unknown): ModelSummary {
  if (value === null || typeof value !== 'object') throw new Error('invalid catalog model')
  const row = value as Record<string, unknown>
  if (typeof row['id'] !== 'string' || row['id'].length === 0) throw new Error('invalid catalog model id')
  return {
    id: row['id'],
    name: typeof row['name'] === 'string' ? row['name'] : row['id'],
    ...typeof row['contextWindow'] === 'number' ? { contextWindow: row['contextWindow'] } : {},
    ...typeof row['maxInputTokens'] === 'number' ? { maxInputTokens: row['maxInputTokens'] } : {},
    ...typeof row['maxTokens'] === 'number' ? { maxTokens: row['maxTokens'] } : {},
    ...typeof row['deprecated'] === 'boolean' ? { deprecated: row['deprecated'] } : {},
    ...typeof row['releaseDate'] === 'string' ? { releaseDate: row['releaseDate'] } : {},
    ...row['goQuota'] === undefined ? {} : { goQuota: parseGoQuota(row['goQuota']) },
    ...row['cost'] === undefined ? {} : { cost: parseCost(row['cost']) },
    // `document` is the provider's own endpoint table — the most authoritative
    // evidence there is — so it must survive the wire. Dropping it made a
    // documented protocol indistinguishable from an unknown one on the page.
    ...row['protocolSource'] === 'builtin' || row['protocolSource'] === 'document'
      || row['protocolSource'] === 'online'
      || row['protocolSource'] === 'inferred' || row['protocolSource'] === 'override'
      ? { protocolSource: row['protocolSource'] } : {},
    ...typeof row['assumedLimits'] === 'boolean' ? { assumedLimits: row['assumedLimits'] } : {},
    // The default-switch answer the settings page renders. Dropping it made
    // every non-deprecated row look enabled while the Host enabled only the
    // free tiers and the top paid models.
    ...typeof row['recommended'] === 'boolean' ? { recommended: row['recommended'] } : {},
    ...parseModalities(row['inputModalities']),
    ...typeof row['configurationMissing'] === 'string' ? { configurationMissing: row['configurationMissing'] } : {},
  }
}

/**
 * One source the catalog could not read, as it crosses the wire.
 *
 * Absent means the payload predates the field — a cached client bundle with a
 * newer host — and such a reading simply has no degradation to report.
 */
function parseDegradations(value: unknown): readonly { readonly source: 'metadata' | 'document'; readonly reason: string }[] {
  if (!Array.isArray(value)) return []
  const kept: { source: 'metadata' | 'document'; reason: string }[] = []
  for (const item of value) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue
    const row = item as Record<string, unknown>
    if (row['source'] !== 'metadata' && row['source'] !== 'document') continue
    if (typeof row['reason'] !== 'string') continue
    kept.push({ source: row['source'], reason: row['reason'] })
  }
  return kept
}

/** Validate a catalog reading crossing the wire. */
export function parseCatalogReading(value: unknown): CatalogReading {
  if (value === null || typeof value !== 'object') throw new Error('invalid catalog reading')
  const row = value as Record<string, unknown>
  const counts = row['counts']
  if (!Array.isArray(row['models']) || typeof row['stale'] !== 'boolean'
    || typeof row['fetchedAtMs'] !== 'number' || counts === null || typeof counts !== 'object') {
    throw new Error('invalid catalog reading')
  }
  const numbers = counts as Record<string, unknown>
  const count = (key: string): number => {
    const entry = numbers[key]
    if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0) throw new Error(`invalid catalog count "${key}"`)
    return entry
  }
  const quotaSource = row['quotaSource']
  // Absent means the payload predates the field — a cached client bundle with a
  // newer host — and the seed is what such a reading actually carries. `gateway`
  // is the live first-party figure; `document` is the provider's page; `seed` is
  // the frozen transcription the page dates explicitly.
  if (quotaSource !== undefined && quotaSource !== 'gateway'
    && quotaSource !== 'document' && quotaSource !== 'seed') {
    throw new Error('invalid catalog quota source')
  }
  return {
    models: row['models'].map(parseModel),
    stale: row['stale'],
    ...typeof row['error'] === 'string' ? { error: row['error'] } : {},
    degradations: parseDegradations(row['degradations']),
    ...typeof row['factsCachedAt'] === 'number' ? { factsCachedAt: row['factsCachedAt'] } : {},
    ...row['cached'] === true ? { cached: true } : {},
    fetchedAtMs: row['fetchedAtMs'],
    quotaSource: quotaSource ?? 'seed',
    counts: {
      total: count('total'),
      enabled: count('enabled'),
      deprecated: count('deprecated'),
      unconfigured: count('unconfigured'),
      inferred: count('inferred'),
    },
  }
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespaceMap {
    opencodeGoCatalog: {
      read(): Promise<RemoteResult<CatalogReading>>
      refresh(): Promise<RemoteResult<CatalogReading>>
    }
  }
}

/** Codec shape accepted by both released and source DSH builds. */
const codec = remoteCodec('@dan-ai-studio/dshopencodego#CatalogReading', parseCatalogReading)

/** Remote methods the catalog owns. */
export const catalogRemote: TypertRemoteContribution = {
  package: '@dan-ai-studio/dshopencodego',
  descriptors: [
    {
      id: '@dan-ai-studio/dshopencodego#opencodeGoCatalog/read',
      service: 'opencodeGoCatalog',
      namespace: 'opencodeGoCatalog',
      method: 'read',
      invocation: { kind: 'direct' },
      parameters: [],
      result: codec,
    },
    {
      id: '@dan-ai-studio/dshopencodego#opencodeGoCatalog/refresh',
      service: 'opencodeGoCatalog',
      namespace: 'opencodeGoCatalog',
      method: 'refresh',
      invocation: { kind: 'direct' },
      parameters: [],
      result: codec,
    },
  ],
}
