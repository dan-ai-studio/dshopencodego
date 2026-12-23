/**
 * One complete route configuration for the suites.
 *
 * Every field the adapter reads is present with the documented default, so a
 * test states only what it changes and a new required field is added here
 * once instead of in eight copies.
 *
 * @module tests/helpers/config
 */

import type { OpencodeGoConfig } from '../../src/config.ts'

export function testConfig(baseURL: string, overrides: Partial<OpencodeGoConfig> = {}): OpencodeGoConfig {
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
