/**
 * The "OpenCode Go" settings page.
 *
 * It answers three questions in one place: is the route usable (credential
 * state), what does the gateway serve right now (the catalog reading, with the
 * refresh that bypasses the runtime cache), and how is each model called (the
 * protocol source, so an inferred guess is visible rather than silent). The
 * per-model switches and the refresh interval are written back through the
 * settings scope, which the page degrades out of when a composition has none.
 *
 * @module @dan-ai-studio/dshopencodego/client/Section
 */

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { CatalogReading } from '../catalog/contract.ts'
import type { DesktopReading } from '../update/contract.ts'
import type { NetworkReading } from '../network/contract.ts'
import type { RequestLogSnapshot } from '../request-log/contract.ts'
import type { UpdateStatus } from '../update/contract.ts'
import { PACKAGE_NAME, REPOSITORY } from '../update/check.ts'
import { DEFAULT_KEEP_ALIVE_TIMEOUT_MS, MAX_KEEP_ALIVE_TIMEOUT_SECONDS } from '../network/keep-alive.ts'

/**
 * Bounds for the connect timeout, in seconds.
 *
 * Mirrors `connectTimeoutMs` in `src/config.ts`: the page edits seconds while
 * the profile stores milliseconds, and the Host schema is the authority.
 */
const DEFAULT_CONNECT_TIMEOUT_SECONDS = 10
const MAX_CONNECT_TIMEOUT_SECONDS = Math.floor(2_147_483_647 / 1000)
import {
  DEFAULT_REQUEST_LOG_MAX_ENTRIES,
  MAX_REQUEST_LOG_MAX_ENTRIES,
  MIN_REQUEST_LOG_MAX_ENTRIES,
} from '../request-log/limits.ts'
import { allowanceForPlan, isGoPlan, SEED_TRANSCRIBED } from '../go-limits.ts'
import type { GoPlan } from '../go-limits.ts'
import { isModelEnabled } from '../models.ts'
import { isAddress } from './address.ts'
import { compactCount, INITIAL_FILTER, inputModalityLabels, visibleModels } from './model-view.ts'
import type { ModelFilter, ModelSort } from './model-view.ts'
import css from './section.module.css'

/** Credential reference the route resolves. */
export const API_KEY_REF = 'OPENCODE_GO_API_KEY'

/** The settings fields this page owns. */
interface SectionSettings {
  readonly modelVisibility: Record<string, boolean>
  readonly refreshMinutes: number
  /** Addresses the gateway may be pinned to, by host name. */
  readonly pinnedAddresses: Record<string, string>
  /** Idle time a gateway connection is kept, in milliseconds. */
  readonly keepAliveTimeoutMs: number
  /** Longest wait for one TCP connection to the gateway, in milliseconds. */
  readonly connectTimeoutMs: number
  /** Whether the per-request log records anything at all. */
  readonly requestLogEnabled: boolean
  /** Whether the request log keeps debug detail. */
  readonly requestLogDebug: boolean
  /** How many request-log entries the Host keeps. */
  readonly requestLogMaxEntries: number
  /** Subscription tier used for allowances and default ranking. */
  readonly goPlan: GoPlan
  /** Whether official-host inference requests may use gzip. */
  readonly requestGzip: boolean
}

/** The read/write contract of the settings scope, structurally typed. */
export interface SettingsScopeLike {
  getSnapshot(): {
    readonly status: 'loading' | 'ready' | 'unavailable'
    readonly value: unknown
    readonly revision: number | undefined
    readonly writable: boolean
  }
  subscribe(listener: () => void): () => void
  set(field: string, value: unknown): Promise<void | boolean>
}

/** One host package-manager namespace, as this page uses it. */
interface PluginManagerLike {
  /** Two business arguments: the spec and its options (both declared in the descriptor). */
  inspect(spec: string, options?: { registry?: unknown }): Promise<unknown>
  removeBundle(name: string): Promise<RemoteResult<PluginManagerChange>>
  installBundle(spec: string, options?: { saveExact?: boolean; enabled?: boolean }): Promise<RemoteResult<PluginManagerChange>>
}

/**
 * Live holder for that namespace.
 *
 * It is a holder rather than a value because the namespace mounts after this
 * page is built: the client entry fills it through `ctx.inject`, which fires
 * once the providing fiber is actually usable. A one-shot `ctx.get()` is
 * strict and answers `undefined` while that fiber is still inactive — taking
 * it once during apply made this page report "no plugin manager" forever on a
 * composition that plainly has one.
 */
export interface PluginManagerHolder {
  /** Explicitly `undefined`-able: the holder is cleared when the fiber goes away. */
  current?: PluginManagerLike | undefined
}

/** The subset of the client context this page uses. */
export interface SectionServices {
  readonly remote: {
    readonly opencodeGoCatalog: {
      read(): Promise<RemoteResult<CatalogReading>>
      refresh(): Promise<RemoteResult<CatalogReading>>
    }
    /**
     * The update Remote. Optional because the section is built as soon as the
     * catalog and credentials are visible, which can precede the rest of this
     * package's own Remote contribution — the mount is asynchronous and
     * registers namespace by namespace.
     */
    readonly opencodeGoUpdate?: {
      readUpdate(): Promise<RemoteResult<UpdateStatus>>
      refreshUpdate(): Promise<RemoteResult<UpdateStatus>>
      /**
       * The desktop download feed, added to this namespace in 0.1.97.
       *
       * It rides the update Remote rather than one of its own: a separate
       * namespace has to be listed in both the Host contribution and the
       * Client's ``, and a namespace missing from either side is
       * invisible in a way that removes the whole settings section (0.1.92).
       * Optional because a Host older than 0.1.97 answers neither method.
       */
      readDesktop?(): Promise<RemoteResult<DesktopReading>>
      refreshDesktop?(): Promise<RemoteResult<DesktopReading>>
    }
    /**
     * The gateway's pin.
     *
     * Optional because the mount is asynchronous and registers namespace by
     * namespace: the page is built as soon as the catalog and credentials are
     * visible, which can precede the rest of this package's own Remote
     * contribution. Without it the page shows no pin at all rather than
     * failing to render.
     */
    readonly opencodeGoNetwork?: {
      readNetwork(): Promise<RemoteResult<NetworkReading>>
    }
    /**
     * The request-log snapshot. Optional for the same mount-ordering reason:
     * without it the viewer button stays hidden rather than failing.
     */
    readonly opencodeGoRequestLog?: {
      readLog(): Promise<RemoteResult<RequestLogSnapshot>>
    }
    readonly credentials: {
      describe(refs: string[]): Promise<RemoteResult<Record<string, { configured: boolean }>>>
      set(ref: string, value: string): Promise<RemoteResult<unknown>>
      unset(ref: string): Promise<RemoteResult<unknown>>
    }
  }
  /**
   * The host's own package manager, used only to apply an update.
   *
   * Optional on purpose: the plugin manager is a separate host plugin a
   * composition may omit, and requiring it would withdraw this whole settings
   * section when it is absent. Without it the page still reports update
   * availability; only the one-click apply says why it cannot run.
   */
  readonly pluginManager?: PluginManagerHolder
  /** Absent in a composition without a settings surface: the page turns read-only. */
  readonly scope: SettingsScopeLike | undefined
}

/** The host package-manager outcome fields this page reads; anything else rides along untouched. */
interface PluginManagerChange {
  readonly application?: string
  readonly version?: string
  readonly pendingBuilds?: unknown
  readonly error?: { readonly code?: string; readonly message?: string }
}

/** Where the one-click update stands. `idle` hides the panel entirely. */
type UpdatePhase = 'idle' | 'checking' | 'current' | 'ready' | 'confirming' | 'updating' | 'done' | 'failed'

/** Update panel state; absence-shaped so a partial update can clear it. */
interface UpdatePanel {
  readonly phase: UpdatePhase
  readonly status: UpdateStatus | undefined
  /** Raw host detail; the page prefixes a translated label at render. */
  readonly message: string | undefined
}

