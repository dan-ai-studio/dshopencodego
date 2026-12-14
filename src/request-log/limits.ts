/**
 * Request-log bounds, shared by the schema and the settings page.
 *
 * These live apart from `config.ts` on purpose: the settings page must not
 * drag the configuration module (and its Harness-only imports) into the
 * browser bundle. Import from here on both sides instead.
 *
 * @module @dan-ai-studio/dshopencodego/request-log/limits
 */

/**
 * Default request-log retention: enough to debug a session, small enough to
 * never matter.
 *
 * Raised from 200 to 500 because a single long turn can produce several dozen
 * rows (one per tool round and retry), so 200 ran out within a few sessions and
 * the oldest rows — often the ones that explain how a run started — were the
 * first to go. 500 rows at roughly 2–4 KB each is a few megabytes, and the ring
 * is only allocated when the profile turns the log on.
 */
export const DEFAULT_REQUEST_LOG_MAX_ENTRIES = 500

/** Fewest request-log entries a profile may keep. */
export const MIN_REQUEST_LOG_MAX_ENTRIES = 50

/**
 * Most request-log entries a profile may keep; the buffer is bounded by design.
 *
 * Above the default so "500" is a floor a profile can grow past rather than a
 * ceiling that happens to equal it. 2000 rows is still single-digit megabytes
 * for the record shapes in `store.ts`.
 */
export const MAX_REQUEST_LOG_MAX_ENTRIES = 2000
