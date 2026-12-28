/**
 * The session header contract: verbatim session ids, fresh randomness
 * otherwise, and a gateway-owned header nothing may override.
 */
import { describe, expect, it } from 'vitest'
import { opencodeSessionValue, providerHeaders, SESSION_AFFINITY_HEADER, SESSION_HEADER, SESSION_ID_HEADER } from '../src/session-header.ts'

describe('opencodeSessionValue', () => {
  it('sends the conversation id verbatim', () => {
    expect(opencodeSessionValue('session-7f3a')).toBe('session-7f3a')
  })

  it('mints a fresh UUID for a missing or empty id, never a shared constant', () => {
    const first = opencodeSessionValue(undefined)
    const second = opencodeSessionValue(undefined)
    const empty = opencodeSessionValue('')
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    expect(new Set([first, second, empty]).size).toBe(3)
  })
})

describe('providerHeaders', () => {
  it('names the mandatory header, affinity header, and keeps the Harness attribution', () => {
    expect(SESSION_HEADER).toBe('x-opencode-session')
    expect(SESSION_AFFINITY_HEADER).toBe('x-session-affinity')
    const headers = providerHeaders('session-abc')
    expect(headers[SESSION_HEADER]).toBe('session-abc')
    expect(headers[SESSION_AFFINITY_HEADER]).toBe('session-abc')
    expect(typeof headers['user-agent']).toBe('string')
    expect(headers['user-agent']!.length).toBeGreaterThan(0)
  })

  it('carries a minted value when the request names no session, and matches between headers', () => {
    const headers = providerHeaders(undefined)
    expect(headers[SESSION_HEADER]).toMatch(/^[0-9a-f-]{36}$/)
    expect(headers[SESSION_AFFINITY_HEADER]).toBe(headers[SESSION_HEADER])
  })

  it('routes a child session under its root affinity while naming the child itself', () => {
    const headers = providerHeaders('session-child', { root: 'session-root', parent: 'session-parent' })
    expect(headers[SESSION_HEADER]).toBe('session-root')
    expect(headers[SESSION_AFFINITY_HEADER]).toBe('session-root')
    expect(headers['X-Session-Id']).toBe('session-root')
    expect(headers[SESSION_ID_HEADER]).toBe('session-child')
    expect(headers['x-opencode-parent-session-id']).toBe('session-parent')
    expect(headers['x-parent-session-id']).toBe('session-parent')
  })

  it('sends no parent headers for a root session', () => {
    const headers = providerHeaders('session-root')
    expect(headers[SESSION_HEADER]).toBe('session-root')
    expect(headers[SESSION_ID_HEADER]).toBe('session-root')
    expect(headers['x-parent-session-id']).toBeUndefined()
    expect(headers['x-opencode-parent-session-id']).toBeUndefined()
  })
})