/**
 * Where the desktop download check stands.
 *
 * `ready` means the feed named an installer, `empty` means it answered without
 * one, and `failed` means it did not answer at all — three different facts the
 * page must not collapse into one another.
 */
type DesktopPhase = 'idle' | 'checking' | 'ready' | 'empty' | 'failed'

/** Desktop download panel state; absence-shaped like the update panel. */
interface DesktopPanel {
  readonly phase: DesktopPhase
  readonly reading: DesktopReading | undefined
  /** Raw host detail; the page prefixes a translated label at render. */
  readonly message: string | undefined
  /** Set after a successful copy, so the button can confirm. */
  readonly copied: boolean
}

/** Why a settings write did not land, in a form the page can translate. */
type WriteFailure =
  | { readonly kind: 'rejected' }
  | { readonly kind: 'failed'; readonly message: string }

/** What the page renders. Fields are explicit about absence so a partial
 * update can clear one under `exactOptionalPropertyTypes`. */
interface SectionState {
  readonly loading: boolean
  readonly reading: CatalogReading | undefined
  readonly keyConfigured: boolean | undefined
  /** Catalog-side trouble (read or refresh). */
  readonly failure: string | undefined
  /** Settings-write trouble, kept apart from the catalog's own status line. */
  readonly writeFailure: WriteFailure | undefined
  /** The gateway's pin, as the Host reports it. */
  readonly network: NetworkReading | undefined
  /** The pin could not be read; the page says so instead of guessing. */
  readonly networkFailure: string | undefined
  /** The address in the field is not one a socket can be sent to. */
  readonly pinInvalid: boolean
  /** Set after a successful key write, so the button can confirm. */
  readonly saved: boolean | undefined
  readonly settings: SectionSettings | undefined
  readonly writable: boolean
  readonly saving: boolean
  /** The human's narrowing of the model list; never written to the Host. */
  readonly filter: ModelFilter
  /** One-click update panel; `idle` renders nothing. */
  readonly update: UpdatePanel
  /** Desktop download panel; `idle` renders nothing. */
  readonly desktop: DesktopPanel
}

/** How long a burst of switch flips is coalesced before one settings write. */
export const VISIBILITY_WRITE_DELAY_MS = 250

/**
 * How long a stale reading waits before the page asks again on its own.
 *
 * A mount that starts while the Host is still refreshing (every restart
 * does exactly that) would otherwise show yesterday's date until the reader
 * thought to refresh by hand. The follow-up reads are plain reads — the
 * Host answers from what it has, and its own back-off decides how often
 * the gateway is really asked — so an open page costs one local read per
 * interval and no extra wire traffic of its own.
 */
export const FOLLOW_UP_MS = 5_000

/** Human-readable message from a thrown value or a Remote error object. */
function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error !== null && typeof error === 'object' && 'message' in error
    && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message
  }
  return String(error)
}

/**
 * A number setting edited as a local draft and committed on blur / Enter.
 * Writing on every keystroke made clearing the field send 0 (rejected, then
 * the controlled value snapped back) and disabled the input mid-edit while
 * the Host saved each partial number.
 */
function NumberSettingRow({ id, label, hint, value, min, max, disabled, onCommit }: {
  readonly id: string
  readonly label: string
  readonly hint: string
  readonly value: number | string
  readonly min: number
  readonly max: number
  readonly disabled: boolean
  readonly onCommit: (value: number) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => { setDraft(String(value)) }, [value])
  const commit = (): void => {
    const parsed = Number(draft)
    if (draft.trim() === '' || !Number.isFinite(parsed) || parsed < min || parsed > max) {
      setDraft(String(value))
      return
    }
    if (parsed !== value) onCommit(parsed)
  }
  return (
    <div className={css.row}>
      <label className={css.hint} htmlFor={id}>{label}</label>
      <input
        id={id}
        className={css.number}
        type="number"
        min={min}
        max={max}
        disabled={disabled}
        value={draft}
        onChange={event => { setDraft(event.target.value) }}
        onBlur={commit}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
      <span className={css.hint}>{hint}</span>
    </div>
  )
}

const INITIAL: SectionState = {
  loading: true,
  reading: undefined,
  keyConfigured: undefined,
  failure: undefined,
  writeFailure: undefined,
  network: undefined,
  networkFailure: undefined,
  pinInvalid: false,
  saved: undefined,
  settings: undefined,
  writable: false,
  saving: false,
  filter: INITIAL_FILTER,
  update: { phase: 'idle', status: undefined, message: undefined },
  desktop: { phase: 'idle', reading: undefined, message: undefined, copied: false },
}

/** Read the fields this page owns out of a settings snapshot value. */
function settingsOf(value: unknown): SectionSettings | undefined {
  if (value === null || typeof value !== 'object') return undefined
  const record = value as Record<string, unknown>
  const visibility = record['modelVisibility']
  const minutes = record['refreshMinutes']
  if (visibility === null || typeof visibility !== 'object' || typeof minutes !== 'number') return undefined
  const entries = Object.entries(visibility as Record<string, unknown>)
    .filter(([, enabled]) => typeof enabled === 'boolean')
  const pins = record['pinnedAddresses']
  const pinEntries = pins !== null && typeof pins === 'object'
    ? Object.entries(pins as Record<string, unknown>)
      .filter(([, address]) => typeof address === 'string')
    : []
  // A profile written before this field existed has no value for it, and the
  // schema's own default then applies — the same number an unwritten field
  // means everywhere else.
  const keepAlive = record['keepAliveTimeoutMs']
  const connect = record['connectTimeoutMs']
  // The request-log master switch defaults off; the debug switch stays
  // off. An old profile that never wrote these fields reads the same
  // values the schema fills in.
  const requestLogEnabled = record['requestLogEnabled']
  const requestLogDebug = record['requestLogDebug']
  const requestLogMaxEntries = record['requestLogMaxEntries']
  return {
    modelVisibility: Object.fromEntries(entries) as Record<string, boolean>,
    refreshMinutes: minutes,
    pinnedAddresses: Object.fromEntries(pinEntries) as Record<string, string>,
    keepAliveTimeoutMs: typeof keepAlive === 'number' ? keepAlive : DEFAULT_KEEP_ALIVE_TIMEOUT_MS,
    connectTimeoutMs: typeof connect === 'number' ? connect : DEFAULT_CONNECT_TIMEOUT_SECONDS * 1000,
    requestLogEnabled: typeof requestLogEnabled === 'boolean' ? requestLogEnabled : false,
    requestLogDebug: typeof requestLogDebug === 'boolean' ? requestLogDebug : false,
    requestLogMaxEntries: typeof requestLogMaxEntries === 'number'
      ? requestLogMaxEntries
      : DEFAULT_REQUEST_LOG_MAX_ENTRIES,
    goPlan: isGoPlan(record['goPlan']) ? record['goPlan'] : 'go',
    requestGzip: typeof record['requestGzip'] === 'boolean' ? record['requestGzip'] : true,
  }
}

/** Owns the page's state and talks to the Host Remotes and the settings scope. */
export class SectionController {
  private state: SectionState = INITIAL
  private readonly listeners = new Set<() => void>()
  private readonly services: SectionServices
  private readonly disposers: Array<() => void> = []
  /** Latest visibility dict awaiting its coalesced write. */
  private pendingVisibility: Record<string, boolean> | undefined
  /** Timer of the coalescing window, when one is armed. */
  private visibilityTimer: ReturnType<typeof setTimeout> | undefined
  /** The armed stale-reading follow-up, if one is waiting. */
  private followTimer: ReturnType<typeof setTimeout> | undefined
  /** Once disposed, async completions must not re-arm timers or writes. */
  private disposed = false

