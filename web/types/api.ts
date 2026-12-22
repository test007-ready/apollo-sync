/**
 * Hand-mirrored from the gateway's Pydantic models (`api/app/schemas/*`) and route signatures
 * (`api/app/routers/*`). Every request body here is `extra="forbid"` on the server, so an invented
 * field is a 422 — these types are the contract, not a convenience.
 */

// ---------------------------------------------------------------- envelopes

export interface KalkiErrorBody {
  error: {
    code: string;
    message: string;
    request_id: string;
    details?: Record<string, unknown> | null;
  };
}

/** Every async op answers 202 with a job id and the path to poll. */
export interface JobAccepted {
  job_id: string;
  state: 'queued';
  status_url: string;
}

export interface Ack {
  ok: boolean;
  message: string;
}

export type Role = 'platform_admin' | 'founder' | 'operator' | 'viewer';
export type OrgStatus = 'pending' | 'active' | 'suspended' | 'archived';
export type SourceTier = 'official_gov' | 'platform_primary' | 'cross_match' | 'inferred';
export type EntityRole = 'consumer' | 'competitor' | 'bot' | 'suppressed';
export type EnrichStage = 0 | 1 | 2 | 3 | 4;
export type Lane = 'email' | 'official' | 'manual';

// ---------------------------------------------------------------- identity

/** `GET /auth/me` — the whole session in one read, including the CSRF value the cookies hide. */
export interface AuthMe {
  user_id: string;
  email: string;
  display_name: string;
  status: string;
  /** Control-plane authority in kalki_control. Never a tenant bypass. */
  control_role: 'platform_admin' | null;
  org8: string | null;
  org_name: string | null;
  /** Role inside the organisation this session is bound to. */
  role: Role | null;
  mfa: boolean;
  mfa_pending: boolean;
  memberships: Membership[];
  csrf_hint_length: number;
  /** Every cookie is HttpOnly, so this body is the only place the double-submit value can be read. */
  csrf: string;
}

export interface Membership {
  org_id: string;
  org8: string;
  role: Role;
  status: 'active' | 'pending' | 'revoked';
}

export interface LoginUser {
  id: string;
  email: string;
  display_name: string;
  role: Role;
  status: string;
  mfa: boolean;
}

export interface LoginOrg {
  org_id: string;
  org8: string;
  name: string;
  role: string;
  status: string;
}

export interface LoginOut {
  authenticated: true;
  user: LoginUser;
  orgs: LoginOrg[];
  csrf: string;
  expires_at: number;
  /** True means the seat must enrol an authenticator before the session carries an organisation. */
  mfa_required: boolean;
}

export interface RefreshOut {
  ok: true;
  message: string;
  csrf: string;
  expires_at: number;
}

export interface AuthSessionRow {
  jti: string;
  kind: 'user' | 'impersonation' | 'refresh';
  org8: string | null;
  role: string | null;
  issued_at: number;
  expires_at: number;
  current: boolean;
  parent_jti: string | null;
}

/** Derived from the current `AuthSessionRow` when its kind is `impersonation`. */
export interface Impersonation {
  org8: string | null;
  org_name: string | null;
  role: Role | null;
  started_at: number;
}

export interface TotpEnrollment {
  secret: string;
  otpauth: string;
  recovery_codes: string[];
  window: number;
  algorithm: string;
  digits: number;
  period: number;
  note: string;
}

export interface OrgRequestResult {
  received: boolean;
  state: 'pending';
  message: string;
}

// ---------------------------------------------------------------- leads

export interface Lead {
  id: string;
  name: string;
  entity_role: EntityRole;
  consumer_score: number | null;
  enrichment_stage: number;
  crm_stage: string | null;
  espo_lead_id: string | null;
  phone: string | null;
  email: string | null;
  company: string | null;
  pin_code: string | null;
  lat: number | null;
  lng: number | null;
  source_tier: string | null;
  confidence: number | null;
  notes: string | null;
  suppression_reason: string | null;
  updated_at: number;
}

export interface LeadSearchOut {
  items: Lead[];
  limit: number;
  offset: number;
  total: number;
}

export interface LeadSearchQuery {
  q?: string;
  entity_role?: EntityRole;
  min_score?: number;
  enrichment_stage?: number;
  crm_stage?: string;
  pin?: string;
  limit?: number;
  offset?: number;
}

export interface LeadPatch {
  entity_role?: EntityRole;
  consumer_score?: number;
  crm_stage?: string;
  notes?: string;
  phone?: string;
  email?: string;
  company?: string;
  pin_code?: string;
  suppression_reason?: string;
}

