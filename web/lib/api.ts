import type {
  Ack,
  AuthMe,
  AuthSessionRow,
  BrowserSessionRow,
  BulkItem,
  BulkStageOut,
  CapabilityName,
  Competitor,
  ConnectRevoke,
  ConnectStart,
  ConnectState,
  CredentialKind,
  CredentialMeta,
  CrmChange,
  CrmChanges,
  CrmStatus,
  EnrichStageName,
  FieldDef,
  FieldDefPost,
  Footprint,
  FootprintMetrics,
  FootprintPatch,
  FootprintPost,
  ImpersonateOut,
  InviteRow,
  JobAccepted,
  JobRow,
  KalkiErrorBody,
  Lead,
  LeadPatch,
  LeadSearchOut,
  LeadSearchQuery,
  ListRow,
  LoginOut,
  MapPayload,
  MapSignalsPayload,
  MemberRow,
  OpsHealth,
  Org,
  OrgBrand,
  OrgBrandPut,
  OrgRequestResult,
  OrgRequestRow,
  OrgSettings,
  OrgSettingsPut,
  Pack,
  PackCreate,
  PackPatch,
  Playbook,
  PlaybookCreate,
  PlaybookPatch,
  ReconcileOut,
  RefreshOut,
  Role,
  SignalCreate,
  SignalRow,
  TapRow,
  TapStageRequest,
  TapStatus,
  TotpEnrollment,
  VerifyOut,
  ViewRow,
} from '../types/api';

/**
 * Always same-origin. The gateway's session cookies are `__Host-` prefixed and `SameSite=Strict`,
 * so a cross-site base URL would authenticate the login response and then drop the cookie on
 * every following request — the failure reads as "it logs me in and then nothing works".
 * `app/api/v1/[[...path]]/route.ts` proxies to the gateway, so the browser never leaves this host.
 */
export const API_BASE = '/api/v1';

/** Paths that must never trigger the refresh-and-retry loop. */
const AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/refresh',
  '/auth/totp/enroll',
  '/auth/totp/verify',
  '/auth/password',
  '/auth/password-reset',
  '/auth/verify-email',
  '/auth/request-access',
]);

/** Every value is stringified into the query, so a shaped interface is as valid as a record. */
type Query = object;

// ---------------------------------------------------------------- error taxonomy

export type ErrorKind =
  | 'auth'
  | 'mfa'
  | 'permission'
  | 'not_found'
  | 'conflict'
  | 'rate_limit'
  | 'validation'
  | 'tap'
  | 'readiness'
  | 'upstream'
  | 'transient'
  | 'unknown';

interface TaxonomyEntry {
  kind: ErrorKind;
  plain: string;
  retryable: boolean;
}