  constructor(services: SectionServices) {
    this.services = services
    const scope = services.scope
    if (scope !== undefined) {
      const sync = (): void => {
        const snapshot = scope.getSnapshot()
        this.set({ settings: settingsOf(snapshot.value), writable: snapshot.writable })
      }
      sync()
      this.disposers.push(scope.subscribe(sync))
    }
    void this.load(false)
    void this.loadKey()
    void this.loadNetwork()
    void this.checkUpdate(false)
    void this.checkDesktop(false)
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  snapshot = (): SectionState => this.state

  /** Drop every listener and scope subscription; the slot's effect calls this. */
  dispose(): void {
    this.disposed = true
    this.listeners.clear()
    for (const dispose of this.disposers.splice(0)) dispose()
    if (this.followTimer !== undefined) {
      clearTimeout(this.followTimer)
      this.followTimer = undefined
    }
    // A coalesced write that is still waiting must reach the Host.
    const scope = this.services.scope
    if (this.visibilityTimer !== undefined && scope !== undefined) void this.flushVisibility(scope)
  }

  private set(next: Partial<SectionState>): void {
    this.state = { ...this.state, ...next }
    for (const listener of this.listeners) listener()
  }

  /** Read the catalog, or revalidate it when `refresh` is set. */
  async load(refresh: boolean): Promise<void> {
    this.set({ loading: true, failure: undefined })
    try {
      const result = refresh
        ? await this.services.remote.opencodeGoCatalog.refresh()
        : await this.services.remote.opencodeGoCatalog.read()
      if (!result.ok) throw result.error
      this.set({ loading: false, reading: result.value, failure: undefined })
      if (result.value.cached === true) this.followReading()
    } catch (error: unknown) {
      // A failed refresh keeps the previous reading visible and says why.
      this.set({
        loading: false,
        failure: error instanceof Error ? error.message : 'the catalog is unavailable',
      })
    }
  }

  /**
   * Re-read a stale reading until it turns live, then stop.
   *
   * Only one follow-up is ever armed. The Host decides the real refresh
   * rhythm, so this never hammers the gateway — a follow-up is a plain
   * `read`, and the Host's own back-off decides how often the gateway is
   * really asked. A failed or still-stale read re-arms; only a live reading
   * or a disposal lets it lapse.
   */
  private followReading(): void {
    if (this.disposed) return
    if (this.followTimer !== undefined) return
    const timer = setTimeout(() => {
      this.followTimer = undefined
      if (this.disposed) return
      void (async () => {
        try {
          const result = await this.services.remote.opencodeGoCatalog.read()
          if (this.disposed) return
          if (result.ok) {
            this.set({ reading: result.value, failure: undefined })
            if (result.value.cached !== true) return
          }
        } catch {
          // The Host is unreachable: the page keeps its reading and its hint.
        }
        if (!this.disposed) this.followReading()
      })()
    }, FOLLOW_UP_MS)
    // A composition that never disposes must not be held open by this: the
    // timer is a convenience, never a reason to stay alive.
    const releasable = timer as unknown as { unref?: () => void }
    if (typeof releasable.unref === 'function') releasable.unref()
    this.followTimer = timer
  }

  async loadKey(): Promise<void> {
    try {
      const described = await this.services.remote.credentials.describe([API_KEY_REF])
      if (!described.ok) throw described.error
      this.set({ keyConfigured: described.value[API_KEY_REF]?.configured === true })
    } catch {
      // An undescribed credential is reported as unknown, never as absent.
      this.set({ keyConfigured: undefined })
    }
  }

  /**
   * Read the gateway's pin.
   *
   * The Host owns the answer: the address in force is not always the one in
   * the configuration, because an address that was found to be gone leaves
   * the requests on the system's own resolution.
   */
  async loadNetwork(): Promise<void> {
    const remote = this.services.remote.opencodeGoNetwork
    if (remote === undefined) return
    try {
      const result = await remote.readNetwork()
      if (!result.ok) throw result.error
      this.set({ network: result.value, networkFailure: undefined })
    } catch (error: unknown) {
      this.set({
        network: undefined,
        networkFailure: error instanceof Error ? error.message : 'the gateway pin could not be read',
      })
    }
  }

  /**
   * Read one request-log snapshot for the viewer. The viewer opens it on
   * demand and refreshes it when asked; nothing polls, so a closed viewer
   * costs no wire traffic at all.
   */
  async readRequestLog(): Promise<RequestLogSnapshot> {
    const remote = this.services.remote.opencodeGoRequestLog
    if (remote === undefined) throw new Error('the request-log Remote is not mounted')
    const result = await remote.readLog()
    if (!result.ok) throw result.error
    return result.value
  }

  /**
   * Pin the gateway to one address.
   *
   * The address is checked before it is written: a typo that reached the
   * Host would be ignored there, so the page would claim a pin that is not
   * in force while the request quietly used the system's resolution.
   * @param address - the address as typed.
   */
  async savePin(address: string): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    const host = this.state.network?.host ?? ''
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (host.length === 0) return
    const trimmed = address.trim()
    if (!isAddress(trimmed)) {
      this.set({ pinInvalid: true })
      return
    }
    await this.write(
      () => scope.set('pinnedAddresses', { ...current.pinnedAddresses, [host]: trimmed }),
      () => {
        this.set({ pinInvalid: false })
        void this.loadNetwork()
      },
    )
  }