export interface BulkItem {
  name: string;
  phone?: string | null;
  email?: string | null;
  company?: string | null;
  pin_code?: string | null;
  entity_role?: EntityRole;
  source_url: string;
  source_tier?: SourceTier;
  confidence?: number;
  notes?: string;
}

export interface BulkStageOut {
  accepted: number;
  duplicates: number;
  tap_id: string | null;
  item_ids: string[];
}

export interface VerifyOut {
  job_id: string;
  status_url: string;
  requested: number;
}

export interface Competitor {
  id: string;
  name: string;
  domain: string | null;
  handle: string | null;
  watch_reason: string | null;
  created_at: number;
}

export interface ListRow {
  id: string;
  name: string;
  kind: string;
  size: number;
  created_at: number;
}

export interface ViewRow {
  id: string;
  name: string;
  kind: string;
  columns: string[];
  filters: Record<string, string>;
}

export type EnrichStageName = 'identity' | 'contact' | 'firmographic' | 'social';

// ---------------------------------------------------------------- signals

export interface SignalRow {
  id: string;
  platform: string;
  entity_id: string | null;
  source_url: string | null;
  kind: string;
  excerpt: string | null;
  detected_at: number;
  rule_id: string | null;
}

export interface SignalCreate {
  platform: string;
  kind: string;
  entity_id?: string | null;
  source_url?: string | null;
  excerpt?: string;
  detected_at?: number | null;
  rule_id?: string | null;
}

// ---------------------------------------------------------------- browser sessions

export type BrowserSessionState = 'idle' | 'live' | 'paused' | 'closed' | 'expired';

export interface BrowserSessionRow {
  id: string;
  state: BrowserSessionState;
  profile_label: string | null;
  proxy_bound: boolean;
  sticky_until: number | null;
  last_used_at: number;
}

// ---------------------------------------------------------------- CRM

export interface CrmStatus {
  ok?: boolean;
  state?: string;
  detail?: string;
  [key: string]: unknown;
}

export interface CrmChange {
  id: string;
  stage: string;
  modified_at: number;
}

export interface CrmChanges {
  count: number;
  since: number;
  items: CrmChange[];
}

// ---------------------------------------------------------------- taps

export type TapStatus = 'pending' | 'approved' | 'rejected' | 'consumed' | 'expired';

export interface TapRow {
  id: string;
  action: string;
  method: string;
  path: string;
  lane: string;
  status: TapStatus;
  body_hash: string;
  size: number;
  note: string | null;
  requested_by: string | null;
  decided_by: string | null;
  created_at: number;
  expires_at: number;
  capability: string | null;
}

export interface TapStageRequest {
  action: string;
  method?: 'POST';
  path: string;
  body: Record<string, unknown>;
  lane?: Lane;
  note?: string;
}

// ---------------------------------------------------------------- organisation

export interface Org {
  id: string;
  org8: string;
  name: string;
  status: OrgStatus;
  plan_id: string | null;
  members: number;
  created_at: number;
}

export interface OrgRequestRow {
  id: string;
  email: string;
  org_name: string;
  status: string;
  domain: string;
  created_at: number;
}

export interface ImpersonateOut {
  impersonating: string;
  role: string;
  expires_in: number;
  parent_jti: string;
}

export interface OrgSettings {
  org8: string;
  display_name: string;
  timezone: string;
  send_window_ist: string;
  caps: Record<string, number>;
  lanes: string[];
  updated_at: number;
}

export interface OrgSettingsPut {
  display_name: string;
  timezone?: string;
  cold_email_per_day?: number;
  whatsapp_per_day?: number;
  whatsapp_per_hour?: number;
  whatsapp_min_gap_s?: number;
  lanes?: Lane[];
}

export interface OrgBrand {
  org8: string;
  name: string;
  logo_data_url: string | null;
  accent: string | null;
  wordmark: string | null;
}

export interface OrgBrandPut {
  name: string;
  accent?: string;
  wordmark?: string;
  logo_data_url?: string;
}

export type CredentialKind =
  | 'whatsapp_messaging'
  | 'email_smtp'
  | 'cold_outreach'
  | 'crm_sync'
  | 'calendar'
  | 'payments'
  | 'social_read';

export interface CredentialMeta {
  id: string;
  label: string;
  kind: CredentialKind;
  version: number;
  created_at: number;
  secret_preview: string;
}

export interface MemberRow {
  user_id: string;
  email: string;
  display_name: string;
  role: string;
  status: string;
  mfa: boolean;
}

export interface InviteRow {
  invite_id: string;
  email: string;
  role: string;
  expires_at: number;
  accept_url_path: string;
}

// ---------------------------------------------------------------- ops, jobs, map