/** One sentence per `app.core.errors.ErrorCode`. Anything unmapped degrades to the HTTP status. */
const TAXONOMY: Record<string, TaxonomyEntry> = {
  invalid_body: { kind: 'validation', plain: 'Some fields need attention.', retryable: false },
  unauthenticated: { kind: 'auth', plain: 'Your session ended. Sign in again.', retryable: false },
  session_expired: { kind: 'auth', plain: 'Your session expired. Sign in again.', retryable: false },
  forbidden: { kind: 'permission', plain: 'Your role does not allow this.', retryable: false },
  origin_not_allowed: { kind: 'permission', plain: 'This request came from an address the console does not trust.', retryable: false },
  csrf_failed: { kind: 'auth', plain: 'The security token on this page is stale. Reload and try again.', retryable: true },
  mfa_required: { kind: 'mfa', plain: 'Enter your six-digit code to continue.', retryable: false },
  mfa_invalid: { kind: 'mfa', plain: 'That code was not accepted.', retryable: true },
  password_weak: { kind: 'validation', plain: 'That password is not strong enough for this console.', retryable: false },
  no_active_org: { kind: 'readiness', plain: 'This session is not attached to an organisation yet.', retryable: false },
  org_pending: { kind: 'readiness', plain: 'This organisation is still waiting for approval.', retryable: false },
  org_suspended: { kind: 'readiness', plain: 'This organisation is suspended.', retryable: false },
  account_locked: { kind: 'rate_limit', plain: 'Too many attempts on this account.', retryable: true },
  rate_limited: { kind: 'rate_limit', plain: 'Too many requests from this device.', retryable: true },
  not_found: { kind: 'not_found', plain: 'That record is not in your organisation.', retryable: false },
  conflict: { kind: 'conflict', plain: 'This changed while you were editing.', retryable: true },
  idempotency_conflict: { kind: 'conflict', plain: 'That change was already applied.', retryable: false },
  tap_required: { kind: 'tap', plain: 'This action needs an approval before it runs.', retryable: false },
  capability_invalid: { kind: 'tap', plain: 'That approval is not valid.', retryable: false },
  capability_expired: { kind: 'tap', plain: 'That approval window closed. Stage it again.', retryable: false },
  capability_used: { kind: 'tap', plain: 'That approval was already used.', retryable: false },
  payload_too_large: { kind: 'validation', plain: 'That payload is larger than this console accepts.', retryable: false },
  unsupported_media_type: { kind: 'validation', plain: 'That file type is not accepted here.', retryable: false },
  method_not_allowed: { kind: 'validation', plain: 'That action is not available on this route.', retryable: false },
  service_unavailable: { kind: 'upstream', plain: 'The gateway is not ready yet.', retryable: true },
  webhook_signature_invalid: { kind: 'permission', plain: 'The webhook signature did not verify.', retryable: false },
  webhook_replay: { kind: 'conflict', plain: 'That webhook delivery was already applied.', retryable: false },
};

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId: string;
  readonly kind: ErrorKind;
  readonly retryable: boolean;
  readonly retryAfterSeconds: number | null;
  readonly method: string;
  readonly path: string;
  readonly details: Record<string, unknown> | null;

  constructor(args: {
    code: string;
    message: string;
    status: number;
    requestId: string;
    method: string;
    path: string;
    retryAfterSeconds?: number | null;
    details?: Record<string, unknown> | null;
  }) {
    super(args.message);
    this.name = 'ApiError';
    this.code = args.code;
    this.status = args.status;
    this.requestId = args.requestId;
    this.method = args.method;
    this.path = args.path;
    this.retryAfterSeconds = args.retryAfterSeconds ?? null;
    this.details = args.details ?? null;
    const entry = TAXONOMY[args.code] ?? fallbackEntry(args.status);
    this.kind = entry.kind;
    this.retryable = entry.retryable;
  }

  /** The sentence a client sees. The request id is the join key into audit_log. */
  get plain(): string {
    const base = TAXONOMY[this.code]?.plain ?? this.message;
    if (this.kind === 'rate_limit' && this.retryAfterSeconds) return `${base} Try again in ${this.retryAfterSeconds} s.`;
    return this.requestId ? `${base} (request ${this.requestId})` : base;
  }
}

function fallbackEntry(status: number): TaxonomyEntry {
  if (status === 0) return { kind: 'transient', plain: 'The gateway is not reachable from this device.', retryable: true };
  if (status === 401) return { kind: 'auth', plain: 'Your session ended. Sign in again.', retryable: false };
  if (status === 403) return { kind: 'permission', plain: 'Your role does not allow this.', retryable: false };
  if (status === 404) return { kind: 'not_found', plain: 'That record is not here.', retryable: false };
  if (status === 409) return { kind: 'conflict', plain: 'That change conflicts with the current state.', retryable: false };
  if (status === 422) return { kind: 'validation', plain: 'Some fields need attention.', retryable: false };
  if (status === 429) return { kind: 'rate_limit', plain: 'Too many requests.', retryable: true };
  if (status >= 500) return { kind: 'transient', plain: 'The platform had a problem with that.', retryable: true };
  return { kind: 'unknown', plain: 'The request could not be completed.', retryable: false };
}

// ---------------------------------------------------------------- session plumbing