  /** Unpin the gateway; its name goes back to the system's own resolution. */
  async clearPin(): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    const host = this.state.network?.host ?? ''
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (host.length === 0) return
    const rest = { ...current.pinnedAddresses }
    delete rest[host]
    await this.write(
      () => scope.set('pinnedAddresses', rest),
      () => { void this.loadNetwork() },
    )
  }

  /**
   * The update Remote.
   *
   * `client/index.ts` declares `remote.opencodeGoUpdate` in its inject list,
   * so by the time this controller exists the namespace is mounted. The guard
   * below is therefore a defensive assertion, not a wait: Cordis throws
   * `cannot get property "…" without inject` on an undeclared read rather
   * than returning undefined, which is how an omitted dependency once turned
   * this panel into a permanently blank row.
   * @returns the mounted update Remote.
   * @throws {Error} `remote-not-mounted` when the namespace is absent.
   */
  private updateRemote(): {
    readUpdate(): Promise<RemoteResult<UpdateStatus>>
    refreshUpdate(): Promise<RemoteResult<UpdateStatus>>
  } {
    const remote = this.services.remote.opencodeGoUpdate
    if (remote === undefined) throw new Error('remote-not-mounted')
    return remote
  }

  /**
   * Ask the Host whether a newer release is published.
   *
   * The Host answers from a cached registry reading and fails silent, so an
   * unreachable registry still answers "no update known" rather than erroring
   * the page. Runs once with the page and again only on explicit refresh.
   *
   * Both wire methods take zero arguments: the gateway client rejects any
   * call whose positional arity differs from the descriptor's `parameters`,
   * so the cached read and the forced refresh are two methods (`readUpdate`
   * / `refreshUpdate`), never one method with a flag.
   */
  async checkUpdate(force: boolean): Promise<void> {
    const previous = this.state.update
    this.set({ update: { ...previous, phase: 'checking', message: undefined } })
    try {
      const remote = this.updateRemote()
      const result = force ? await remote.refreshUpdate() : await remote.readUpdate()
      if (!result.ok) throw result.error
      const status = result.value
      this.set({
        update: {
          // An unanswered lookup is not "up to date": rendering the two alike
          // would report an unreachable registry as a current version, which
          // is the same silent lie that once hid this panel entirely.
          phase: !status.checked
            ? 'failed'
            : status.available && status.latest !== undefined ? 'ready' : 'current',
          status,
          message: status.checked ? undefined : 'registry-unreachable',
        },
      })
    } catch (error: unknown) {
      // A failed check stays visible with its own retry. Returning to `idle`
      // renders nothing at all, which once hid every failure — including the
      // mount race above — behind a blank panel.
      this.set({
        update: {
          phase: 'failed',
          status: previous.status,
          message: error instanceof Error ? error.message : 'the update check failed',
        },
      })
    }
  }

  /**
   * The desktop download methods, when the running Host offers them.
   *
   * They ride `remote.opencodeGoUpdate` — a namespace this page already
   * injects — so there is no second namespace to keep in sync between the Host
   * contribution and the Client's `$mount`. That sync is what broke 0.1.92:
   * a namespace present on one side only leaves the page unable to read it,
   * and a *declared* missing namespace removes the whole section.
   * @returns the two zero-argument wire calls, or undefined on an older Host.
   */
  private desktopRemote(): {
    readDesktop(): Promise<RemoteResult<DesktopReading>>
    refreshDesktop(): Promise<RemoteResult<DesktopReading>>
  } | undefined {
    const remote = this.services.remote.opencodeGoUpdate
    if (remote?.readDesktop === undefined || remote.refreshDesktop === undefined) return undefined
    return {
      readDesktop: () => remote.readDesktop!(),
      refreshDesktop: () => remote.refreshDesktop!(),
    }
  }

  /**
   * Ask the Host which installer the desktop download host publishes.
   *
   * The Host answers from a cached feed reading and fails silent, so an
   * unreachable download host still answers "no installer known" rather than
   * erroring the page. Runs once with the page and again only on explicit
   * refresh — same shape as the update check, and for the same reason: both
   * wire methods take zero arguments.
   */
  async checkDesktop(force: boolean): Promise<void> {
    const previous = this.state.desktop
    this.set({ desktop: { ...previous, phase: 'checking', message: undefined, copied: false } })
    try {
      const remote = this.desktopRemote()
      if (remote === undefined) throw new Error('remote-not-mounted')
      const result = force ? await remote.refreshDesktop() : await remote.readDesktop()
      if (!result.ok) throw result.error
      const reading = result.value
      this.set({
        desktop: {
          // An unanswered feed is not "nothing published": rendering the two
          // alike would report a dead download host as an empty channel.
          phase: !reading.checked ? 'failed' : reading.release === undefined ? 'empty' : 'ready',
          reading,
          message: reading.checked ? undefined : 'feed-unreachable',
          copied: false,
        },
      })
    } catch (error: unknown) {
      // A failed check stays visible with its own retry, exactly like the
      // update panel's: going back to `idle` would hide the failure.
      this.set({
        desktop: {
          phase: 'failed',
          reading: previous.reading,
          message: error instanceof Error ? error.message : 'the download check failed',
          copied: false,
        },
      })
    }
  }

  /** Copy the installer address to the clipboard; the address stays on screen either way. */
  async copyDesktopAddress(): Promise<void> {
    const url = this.state.desktop.reading?.release?.url
    if (url === undefined) return
    try {
      const clipboard = globalThis.navigator?.clipboard
      if (clipboard === undefined) throw new Error('no clipboard')
      await clipboard.writeText(url)
      this.set({ desktop: { ...this.state.desktop, copied: true, message: undefined } })
    } catch {
      // A clipboard the browser refuses is not a failed check: the address is
      // still on screen, so the page says to copy it by hand.
      this.set({ desktop: { ...this.state.desktop, copied: false, message: 'copy-failed' } })
    }
  }

  /** Arm the confirm step; the destructive two-step runs only from `applyUpdate`. */
  armUpdate(): void {
    if (this.state.update.phase === 'ready') {
      this.set({ update: { ...this.state.update, phase: 'confirming' } })
    }
  }

  /** Stand down from the confirm step without doing anything. */
  disarmUpdate(): void {
    if (this.state.update.phase === 'confirming') {
      this.set({ update: { ...this.state.update, phase: 'ready' } })
    }
  }

  /** Read one field off an unknown host answer without guessing its shape. */
  private static field(value: unknown, key: string): unknown {
    return value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
  }

  /**
   * One-click update: inspect, then the host's own remove + install.
   *
   * This mirrors the official plugin-update button exactly — the plugin never
   * touches its own files. `removeBundle` stops the running build first, so
   * the install call that follows is issued by this page (which survives),
   * not by the Host code being removed. Outcomes that need a human —
   * incompatibility (never auto-exempted), pending build approvals, a removal
   * that needs a restart first — surface as guidance, never as silent retries.
   */
  async applyUpdate(): Promise<void> {
    const status = this.state.update.status
    const latest = status?.latest
    if (this.state.update.phase !== 'confirming' || latest === undefined) return
    const manager = this.services.pluginManager?.current
    if (manager === undefined) {
      this.set({ update: { phase: 'failed', status, message: 'no-plugin-manager' } })
      return
    }
    const spec = `${PACKAGE_NAME}@${latest}`
    this.set({ update: { phase: 'updating', status, message: undefined } })
    const fail = (message: string): void => {
      this.set({ update: { phase: 'failed', status, message } })
    }
    // Pre-flight the target before touching the installed version.
    //
    // `inspect` declares two business arguments (spec and options) in its
    // descriptor, and the gateway client rejects a call whose positional
    // arity differs — even though `options` is optional in TypeScript. The
    // inspection result is also a union: a refused target has no `bundle`
    // field at all, so only an explicit `false` or `refused` status may stop
    // the update. Treating "no answer" as "fine" once meant a failed check
    // would proceed to uninstall the running version, which is why a refusal
    // now aborts before anything is removed.
    try {
      const inspected = await manager.inspect(spec, {})
      if (SectionController.field(inspected, 'status') === 'refused') {
        const reason = SectionController.field(inspected, 'reason')
        fail(typeof reason === 'string' && reason.length > 0
          ? `inspect-refused: ${reason}`
          : 'inspect-refused')
        return
      }
      if (SectionController.field(inspected, 'bundle') === false) {
        fail('not-a-bundle')
        return
      }
    } catch (error: unknown) {
      fail(error instanceof Error ? error.message : `could not inspect ${spec}`)
      return
    }
    try {
      const removed = await manager.removeBundle(PACKAGE_NAME)
      if (!removed.ok) throw removed.error
      const stopCode = SectionController.field(removed.value, 'error')
      const code = typeof stopCode === 'object' && stopCode !== null
        ? SectionController.field(stopCode, 'code')
        : undefined
      if (code === 'stop-profile') {
        fail('stop-profile')
        return
      }
    } catch (error: unknown) {
      fail(error instanceof Error ? error.message : `could not remove ${PACKAGE_NAME}`)
      return
    }
    try {
      const installed = await manager.installBundle(spec, { saveExact: true })
      if (!installed.ok) throw installed.error
      const value = (installed.value ?? {}) as PluginManagerChange
      if (value.error?.code === 'incompatible-version') {
        fail('incompatible-version')
        return
      }
      if (value.pendingBuilds !== undefined) {
        fail('pending-builds')
        return
      }
      if (value.application === 'restart-required') {
        this.set({ update: { phase: 'done', status, message: 'restart-required' } })
        return
      }
      this.set({ update: { phase: 'done', status, message: undefined } })
    } catch (error: unknown) {
      fail(error instanceof Error ? error.message : `could not install ${spec}`)
    }
  }

  async saveKey(value: string): Promise<void> {
    const trimmed = value.trim()
    if (trimmed.length === 0) return
    const result = await this.services.remote.credentials.set(API_KEY_REF, trimmed)
    if (!result.ok) {
      this.set({ writeFailure: { kind: 'failed', message: messageOf(result.error) } })
      return
    }
    this.set({ writeFailure: undefined })
    this.set({ saved: true })
    await this.loadKey()
  }

  async clearKey(): Promise<void> {
    const result = await this.services.remote.credentials.unset(API_KEY_REF)
    if (!result.ok) {
      this.set({ writeFailure: { kind: 'failed', message: messageOf(result.error) } })
      return
    }
    this.set({ writeFailure: undefined })
    this.set({ saved: false })
    await this.loadKey()
  }

  /**
   * Flip one model's switch.
   *
   * The switch is published immediately and the write itself is coalesced, so
   * the UI never waits on the Host round trip and a burst of clicks becomes a
   * single write of the final dict.
   */
  setVisibility(id: string, enabled: boolean): void {
    this.mergeVisibility({ [id]: enabled })
  }

  /**
   * Set every configurable model at once (select-all / select-none).
   *
   * Select-all leaves deprecated models alone — they arrive switched off, and
   * a bulk action must not quietly re-enable a discontinued model. Select-none
   * clears everything, deprecated included.
   * @param enabled - the state the affected models should take.
   */
  setAllVisibility(enabled: boolean): void {
    const reading = this.state.reading
    if (reading === undefined) return
    const patch: Record<string, boolean> = {}
    for (const model of reading.models) {
      if (model.configurationMissing !== undefined) continue
      if (enabled && model.deprecated === true) continue
      patch[model.id] = enabled
    }
    this.mergeVisibility(patch)
  }

  /** Publish the merged dict locally, then schedule one coalesced write. */
  private mergeVisibility(patch: Record<string, boolean>): void {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    const modelVisibility = { ...current.modelVisibility, ...patch }
    this.set({ settings: { ...current, modelVisibility }, writeFailure: undefined })
    this.pendingVisibility = modelVisibility
    if (this.visibilityTimer !== undefined) clearTimeout(this.visibilityTimer)
    this.visibilityTimer = setTimeout(() => { void this.flushVisibility(scope) }, VISIBILITY_WRITE_DELAY_MS)
  }

  /**
   * Write the pending dict once.
   *
   * A refusal is usually a revision conflict with another client — the form
   * has already reloaded the namespace by then — so one immediate retry
   * settles a lost race before the page tells a human something went wrong.
   * A persistent refusal, or a thrown call, surfaces as a failure and rolls
   * the optimistic dict back to what the Host reports.
   */
  private async flushVisibility(scope: SettingsScopeLike): Promise<void> {
    if (this.visibilityTimer !== undefined) {
      clearTimeout(this.visibilityTimer)
      this.visibilityTimer = undefined
    }
    const value = this.pendingVisibility
    this.pendingVisibility = undefined
    if (value === undefined) return
    this.set({ saving: true })
    try {
      let result = await scope.set('modelVisibility', value)
      if (result === false) result = await scope.set('modelVisibility', value)
      if (result === false) {
        // The optimistic dict was never saved; fall back to what the Host reports.
        this.set({ writeFailure: { kind: 'rejected' }, settings: settingsOf(scope.getSnapshot().value) })
      }
    } catch (error: unknown) {
      this.set({
        writeFailure: { kind: 'failed', message: error instanceof Error ? error.message : '' },
      })
      // The optimistic dict was never saved; go back to what the Host reports.
      this.set({ settings: settingsOf(scope.getSnapshot().value) })
    } finally {
      this.set({ saving: false })
    }
  }

  /** Narrow or reorder the model list; a view preference, never a write. */
  setFilter(patch: Partial<ModelFilter>): void {
    this.set({ filter: { ...this.state.filter, ...patch } })
  }

  /** Set the catalog cache lifetime, clamped to the schema's own bounds. */
  async setRefreshMinutes(minutes: number): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 7 * 24 * 60) return
    await this.write(
      () => scope.set('refreshMinutes', minutes),
      () => this.set({ settings: { ...current, refreshMinutes: minutes } }),
    )
  }

  /**
   * Set how long an idle gateway connection is kept, clamped to the schema's
   * own bounds.
   *
   * The value is in seconds here and stored in milliseconds, because a
   * person reading a number of seconds can tell whether it is right and a
   * person reading a number of milliseconds cannot.
   */
  async setKeepAliveTimeoutSeconds(seconds: number): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > MAX_KEEP_ALIVE_TIMEOUT_SECONDS) return
    const milliseconds = seconds * 1000
    await this.write(
      () => scope.set('keepAliveTimeoutMs', milliseconds),
      () => this.set({ settings: { ...current, keepAliveTimeoutMs: milliseconds } }),
    )
  }

  /**
   * Set how long one TCP connection attempt may take, clamped to the schema's
   * own bounds. Seconds on screen, milliseconds on the wire, for the same
   * reason as the keep-alive field.
   */
  async setConnectTimeoutSeconds(seconds: number): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > MAX_CONNECT_TIMEOUT_SECONDS) return
    const milliseconds = seconds * 1000
    await this.write(
      () => scope.set('connectTimeoutMs', milliseconds),
      () => this.set({ settings: { ...current, connectTimeoutMs: milliseconds } }),
    )
  }

  /**
   * Flip the request-log master switch. Off (the default) means no record is
   * kept and the request path reads exactly as without the log.
   */
  async setRequestLogEnabled(enabled: boolean): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (typeof enabled !== 'boolean') return
    await this.write(
      () => scope.set('requestLogEnabled', enabled),
      () => this.set({ settings: { ...current, requestLogEnabled: enabled } }),
    )
  }

  /** Change which Go subscription tier drives allowances and default ranking. */
  async setGoPlan(plan: GoPlan): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable || !isGoPlan(plan)) return
    await this.write(
      () => scope.set('goPlan', plan),
      () => this.set({ settings: { ...current, goPlan: plan } }),
    )
  }

  /** Enable or disable gzip for inference requests to official OpenCode hosts. */
  async setRequestGzip(enabled: boolean): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable || typeof enabled !== 'boolean') return
    await this.write(
      () => scope.set('requestGzip', enabled),
      () => this.set({ settings: { ...current, requestGzip: enabled } }),
    )
  }

  /**
   * Flip request-log debug detail. Only recorded while the master switch is
   * on; the page does not enforce the pairing, the recorder does.
   */
  async setRequestLogDebug(debug: boolean): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (typeof debug !== 'boolean') return
    await this.write(
      () => scope.set('requestLogDebug', debug),
      () => this.set({ settings: { ...current, requestLogDebug: debug } }),
    )
  }

  /**
   * Set how many request-log entries the Host keeps, clamped to the schema's
   * own bounds. A lowered bound trims on the next read; raising it backfills
   * nothing.
   */
  async setRequestLogMaxEntries(entries: number): Promise<void> {
    const scope = this.services.scope
    const current = this.state.settings
    if (scope === undefined || current === undefined || !this.state.writable) return
    if (!Number.isSafeInteger(entries) || entries < MIN_REQUEST_LOG_MAX_ENTRIES || entries > MAX_REQUEST_LOG_MAX_ENTRIES) return
    await this.write(
      () => scope.set('requestLogMaxEntries', entries),
      () => this.set({ settings: { ...current, requestLogMaxEntries: entries } }),
    )
  }

  private async write(operation: () => Promise<void | boolean>, onAccepted?: () => void): Promise<void> {
    this.set({ saving: true })
    try {
      const result = await operation()
      // A `false` answer is a rejected write, not a saved one. Settings
      // failures go through writeFailure so the page does not mislabel them
      // as a stale catalog.
      if (result === false) {
        this.set({ writeFailure: { kind: 'rejected' } })
      } else {
        this.set({ writeFailure: undefined })
        onAccepted?.()
      }
    } catch (error: unknown) {
      this.set({ writeFailure: { kind: 'failed', message: messageOf(error) } })
    } finally {
      this.set({ saving: false })
    }
  }
}