export interface OpsHealth {
  ok: boolean;
  state: 'live' | 'degraded' | 'starting';
  version: string;
  request_id: string;
  checks: Record<string, string>;
  limits: Record<string, unknown>;
}

export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'sniped_oom' | 'unknown';

export interface JobRow {
  job_id: string;
  kind: string;
  state: JobState;
  created_at: number;
  updated_at: number;
  progress: number;
  detail: Record<string, unknown>;
}

export interface MapPin {
  pin: string;
  district: string | null;
  state: string | null;
  region: string | null;
  lat: number | null;
  lng: number | null;
  leads: number;
}

export interface MapPayload {
  ready: boolean;
  pins: MapPin[];
  total_leads: number;
  note: string;
}

export interface MapSignal {
  signal_id: string;
  entity_id: string;
  signal_type: string;
  platform: string;
  signal_kind: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  pin_code: string | null;
  lat: number;
  lng: number;
  score: number;
  entity_role: string;
  crm_stage: string | null;
  espo_lead_id: string | null;
  signal_text: string;
  extracted_summary: string;
  source_url: string;
  captured_at: number;
  rating_stars: number | null;
  job_title: string | null;
  salary_band: string | null;
}

export interface MapSignalsPayload {
  items: MapSignal[];
  total: number;
  hours: number;
  generated_at: number;
  note: string;
}

// ---------------------------------------------------------------- industry layer

export type PackFamily =
  | 'services_marketplace'
  | 'professional_services'
  | 'd2c_retail'
  | 'saas_b2b'
  | 'manufacturing'
  | 'real_estate'
  | 'education'
  | 'healthcare'
  | 'finance'
  | 'logistics'
  | 'other';

export interface Pack {
  id: string;
  code: string;
  label: string;
  family: PackFamily;
  icp: Record<string, unknown> | null;
  weights: Record<string, number> | null;
  lexicon: Record<string, unknown> | null;
  is_default: boolean;
  enabled: boolean;
  notes: string | null;
  playbook_count: number;
  created_at: number;
  updated_at: number;
}

export interface PackCreate {
  code: string;
  label: string;
  family: PackFamily;
  icp?: Record<string, unknown> | null;
  weights?: Record<string, number> | null;
  lexicon?: Record<string, unknown> | null;
  is_default?: boolean;
  enabled?: boolean;
  notes?: string | null;
}

export interface PackPatch {
  code: string;
  label?: string;
  family?: PackFamily;
  icp?: Record<string, unknown> | null;
  weights?: Record<string, number> | null;
  lexicon?: Record<string, unknown> | null;
  is_default?: boolean;
  enabled?: boolean;
  notes?: string | null;
}

export type TierPolicy = 'auto' | 'prefer_t0' | 'prefer_t1' | 'force_t2';
export type ReviewState = 'active' | 'no_yield' | 'blocked' | 'retired';