/**
 * Double-submit value for X-Kalki-CSRF. Every cookie this gateway sets is HttpOnly, so the
 * browser cannot read it back — the value only ever arrives in a response body (`csrf` on
 * /auth/login, /auth/me and /auth/refresh). It is held here and re-sent on every mutation.
 */
let csrfSeed: string | null = null;

export function csrfToken(): string | null {
  return csrfSeed;
}

export function seedCsrfToken(token: string | null | undefined): void {
  csrfSeed = token ? token : null;
}

type LostListener = (reason: 'expired' | 'revoked') => void;
const lostListeners = new Set<LostListener>();

export function onSessionLost(fn: LostListener): () => void {
  lostListeners.add(fn);
  return () => lostListeners.delete(fn);
}

function announceLost(reason: 'expired' | 'revoked'): void {
  for (const fn of lostListeners) fn(reason);
}

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface RequestOptions {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Passed in by optimistic callers so a retry cannot double-apply. */
  idempotencyKey?: string;
  accept?: string;
}

function buildUrl(path: string, query?: Query): string {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

let refreshInFlight: Promise<boolean> | null = null;

function refreshOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const csrf = csrfToken();
        const res = await fetch(buildUrl('/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-Kalki-CSRF': csrf } : {}),
            'Idempotency-Key': newIdempotencyKey(),
          },
          body: '{}',
        });
        if (!res.ok) return false;
        // A rotation re-derives the CSRF value from the new access token; without this the
        // replayed request below would be refused as a cross-origin submission.
        const rotated = (await res.json()) as RefreshOut;
        seedCsrfToken(rotated.csrf);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      // Deferred clear so a burst of 401s all joins the same refresh.
      setTimeout(() => {
        refreshInFlight = null;
      }, 0);
    });
  }
  return refreshInFlight;
}

async function send(method: string, path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: opts.accept ?? 'application/json' };
  const csrf = csrfToken();
  if (method !== 'GET' && method !== 'HEAD') {
    if (csrf) headers['X-Kalki-CSRF'] = csrf;
    headers['Idempotency-Key'] = opts.idempotencyKey ?? newIdempotencyKey();
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  }

  return fetch(buildUrl(path, opts.query), {
    method,
    headers,
    credentials: 'include',
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  });
}

async function toApiError(res: Response, method: string, path: string): Promise<ApiError> {
  let code = `http_${res.status}`;
  let message = res.statusText || 'The gateway rejected this request.';
  let details: Record<string, unknown> | null = null;
  try {
    const parsed = (await res.json()) as KalkiErrorBody;
    if (parsed?.error?.code) {
      code = parsed.error.code;
      message = parsed.error.message || message;
      details = parsed.error.details ?? null;
    }
  } catch {
    // A non-JSON body comes from a proxy timeout, not from the gateway.
  }
  const retryHeader = Number.parseInt(res.headers.get('Retry-After') ?? '', 10);
  return new ApiError({
    code,
    message,
    status: res.status,
    requestId: res.headers.get('X-Request-Id') ?? '',
    method,
    path,
    retryAfterSeconds: Number.isFinite(retryHeader) ? retryHeader : null,
    details,
  });
}

/** A 401 refreshes once and replays once; a second 401 ends the session. */
export async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await send(method, path, opts);
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new ApiError({
      code: 'network_unreachable',
      message: 'The gateway is not reachable from this device.',
      status: 0,
      requestId: '',
      method,
      path,
    });
  }

  if (res.status === 401 && !AUTH_PATHS.has(path) && !opts.signal?.aborted) {
    const refreshed = await refreshOnce();
    if (refreshed) res = await send(method, path, opts);
    if (res.status === 401) announceLost(refreshed ? 'revoked' : 'expired');
  }

  if (res.status === 204) return null as T;
  if (!res.ok) throw await toApiError(res, method, path);
  if (opts.accept === 'text/csv') return (await res.text()) as unknown as T;

  const text = await res.text();
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError({
      code: 'bad_response',
      message: 'The gateway returned something unreadable.',
      status: res.status,
      requestId: res.headers.get('X-Request-Id') ?? '',
      method,
      path,
    });
  }
}