/** Everything the slot injects into the page. */
interface SectionInjected {
  readonly controller: SectionController
  readonly t: (key: string) => string
  readonly getLocale?: () => string
  /** Open the request-log page in the main column; absent when there is none. */
  readonly openRequestLog?: () => boolean
}

/** How a protocol decision is labelled for a human. */
function badgeFor(model: CatalogReading['models'][number], t: (key: string) => string): string {
  if (model.configurationMissing !== undefined) return `${t('catalogUnconfigured')}: ${model.configurationMissing}`
  if (model.protocolSource === 'inferred') return t('catalogInferred')
  if (model.assumedLimits === true) return t('catalogAssumed')
  if (model.deprecated === true) return t('catalogDeprecated')
  return ''
}

/** Whether one model is offered right now; one rule, shared with the Host. */
function isOffered(model: CatalogReading['models'][number], visibility: Record<string, boolean>): boolean {
  return isModelEnabled(model, visibility)
}

/** "in 922K · out 128K" — only the halves the sources state. */
function ioLabel(model: CatalogReading['models'][number], t: (key: string) => string): string {
  const parts: string[] = []
  if (model.maxInputTokens !== undefined) parts.push(`${t('iosInput')} ${compactCount(model.maxInputTokens)}`)
  if (model.maxTokens !== undefined) parts.push(`${t('iosOutput')} ${compactCount(model.maxTokens)}`)
  return parts.length === 0 ? '—' : parts.join(' · ')
}