export interface Playbook {
  id: string;
  pack_id: string;
  pack_code: string;
  platform: string;
  signal_kind: string;
  selector_text: string | null;
  params: Record<string, unknown> | null;
  tier_policy: TierPolicy;
  enabled: boolean;
  weight: number;
  poll_interval_minutes: number;
  daily_entity_cap: number;
  yield_7d: number;
  last_yield_at: number;
  review_state: ReviewState;
  rule_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface PlaybookCreate {
  pack_code: string;
  platform: string;
  signal_kind: string;
  selector_text?: string | null;
  params?: Record<string, unknown> | null;
  tier_policy?: TierPolicy;
  enabled?: boolean;
  weight?: number;
  poll_interval_minutes?: number;
  daily_entity_cap?: number;
}

export interface PlaybookPatch {
  enabled?: boolean;
  weight?: number;
  poll_interval_minutes?: number;
  daily_entity_cap?: number;
  tier_policy?: TierPolicy;
  review_state?: ReviewState;
  selector_text?: string | null;
  params?: Record<string, unknown> | null;
}

export interface DerivedRule {
  id: string;
  name: string;
  platform: string;
  signal_kind: string;
}

export interface ReconcileOut {
  playbooks: number;
  rules: number;
  created: number;
  updated: number;
  unchanged: number;
  retired: number;
  orphans: DerivedRule[];
}

export type ValueType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'currency'
  | 'date'
  | 'bool'
  | 'enum'
  | 'multi_enum'
  | 'url'
  | 'phone'
  | 'email'
  | 'pincode';

export interface FieldDef {
  id: string;
  code: string;
  label: string;
  value_type: ValueType;
  options: string[] | null;
  section: string;
  required_for_stage: string | null;
  searchable: boolean;
  position: number;
  enabled: boolean;
  created_at: number;
  updated_at: number;
}

export interface FieldDefPost {
  code: string;
  label: string;
  value_type?: ValueType;
  options?: string[] | null;
  section?: string;
  required_for_stage?: string | null;
  searchable?: boolean;
  position?: number;
  enabled?: boolean;
}

export type TargetKind = 'competitor' | 'brand' | 'marketplace' | 'channel' | 'partner';
export type CaptureTier = 't0' | 't1' | 't2' | 't3';
export type WatchState = 'watching' | 'paused' | 'blocked' | 'archived';

export interface Footprint {
  id: string;
  platform: string;
  handle: string;
  entity_id: string | null;
  profile_url: string | null;
  display_name: string | null;
  target_kind: TargetKind;
  capture_tier: CaptureTier;
  watch_state: WatchState;
  priority: number;
  last_status: string | null;
  last_error_code: string | null;
  last_captured_at: number;
  next_capture_at: number;
  consecutive_failures: number;
  created_at: number;
  updated_at: number;
}

export interface FootprintPost {
  platform: string;
  handle: string;
  entity_id?: string | null;
  profile_url?: string | null;
  display_name?: string | null;
  target_kind?: TargetKind;
  capture_tier?: CaptureTier;
  watch_state?: WatchState;
  priority?: number;
  next_capture_at?: number | null;
}

export interface FootprintPatch {
  watch_state?: WatchState;
  priority?: number;
  capture_tier?: CaptureTier;
  next_capture_at?: number;
  profile_url?: string;
  display_name?: string;
  entity_id?: string;
}

export interface MetricPoint {
  at: number;
  value: number | null;
  text: string | null;
  unit: string | null;
  source_tier: SourceTier;
  confidence: number;
}

export interface MetricSeries {
  metric: string;
  source: 'footprint_metrics' | 'osint_signals';
  unit: string | null;
  points: MetricPoint[];
}

export interface FootprintMetrics {
  target_id: string;
  platform: string;
  handle: string;
  watch_state: WatchState;
  days: number;
  from_at: number;
  to_at: number;
  last_captured_at: number;
  next_capture_at: number;
  consecutive_failures: number;
  last_status: string | null;
  last_error_code: string | null;
  series: MetricSeries[];
  gaps: string[];
}

// ---------------------------------------------------------------- connect

export type CapabilityName = CredentialKind;
export type FlowState =
  | 'staged'
  | 'redirected'
  | 'awaiting_verify'
  | 'bound'
  | 'failed'
  | 'expired'
  | 'revoked';

export interface CredentialPublic {
  id: string;
  label?: string;
  kind?: string;
  version?: number;
  created_at?: number;
  secret_preview?: string;
}

export interface Binding {
  id: string;
  binding_kind: string;
  account_ref: string;
  phone_number_ref: string;
  phone_tail: string | null;
  display_name: string;
  verified_business: boolean;
  limit_tier: string;
  limit_daily: number | null;
  quality_rating: string;
  status: string;
  credential_ref: string;
  webhook_state: string;
  last_error_code: string;
  connected_at: number;
  disconnected_at: number;
  created_at: number;
  updated_at: number;
  verification: string;
}

export interface ConnectFlow {
  capability: CapabilityName;
  state: FlowState;
  flow_id: string;
  started_at: number;
  expires_at: number;
  bound_label: string;
  credential_id: string;
  failure_code: string;
}

export interface ConnectCapability {
  capability: CapabilityName;
  connected: boolean;
  implemented: boolean;
  state: FlowState | null;
  flow: ConnectFlow | null;
  credential: CredentialPublic | null;
}

export interface ConnectState {
  org8: string;
  capabilities: ConnectCapability[];
  binding: Binding | null;
}

export interface Handoff {
  available: boolean;
  missing: string;
  next_step: string;
}

export interface ConnectStart {
  capability: CapabilityName;
  state: FlowState;
  flow_id: string;
  callback_url: string;
  redirect_after: string;
  authorize_url: string;
  expires_in: number;
  stored: string[];
  handoff: Handoff;
}

export interface ConnectRevoke {
  capability: CapabilityName;
  revoked: boolean;
  credential_id: string;
  bindings_disconnected: number;
  note: string;
}

// ---------------------------------------------------------------- stream

/** Every frame is a flat JSON object; the worker redacts and truncates before publishing. */
export type StreamPayload = Record<string, unknown>;

export type StreamEventName = 'new_consumer' | 'job_update' | 'session_alert' | 'tap_request' | 'signal_dot';

export interface KalkiStreamEvent<N extends StreamEventName = StreamEventName> {
  name: N;
  data: StreamPayload;
  received_at: number;
}
