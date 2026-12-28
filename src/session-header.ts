/**
 * The session header the OpenCode Go gateway requires.
 *
 * Every inference request must carry `x-opencode-session`; the gateway answers
 * `400 MissingSessionID` without it and routes plus caches by its value. Two
 * rules make that useful rather than merely accepted:
 *
 * 1. The value is the conversation's stable Harness session id, verbatim — the
 *    same string the session log records — so one conversation keeps one
 *    routing bucket and one prompt cache across turns, resume, compaction,
 *    retries, and subagents.
 * 2. A request that carries no session id gets a fresh random value rather than
 *    a shared constant, because a constant would merge unrelated traffic into a
 *    single cache bucket and evict itself.
 *
 * @module @dan-ai-studio/dshopencodego/session-header
 */

import { randomUUID } from 'node:crypto'
import { attributionHeaders } from '@deepseek-ai/dsh-llm'

/** Header name the gateway requires. */
export const SESSION_HEADER = 'x-opencode-session'

/** Session affinity header for gateway routing and prompt caching. */
export const SESSION_AFFINITY_HEADER = 'x-session-affinity'

/** The conversation's own session id (OpenCode's companion header). */
export const SESSION_ID_HEADER = 'x-opencode-session-id'

/**
 * Session lineage for one request, as far as the Host knows it.
 *
 * OpenCode routes and caches subagent/fork traffic under the root session's
 * affinity while still naming the requesting session itself. The adapter
 * supplies this from the DSH agent registry when the session is a child.
 */
export interface SessionLineage {
  /** The direct parent session, when this is a subagent/fork/side session. */
  readonly parent?: string
  /** The root session id shared by the whole lineage. */
  readonly root?: string
}

/**
 * The header value for one request.
 * @param sessionId - the request's session id, if it names one.
 * @returns the exact session id, or a fresh UUID when there is none.
 */
export function opencodeSessionValue(sessionId: string | undefined): string {
  return sessionId !== undefined && sessionId.length > 0 ? sessionId : randomUUID()
}

/**
 * Every header one provider request carries.
 *
 * The attribution `user-agent` is Harness-owned and always present; the session
 * and affinity headers are added on top of it. A caller-supplied header of the
 * same name can never win, because the gateway's routing decision must follow
 * the session, not a deployment string.
 * @param sessionId - the request's session id, if it names one.
 * @param lineage - root/parent lineage when known; absent for root sessions.
 * @returns headers for the pi-ai request options.
 */
export function providerHeaders(sessionId: string | undefined, lineage?: SessionLineage): Record<string, string> {
  const session = opencodeSessionValue(sessionId)
  const affinity = lineage?.root !== undefined && lineage.root.length > 0 ? lineage.root : session
  const parent = lineage?.parent !== undefined && lineage.parent.length > 0 ? lineage.parent : undefined
  return {
    [SESSION_HEADER]: affinity,
    [SESSION_AFFINITY_HEADER]: affinity,
    // OpenCode's own client sends the requesting session separately from the
    // affinity it routes and caches under; a root session has the same value
    // in both, a child shares its root's bucket while still naming itself.
    [SESSION_ID_HEADER]: session,
    'X-Session-Id': affinity,
    ...parent === undefined ? {} : {
      'x-opencode-parent-session-id': parent,
      'x-parent-session-id': parent,
    },
    ...attributionHeaders(),
  }
}