/** "$0.15 / $0.60" per million tokens, when a rate is published. */
function priceLabel(model: CatalogReading['models'][number]): string {
  if (model.cost === undefined) return '—'
  return `$${model.cost.input} / $${model.cost.output}`
}

/** "$60", or "unlimited" for a free model — the selected Go plan's allowance. */
function quotaLabel(model: CatalogReading['models'][number], t: (key: string) => string, plan: GoPlan): string {
  const amount = allowanceForPlan(model.goQuota, plan)
  if (amount === undefined) return '—'
  return amount === 'unlimited' ? t('quotaUnlimited') : `$${amount}`
}

/** One-click update banner; renders nothing while the panel is idle. */
function UpdateBanner({ controller, t, busy, act, update }: {
  controller: SectionController
  t: (key: string) => string
  busy: boolean
  act: (operation: () => Promise<void>) => void
  update: UpdatePanel
}): React.JSX.Element | null {
  if (update.phase === 'idle') return null
  const status = update.status
  // Point at the release itself, not the package page: npm renders the README,
  // which carries no changelog, so the old link could not answer the only
  // question this link exists for — what changed in that version. Fall back to
  // the releases index when the check has not told us a version yet.
  const notes = status?.latest === undefined
    ? `https://github.com/${REPOSITORY}/releases`
    : `https://github.com/${REPOSITORY}/releases/tag/v${status.latest}`
  return <div className={css.block}>
    <div className={css.row}>
      <strong>{t('updateTitle')}</strong>
      {update.phase === 'checking' && <span className={css.hint}>{t('updateChecking')}</span>}
      {update.phase === 'current' && <>
        <span className={css.hint}>{`${t('updateLatest')} ${status?.current ?? ''}`.trim()}</span>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { void act(async () => { await controller.checkUpdate(true) }) }}>
          {t('updateRecheck')}
        </button>
      </>}
      {update.phase === 'ready' && status?.latest !== undefined && <>
        <span className={css.hint}>
          {`${t('updateAvailable')} ${status.latest} (${t('updateCurrent')} ${status.current})`}
        </span>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { controller.armUpdate() }}>
          {t('updateNow')}
        </button>
        <a className={css.hint} href={notes} target="_blank" rel="noreferrer">{t('updateNotes')}</a>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { void act(async () => { await controller.checkUpdate(true) }) }}>
          {t('updateRecheck')}
        </button>
      </>}
      {update.phase === 'confirming' && status?.latest !== undefined && <>
        <span className={css.hint}>{`${t('updateConfirmHint')} ${status.latest}`}</span>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { void act(async () => { await controller.applyUpdate() }) }}>
          {t('updateConfirm')}
        </button>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { controller.disarmUpdate() }}>
          {t('updateCancel')}
        </button>
      </>}
      {update.phase === 'updating' && <span className={css.hint}>{t('updateApplying')}</span>}
      {update.phase === 'done' && <>
        <span className={css.ok}>{`${t('updateDone')} ${status?.latest ?? ''}`.trim()}</span>
        {update.message === 'restart-required' && <span className={css.warn}>{t('updateRestart')}</span>}
      </>}
      {update.phase === 'failed' && <>
        <span className={css.warn}>{t('updateFailed')}</span>
        <span className={css.hint}>{updateFailureText(update.message, t)}</span>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { void act(async () => { await controller.checkUpdate(true) }) }}>
          {t('updateRecheck')}
        </button>
      </>}
    </div>
  </div>
}

/** Translate the controller's sentinel failure notes; raw host detail passes through. */
function updateFailureText(message: string | undefined, t: (key: string) => string): string {
  if (message === undefined || message.length === 0) return ''
  if (message === 'remote-not-mounted') return t('updateRemoteMissing')
  if (message === 'no-plugin-manager') return t('updateNoManager')
  if (message === 'registry-unreachable') return t('updateUnreachable')
  if (message === 'not-a-bundle') return t('updateNotBundle')
  if (message === 'inspect-refused' || message.startsWith('inspect-refused: ')) {
    const detail = message.slice('inspect-refused: '.length)
    return detail.length > 0 && detail !== 'inspect-refused'
      ? `${t('updateInspectRefused')} ${detail}`
      : t('updateInspectRefused')
  }
  if (message === 'stop-profile') return t('updateStopProfile')
  if (message === 'incompatible-version') return t('updateIncompatible')
  if (message === 'pending-builds') return t('updatePendingBuilds')
  return message
}