// ---------------------------------------------------------------- endpoint map

export const api = {
  auth: {
    login: (body: { identifier: string; password: string; totp?: string; recovery?: string; org?: string }) =>
      request<LoginOut>('POST', '/auth/login', { body }),
    /** Rotates the session; `org` re-binds it to another membership, which is the only org switch. */
    refresh: (body: { org?: string } = {}) => request<RefreshOut>('POST', '/auth/refresh', { body }),
    me: () => request<AuthMe>('GET', '/auth/me'),
    logout: () => request<Ack>('POST', '/auth/logout', { body: {} }),
    totpEnroll: (body: { password: string }) => request<TotpEnrollment>('POST', '/auth/totp/enroll', { body }),
    totpVerify: (body: { code: string; recovery?: string }) =>
      request<Ack>('POST', '/auth/totp/verify', { body }),
    changePassword: (body: { current: string; new: string }) => request<Ack>('POST', '/auth/password', { body }),
    sessions: () => request<AuthSessionRow[]>('GET', '/auth/sessions'),
    revokeSession: (jti: string) => request<Ack>('DELETE', `/auth/sessions/${encodeURIComponent(jti)}`),
    requestAccess: (body: {
      email: string;
      org_name: string;
      display_name: string;
      password: string;
      note: string;
    }) => request<OrgRequestResult>('POST', '/auth/request-access', { body }),
    verifyEmail: (body: { token: string }) => request<Ack>('POST', '/auth/verify-email', { body }),
    passwordReset: (body: { email?: string; token?: string; new_password?: string }) =>
      request<Ack>('POST', '/auth/password-reset', { body }),
  },

  leads: {
    search: (query: LeadSearchQuery, signal?: AbortSignal) =>
      request<LeadSearchOut>('GET', '/leads/search', { query, signal }),
    get: (id: string) => request<Lead>('GET', `/leads/${encodeURIComponent(id)}`),
    patch: (id: string, body: LeadPatch) => request<Lead>('PATCH', `/leads/${encodeURIComponent(id)}`, { body }),
    bulkStage: (body: { items: BulkItem[]; list_id?: string }) =>
      request<BulkStageOut>('POST', '/leads/bulk-stage', { body }),
    suppress: (id: string, body: { reason: string; undo?: boolean; restore_role?: string }) =>
      request<Lead>('POST', `/leads/${encodeURIComponent(id)}/suppress`, { body }),
    markCompetitor: (id: string, body: { reason?: string; watch?: boolean }) =>
      request<Lead>('POST', `/leads/${encodeURIComponent(id)}/mark-competitor`, { body }),
    verify: (body: { ids: string[]; channels?: ('phone' | 'email')[] }) =>
      request<VerifyOut>('POST', '/leads/verify', { body }),
    exportCsv: (query: { fmt?: 'csv' | 'jsonl'; limit?: number; entity_role?: string }) =>
      request<string>('GET', '/leads/export', { query, accept: 'text/csv' }),
  },

  enrich: {
    one: (id: string, body: { stages?: EnrichStageName[] } = {}) =>
      request<JobAccepted>('POST', `/enrich/${encodeURIComponent(id)}`, { body }),
    bulk: (body: { ids: string[]; stages?: EnrichStageName[]; require_tap?: boolean }) =>
      request<JobAccepted>('POST', '/enrich/bulk', { body }),
  },

  signals: {
    list: (query?: { platform?: string; entity_id?: string; limit?: number; offset?: number }) =>
      request<SignalRow[]>('GET', '/signals', { query }),
    create: (body: SignalCreate) => request<SignalRow>('POST', '/signals', { body }),
    remove: (id: string) => request<{ ok: boolean }>('DELETE', `/signals/${encodeURIComponent(id)}`),
    pollNow: (body: { rule_id?: string; platform?: string; limit?: number } = {}) =>
      request<JobAccepted>('POST', '/signals/poll-now', { body }),
  },

  competitors: {
    list: () => request<Competitor[]>('GET', '/competitors'),
    add: (body: { name: string; domain?: string; handle?: string; watch_reason?: string }) =>
      request<Competitor>('POST', '/competitors', { body }),
    remove: (id: string) => request<{ ok: boolean }>('DELETE', `/competitors/${encodeURIComponent(id)}`),
  },

  lists: {
    list: () => request<ListRow[]>('GET', '/lists'),
    create: (body: { name: string; kind?: 'segment' | 'suppression' | 'campaign' }) =>
      request<ListRow>('POST', '/lists', { body }),
  },

  views: {
    list: (kind?: 'table' | 'map' | 'board') => request<ViewRow[]>('GET', '/views', { query: { kind } }),
    create: (body: {
      name: string;
      columns: string[];
      filters?: Record<string, string>;
      kind?: 'table' | 'map' | 'board';
    }) => request<ViewRow>('POST', '/views', { body }),
  },

  sessions: {
    list: () => request<BrowserSessionRow[]>('GET', '/sessions/browser'),
    verify: (body: { session_id: string; challenge: string }) =>
      request<JobAccepted>('POST', '/sessions/verify', { body }),
    novncStart: (body: { session_id: string; reason: string; minutes?: number }) =>
      request<JobAccepted>('POST', '/sessions/novnc-start', { body }),
    pause: (id: string) => request<JobAccepted>('POST', `/sessions/${encodeURIComponent(id)}/pause`, { body: {} }),
  },

  crm: {
    status: () => request<CrmStatus>('GET', '/crm/status'),
    changes: (query: { since: number; limit?: number }) => request<CrmChanges>('GET', '/crm/changes', { query }),
    sync: (body: { since?: number; limit?: number } = {}) => request<JobAccepted>('POST', '/crm/sync', { body }),
    reconcile: (body: { scope?: 'all' | 'leads' | 'mirror'; dry_run?: boolean } = {}) =>
      request<JobAccepted>('POST', '/crm/reconcile', { body }),
  },

  taps: {
    list: (limit = 50, status?: TapStatus) => request<TapRow[]>('GET', '/taps', { query: { limit, status } }),
    stage: (body: TapStageRequest) => request<TapRow>('POST', '/taps', { body }),
    approve: (id: string, body: { reason?: string } = {}) =>
      request<TapRow>('POST', `/taps/${encodeURIComponent(id)}/approve`, { body }),
    reject: (id: string, body: { reason?: string } = {}) =>
      request<TapRow>('POST', `/taps/${encodeURIComponent(id)}/reject`, { body }),
  },

  org: {
    settings: () => request<OrgSettings>('GET', '/org/settings'),
    saveSettings: (body: OrgSettingsPut) => request<OrgSettings>('PUT', '/org/settings', { body }),
    brand: () => request<OrgBrand>('GET', '/org/brand'),
    saveBrand: (body: OrgBrandPut) => request<OrgBrand>('PUT', '/org/brand', { body }),
    credentials: () => request<CredentialMeta[]>('GET', '/org/credentials'),
    saveCredential: (body: { label: string; kind: CredentialKind; secret: string }) =>
      request<CredentialMeta>('POST', '/org/credentials', { body }),
    deleteCredential: (id: string) =>
      request<{ ok: boolean }>('DELETE', `/org/credentials/${encodeURIComponent(id)}`),
    members: () => request<MemberRow[]>('GET', '/org/members'),
    invite: (body: { email: string; role: Exclude<Role, 'platform_admin'>; days?: number }) =>
      request<InviteRow>('POST', '/org/invites', { body }),
  },

  platform: {
    orgs: () => request<Org[]>('GET', '/orgs'),
    requests: (status = 'pending') => request<OrgRequestRow[]>('GET', '/orgs/requests', { query: { status } }),
    approveOrg: (id: string, body: { plan_id?: string } = {}) =>
      request<Org>('POST', `/orgs/${encodeURIComponent(id)}/approve`, { body }),
    suspendOrg: (id: string, body: { reason?: string } = {}) =>
      request<Org>('POST', `/orgs/${encodeURIComponent(id)}/suspend`, { body }),
    impersonate: (id: string, body: { role?: 'founder' | 'operator' | 'viewer'; reason: string }) =>
      request<ImpersonateOut>('POST', `/orgs/${encodeURIComponent(id)}/impersonate`, { body }),
    abandonImpersonation: (id: string) =>
      request<{ ok: boolean }>('POST', `/orgs/${encodeURIComponent(id)}/abandon-impersonation`, { body: {} }),
  },

  map: {
    india: (query?: { pin?: string; q?: string; limit?: number }) => request<MapPayload>('GET', '/map/india', { query }),
    signals: (query?: {
      platform?: string;
      signal_type?: 'comment' | 'review' | 'hiring';
      hours?: number;
      min_score?: number;
      pin_code?: string;
      limit?: number;
    }) => request<MapSignalsPayload>('GET', '/map/signals', { query }),
  },

  ops: {
    health: () => request<OpsHealth>('GET', '/ops/health'),
  },

  jobs: {
    get: (jobId: string) => request<JobRow>('GET', `/jobs/${encodeURIComponent(jobId)}`),
  },

  industry: {
    packs: () => request<Pack[]>('GET', '/org/packs'),
    createPack: (body: PackCreate) => request<Pack>('POST', '/org/packs', { body }),
    patchPack: (body: PackPatch) => request<Pack>('PATCH', '/org/packs', { body }),
    playbooks: (packCode: string) =>
      request<Playbook[]>('GET', `/org/packs/${encodeURIComponent(packCode)}/playbooks`),
    createPlaybook: (body: PlaybookCreate) => request<Playbook>('POST', '/org/playbooks', { body }),
    patchPlaybook: (id: string, body: PlaybookPatch) =>
      request<Playbook>('PATCH', `/org/playbooks/${encodeURIComponent(id)}`, { body }),
    reconcile: (packCode?: string) =>
      request<ReconcileOut>('POST', '/org/playbooks/reconcile', { body: {}, query: { pack_code: packCode } }),
    fields: () => request<FieldDef[]>('GET', '/org/fields'),
    saveFields: (body: { fields: FieldDefPost[]; prune_missing?: boolean }) =>
      request<FieldDef[]>('PUT', '/org/fields', { body }),
    footprints: (query?: { platform?: string; watch_state?: string; target_kind?: string; limit?: number }) =>
      request<Footprint[]>('GET', '/footprints', { query }),
    addFootprint: (body: FootprintPost) => request<Footprint>('POST', '/footprints', { body }),
    patchFootprint: (id: string, body: FootprintPatch) =>
      request<Footprint>('PATCH', `/footprints/${encodeURIComponent(id)}`, { body }),
    removeFootprint: (id: string) => request<{ ok: boolean }>('DELETE', `/footprints/${encodeURIComponent(id)}`),
    metrics: (id: string, days = 30) =>
      request<FootprintMetrics>('GET', `/footprints/${encodeURIComponent(id)}/metrics`, { query: { days } }),
  },

  connect: {
    state: () => request<ConnectState>('GET', '/connect'),
    /** `redirectAfter` must be a path on this origin — the gateway refuses anything else. */
    start: (capability: CapabilityName, redirectAfter = '/connect') =>
      request<ConnectStart>('POST', `/connect/${encodeURIComponent(capability)}/start`, {
        body: {},
        query: { redirect_after: redirectAfter },
      }),
    revoke: (capability: CapabilityName) =>
      request<ConnectRevoke>('DELETE', `/connect/${encodeURIComponent(capability)}`),
  },

  streamUrl: () => `${API_BASE}/stream`,
  mapStreamUrl: (query?: { platform?: string; signal_type?: string; min_score?: number }) => {
    const params = new URLSearchParams();
    if (query?.platform) params.set('platform', query.platform);
    if (query?.signal_type) params.set('signal_type', query.signal_type);
    if (query?.min_score) params.set('min_score', String(query.min_score));
    const qs = params.toString();
    return qs ? `${API_BASE}/stream/map?${qs}` : `${API_BASE}/stream/map`;
  },
};

export type ApiClient = typeof api;
export type { CrmChange };