/** A byte count as one human-readable line: "286 MB", "1.2 GB". */
function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'] as const
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const rounded = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded} ${units[unit] ?? 'B'}`
}

/** An ISO timestamp in the viewer's own zone; unparsable input passes through. */
function formatReleaseDate(value: string): string {
  const at = new Date(value)
  if (Number.isNaN(at.getTime())) return value
  return at.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** Desktop download banner; renders nothing while the panel is idle. */
function DesktopBanner({ controller, t, busy, act, desktop }: {
  controller: SectionController
  t: (key: string) => string
  busy: boolean
  act: (operation: () => Promise<void>) => void
  desktop: DesktopPanel
}): React.JSX.Element | null {
  if (desktop.phase === 'idle') return null
  const release = desktop.reading?.release
  const check = (): void => { void act(async () => { await controller.checkDesktop(true) }) }
  return <div className={css.block}>
    <div className={css.row}>
      <strong>{t('desktopTitle')}</strong>
      {desktop.phase === 'checking' && <span className={css.hint}>{t('desktopChecking')}</span>}
      {desktop.phase === 'ready' && release !== undefined && <>
        <span className={css.hint}>{`${t('desktopVersion')} ${release.version}`}</span>
        {release.releaseDate !== undefined && (
          <span className={css.hint}>{`${t('desktopPublished')} ${formatReleaseDate(release.releaseDate)}`}</span>
        )}
        {release.size !== undefined && (
          <span className={css.hint}>{`${t('desktopSize')} ${formatBytes(release.size)}`}</span>
        )}
        {release.stagingPercentage !== undefined && (
          <span className={css.hint}>{`${t('desktopStaging')} ${release.stagingPercentage}%`}</span>
        )}
        <button type="button" className={css.button} disabled={busy} onClick={check}>
          {t('desktopCheck')}
        </button>
      </>}
      {desktop.phase === 'empty' && <>
        <span className={css.hint}>{t('desktopNoRelease')}</span>
        <button type="button" className={css.button} disabled={busy} onClick={check}>
          {t('desktopCheck')}
        </button>
      </>}
      {desktop.phase === 'failed' && <>
        <span className={css.warn}>{t('desktopFailed')}</span>
        <span className={css.hint}>{desktopFailureText(desktop.message, t)}</span>
        <button type="button" className={css.button} disabled={busy} onClick={check}>
          {t('desktopCheck')}
        </button>
      </>}
    </div>
    <p className={css.hint}>{t('desktopHint')}</p>
    {desktop.reading?.feedUrl !== undefined && (
      <p className={css.hint}>
        {`${t('desktopFeed')} ${desktop.reading.feedUrl}`}
        {desktop.reading.feedOrigin === undefined
          ? ''
          : ` · ${desktop.reading.feedOrigin === 'app-update.yml' ? t('desktopFeedInstalled') : t('desktopFeedFallback')}`}
        {` · ${desktop.reading.channel} · ${desktop.reading.platform}`}
      </p>
    )}
    {desktop.phase === 'ready' && release !== undefined && <>
      <div className={css.row}>
        <span className={css.mono}>{release.url}</span>
        <button type="button" className={css.button} disabled={busy}
          onClick={() => { void act(async () => { await controller.copyDesktopAddress() }) }}>
          {desktop.copied ? t('desktopCopied') : t('desktopCopy')}
        </button>
        <a className={css.button} href={release.url} target="_blank" rel="noreferrer">{t('desktopOpen')}</a>
      </div>
      {desktop.message === 'copy-failed' && <p className={css.warn}>{t('desktopCopyFailed')}</p>}
      {release.sha512 !== undefined && <p className={css.hint}>{`SHA-512 ${release.sha512}`}</p>}
    </>}
  </div>
}

/** Translate the desktop panel's sentinel failure notes; raw host detail passes through. */
function desktopFailureText(message: string | undefined, t: (key: string) => string): string {
  if (message === undefined || message.length === 0) return ''
  if (message === 'remote-not-mounted') return t('desktopRemoteMissing')
  if (message === 'feed-unreachable') return t('desktopUnavailable')
  return message
}

/** The settings page. */
export function Section({ controller, t, getLocale, openRequestLog }: SectionInjected): React.JSX.Element {
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot, controller.snapshot)
  const [keyDraft, setKeyDraft] = useState('')
  const [pinDraft, setPinDraft] = useState('')
  const [busy, setBusy] = useState(false)
  // Whether the last attempt to open the request-log page failed. A button
  // that silently does nothing is worse than one that says it could not.
  const [logOpenFailed, setLogOpenFailed] = useState(false)
  const [actionError, setActionError] = useState<string | undefined>(undefined)

  const act = useCallback(async (operation: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setActionError(undefined)
    try {
      await operation()
    } catch (error: unknown) {
      // Never let a button's rejection become an unhandled promise; say why.
      setActionError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => { setKeyDraft('') }, [state.saved])
  // The field follows the Host: a pin that was written, removed, or found to
  // be gone is shown as the Host reports it, not as the page last typed.
  useEffect(() => { setPinDraft(state.network?.address ?? '') }, [state.network?.address])

  const reading = state.reading
  const network = state.network
  const visibility = state.settings?.modelVisibility ?? {}
  const goPlan = state.settings?.goPlan ?? 'go'
  const editable = state.writable && state.settings !== undefined
  const locale = getLocale?.()
  const rows = useMemo(
    () => reading === undefined ? [] : visibleModels(reading.models, state.filter, visibility, locale, goPlan),
    [reading, state.filter, visibility, locale, goPlan],
  )
  const hidden = reading === undefined ? 0 : reading.models.length - rows.length
  return <section className={css.root}>
    <h2 className={css.title}>{t('nav')}</h2>
    <p className={css.hint}>{t('intro')}</p>
    <UpdateBanner controller={controller} t={t} busy={busy} act={act} update={state.update} />
    <DesktopBanner controller={controller} t={t} busy={busy} act={act} desktop={state.desktop} />
    {actionError !== undefined && <p className={css.warn}>{t('writeFailed')}: {actionError}</p>}

    <div className={css.block}>
      <div className={css.row}>
        <strong>{t('keyTitle')}</strong>
        <span className={state.keyConfigured === true ? css.ok : state.keyConfigured === false ? css.warn : css.hint}>
          {state.keyConfigured === true ? t('keyConfigured') : state.keyConfigured === false ? t('keyMissing') : '—'}
        </span>
      </div>
      <p className={css.hint}>{t('keyHint')}</p>
      <div className={css.row}>
        <input
          className={css.input}
          type="password"
          aria-label={t('keyTitle')}
          placeholder={t('keyPlaceholder')}
          value={keyDraft}
          onChange={event => { setKeyDraft(event.target.value) }}
        />
        <button type="button" className={css.button} disabled={busy || keyDraft.trim().length === 0}
          onClick={() => { void act(async () => { await controller.saveKey(keyDraft) }) }}>
          {state.saved === true ? t('keySaved') : t('keySave')}
        </button>
        <button type="button" className={css.button} disabled={busy || state.keyConfigured !== true}
          onClick={() => { void act(async () => { await controller.clearKey() }) }}>
          {t('keyClear')}
        </button>
      </div>
    </div>

    <div className={css.block}>
      <div className={css.row}>
        <strong>{t('pinTitle')}</strong>
        <span className={css.mono}>{network?.host ?? '—'}</span>
        <span className={network?.failed === true ? css.warn : css.hint}>
          {network === undefined
            ? '—'
            : network.failed === true
              ? t('pinFailed')
              : network.address === undefined ? t('pinNone') : network.address}
        </span>
      </div>
      <p className={css.hint}>{t('pinHint')}</p>
      {state.networkFailure !== undefined && (
        <p className={css.warn}>{`${t('pinUnavailable')}: ${state.networkFailure}`}</p>
      )}
      <div className={css.row}>
        <input
          className={css.input}
          type="text"
          aria-label={t('pinTitle')}
          placeholder={t('pinPlaceholder')}
          value={pinDraft}
          onChange={event => { setPinDraft(event.target.value) }}
        />
        <button type="button" className={css.button}
          disabled={!editable || busy || pinDraft.trim().length === 0}
          onClick={() => { void act(async () => { await controller.savePin(pinDraft) }) }}>
          {t('pinSave')}
        </button>
        <button type="button" className={css.button}
          disabled={!editable || busy || network?.address === undefined}
          onClick={() => { void act(async () => { await controller.clearPin() }) }}>
          {t('pinClear')}
        </button>
      </div>
      {state.pinInvalid && <p className={css.warn}>{t('pinInvalid')}</p>}
    </div>

    <div className={css.block}>
      <div className={css.row}>
        <strong>{t('catalogTitle')}</strong>
        <span className={css.hint}>
          {reading === undefined ? '—' : `${reading.counts.total} ${t('catalogCountUnit')} · ${reading.counts.enabled} ✓`
            + (reading.counts.inferred === 0 ? '' : ` · ${reading.counts.inferred} ${t('catalogInferred')}`)
            + (reading.counts.unconfigured === 0 ? '' : ` · ${reading.counts.unconfigured} ${t('catalogUnconfigured')}`)}
        </span>
        <button type="button" className={css.button} disabled={!editable || reading === undefined}
          onClick={() => { controller.setAllVisibility(true) }}>
          {t('catalogSelectAll')}
        </button>
        <button type="button" className={css.button} disabled={!editable || reading === undefined}
          onClick={() => { controller.setAllVisibility(false) }}>
          {t('catalogSelectNone')}
        </button>
        <button type="button" className={css.button} disabled={busy || state.loading}
          onClick={() => { void act(async () => { await controller.load(true) }) }}>
          {state.loading ? t('usageRefreshing') : t('catalogRefresh')}
        </button>
      </div>
      {state.failure !== undefined && <p className={css.warn}>{t('catalogStale')}: {state.failure}</p>}
      {reading !== undefined && reading.stale && state.failure === undefined && <p className={css.warn}>{t('catalogStale')}</p>}
      {reading !== undefined && reading.degradations.length > 0 && (
        <p className={css.warn}>
          {t('catalogDegraded')}: {reading.degradations.map(degradation => `${t(degradation.source === 'metadata' ? 'catalogDegradedMetadata' : 'catalogDegradedDocument')} — ${degradation.reason}`).join('; ')}
        </p>
      )}
      {reading !== undefined && reading.quotaSource === 'seed' && (
        <p className={css.hint}>{t('quotaSeed')} {SEED_TRANSCRIBED}</p>
      )}
      {reading !== undefined && reading.factsCachedAt !== undefined && (
        <p className={css.hint}>
          {t('factsCached')} {new Date(reading.factsCachedAt).toISOString().slice(0, 10)}
        </p>
      )}
      {reading !== undefined && reading.cached === true && (
        <p className={css.hint}>{t('catalogRefreshing')}</p>
      )}
      <NumberSettingRow
        id="dshopencodego-refresh"
        label={t('refreshLabel')}
        hint={t('refreshHint')}
        value={state.settings?.refreshMinutes ?? ''}
        min={1}
        max={7 * 24 * 60}
        disabled={!editable || state.saving}
        onCommit={value => { void controller.setRefreshMinutes(value) }}
      />
      <NumberSettingRow
        id="dshopencodego-keepalive"
        label={t('keepAliveLabel')}
        hint={t('keepAliveHint')}
        value={state.settings === undefined ? '' : Math.round(state.settings.keepAliveTimeoutMs / 1000)}
        min={1}
        max={MAX_KEEP_ALIVE_TIMEOUT_SECONDS}
        disabled={!editable || state.saving}
        onCommit={value => { void controller.setKeepAliveTimeoutSeconds(value) }}
      />
      <NumberSettingRow
        id="dshopencodego-connect"
        label={t('connectTimeoutLabel')}
        hint={t('connectTimeoutHint')}
        value={state.settings === undefined ? '' : Math.round(state.settings.connectTimeoutMs / 1000)}
        min={1}
        max={MAX_CONNECT_TIMEOUT_SECONDS}
        disabled={!editable || state.saving}
        onCommit={value => { void controller.setConnectTimeoutSeconds(value) }}
      />
      <div className={css.row}>
        <label className={css.hint} htmlFor="dshopencodego-plan">{t('goPlanLabel')}</label>
        <select
          id="dshopencodego-plan"
          className={css.number}
          disabled={!editable || state.saving}
          value={goPlan}
          onChange={event => { void controller.setGoPlan(event.target.value as GoPlan) }}
        >
          <option value="go">{t('goPlanGo')}</option>
          <option value="go-plus">{t('goPlanPlus')}</option>
          <option value="go-teams">{t('goPlanTeams')}</option>
        </select>
        <span className={css.hint}>{t('goPlanHint')}</span>
      </div>
      <div className={css.row}>
        <label className={css.hint}>
          <input
            type="checkbox"
            checked={state.settings?.requestGzip ?? true}
            disabled={!editable || state.saving}
            onChange={event => { void act(async () => { await controller.setRequestGzip(event.target.checked) }) }}
          />
          {` ${t('requestGzipLabel')}`}
        </label>
        <span className={css.hint}>{t('requestGzipHint')}</span>
      </div>
      <div className={css.row}>
        <strong>{t('requestLogTitle')}</strong>
      </div>
      <p className={css.hint}>{t('requestLogHint')}</p>
      <div className={css.row}>
        <label className={css.hint}>
          <input
            type="checkbox"
            checked={state.settings?.requestLogEnabled ?? false}
            disabled={!editable || state.saving}
            onChange={event => { void act(async () => { await controller.setRequestLogEnabled(event.target.checked) }) }}
          />
          {` ${t('requestLogEnabled')}`}
        </label>
      </div>
      <div className={css.row}>
        <label className={css.hint}>
          <input
            type="checkbox"
            checked={state.settings?.requestLogDebug ?? false}
            disabled={!editable || state.saving}
            onChange={event => { void act(async () => { await controller.setRequestLogDebug(event.target.checked) }) }}
          />
          {` ${t('requestLogDebug')}`}
        </label>
        <span className={css.hint}>{t('requestLogDebugHint')}</span>
      </div>
      <NumberSettingRow
        id="dshopencodego-requestlog-max"
        label={t('requestLogMaxEntries')}
        hint={t('requestLogMaxEntriesHint')}
        value={state.settings?.requestLogMaxEntries ?? ''}
        min={MIN_REQUEST_LOG_MAX_ENTRIES}
        max={MAX_REQUEST_LOG_MAX_ENTRIES}
        disabled={!editable || state.saving}
        onCommit={value => { void act(async () => { await controller.setRequestLogMaxEntries(value) }) }}
      />
      {/* The opener lives next to the switch that owns it: with the log
          off the sidebar entry and the conversation tab are unregistered,
          so a button that leads nowhere would be worse than none. */}
      {state.settings?.requestLogEnabled === true && (
        <div className={css.row}>
          <button type="button" className={css.button} onClick={() => { setLogOpenFailed(!(openRequestLog?.() ?? false)) }}>
            {t('requestLogOpen')}
          </button>
          {logOpenFailed && <span className={css.warn}>{t('requestLogOpenFailed')}</span>}
        </div>
      )}
      {state.writeFailure !== undefined && <p className={css.warn}>
        {state.writeFailure.kind === 'rejected'
          ? t('writeRejected')
          : state.writeFailure.message.length === 0
            ? t('writeFailed')
            : `${t('writeFailed')}: ${state.writeFailure.message}`}
      </p>}
      {reading !== undefined && <div className={css.row}>
        <input
          className={css.input}
          type="search"
          aria-label={t('filterPlaceholder')}
          placeholder={t('filterPlaceholder')}
          value={state.filter.query}
          onChange={event => { controller.setFilter({ query: event.target.value }) }}
        />
        <label className={css.hint}>
          <input
            type="checkbox"
            checked={state.filter.onlyEnabled}
            onChange={event => { controller.setFilter({ onlyEnabled: event.target.checked }) }}
          />
          {` ${t('filterOnlyEnabled')}`}
        </label>
        <label className={css.hint}>
          <input
            type="checkbox"
            checked={state.filter.showDeprecated}
            onChange={event => { controller.setFilter({ showDeprecated: event.target.checked }) }}
          />
          {` ${t('filterShowDeprecated')}`}
        </label>
        <label className={css.hint}>
          {`${t('sortLabel')} `}
          <select
            className={css.select}
            aria-label={t('sortLabel')}
            value={state.filter.sort}
            onChange={event => { controller.setFilter({ sort: event.target.value as ModelSort }) }}
          >
            <option value="default">{t('sortDefault')}</option>
            <option value="released">{t('sortReleased')}</option>
            <option value="name">{t('sortName')}</option>
            <option value="context">{t('sortContext')}</option>
            <option value="quota">{t('sortQuota')}</option>
            <option value="price">{t('sortPrice')}</option>
            <option value="enabled">{t('sortEnabled')}</option>
          </select>
        </label>
        {hidden > 0 && <span className={css.hint}>{hidden} {t('filterHidden')}</span>}
      </div>}
      {reading !== undefined && <div className={css.list}>
        {rows.map(model => {
          const badge = badgeFor(model, t)
          const modalities = inputModalityLabels(model, t).join(' · ')
          const offered = isOffered(model, visibility)
          return <div className={css.item} key={model.id}>
            <input
              type="checkbox"
              aria-label={`${t('catalogTitle')}: ${model.name}`}
              checked={offered}
              disabled={!editable || model.configurationMissing !== undefined}
              onChange={event => { controller.setVisibility(model.id, event.target.checked) }}
            />
            <div className={css.itemBody}>
              <div className={css.itemMain}>
                <span className={css.name}>{model.name}</span>
                <span className={css.mono}>{model.id}</span>
                {model.releaseDate !== undefined && <span className={css.hint}>{model.releaseDate}</span>}
                {badge.length > 0 && <span className={css.badge}>{badge}</span>}
              </div>
              <div className={css.itemMeta}>
                {model.contextWindow !== undefined
                  && <span>{`${t('iosContext')} ${model.contextWindow.toLocaleString(getLocale?.())}`}</span>}
                <span>{ioLabel(model, t)}</span>
                <span>{priceLabel(model)}</span>
                <span>{quotaLabel(model, t, goPlan)}</span>
              </div>
              {modalities.length > 0 && <div className={css.itemModalities}>
                {`${t('inputLabel')} ${modalities}`}
              </div>}
            </div>
          </div>
        })}
      </div>}
    </div>
  </section>
}
