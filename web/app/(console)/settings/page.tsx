'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { KeyRound, Palette, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission, useSession } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Field, Select, TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, num } from '../../../lib/format';
import { forgetIntroSeen, usePerfTier } from '../../../lib/perf';
import type { CredentialKind, OrgSettingsPut } from '../../../types/api';

const TABS = [
  { id: 'org', label: 'Organisation', icon: ShieldCheck },
  { id: 'brand', label: 'Brand', icon: Palette },
  { id: 'credentials', label: 'Credentials', icon: KeyRound },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'security', label: 'Security', icon: ShieldCheck },
] as const;

type TabId = (typeof TABS)[number]['id'];

const KINDS: { value: CredentialKind; label: string }[] = [
  { value: 'whatsapp_messaging', label: 'WhatsApp' },
  { value: 'email_smtp', label: 'Email (SMTP)' },
  { value: 'cold_outreach', label: 'Cold outreach' },
  { value: 'crm_sync', label: 'CRM' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'payments', label: 'Payments' },
  { value: 'social_read', label: 'Social read' },
];

export default function SettingsPage() {
  const [tab, setTab] = useState<TabId>('org');

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        blurb="The standing numbers, the brand this workspace wears, the keys it holds, who sits in it, and the sessions that are open on it."
      />

      <nav aria-label="Settings sections" className="flex flex-wrap gap-1.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors',
                active
                  ? 'border-gold-600/60 bg-gold-500/12 text-gold-300'
                  : 'border-obsidian-600 text-muted hover:text-parchment',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </nav>

      {tab === 'org' ? <OrgPanel /> : null}
      {tab === 'brand' ? <BrandPanel /> : null}
      {tab === 'credentials' ? <CredentialsPanel /> : null}
      {tab === 'members' ? <MembersPanel /> : null}
      {tab === 'security' ? <SecurityPanel /> : null}
    </div>
  );
}

function OrgPanel() {
  const { can, reason } = usePermission();
  const { run, pending } = useRunner();
  const settings = useQuery({ queryKey: ['org', 'settings'], queryFn: () => api.org.settings(), staleTime: 30_000 });

  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [coldEmail, setColdEmail] = useState(100);
  const [whatsappDay, setWhatsappDay] = useState(10);
  const [whatsappHour, setWhatsappHour] = useState(2);
  const [gapSeconds, setGapSeconds] = useState(1800);

  useEffect(() => {
    const data = settings.data;
    if (!data) return;
    setDisplayName(data.display_name);
    setTimezone(data.timezone);
    setColdEmail(data.caps.cold_email ?? 0);
    setWhatsappDay(data.caps.whatsapp ?? 0);
    setWhatsappHour(data.caps.whatsapp_hourly ?? 0);
    setGapSeconds(data.caps.min_spacing ?? 1800);
  }, [settings.data]);

  const canWrite = can('org.settings.write');

  const save = () =>
    void run(
      () =>
        api.org.saveSettings({
          display_name: displayName.trim(),
          timezone: timezone.trim(),
          cold_email_per_day: coldEmail,
          whatsapp_per_day: whatsappDay,
          whatsapp_per_hour: whatsappHour,
          whatsapp_min_gap_s: gapSeconds,
          // The gateway refuses a lanes value that differs from the plan, so the round-trip echoes it.
          lanes: settings.data?.lanes as OrgSettingsPut['lanes'],
        }),
      { pendingTitle: 'Saving the standing numbers', success: 'Saved.', invalidate: [['org', 'settings']] },
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel title="Organisation" hint="Changing a cap changes what the lanes are allowed to do, not what is queued.">
        {settings.isPending ? (
          <CardSkeleton lines={5} />
        ) : (
          <div className="space-y-3">
            <Field label="Display name" required>
              {(id) => (
                <TextInput id={id} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} />
              )}
            </Field>
            <Field label="Timezone" hint="Send windows and daily caps are counted in this zone.">
              {(id) => (
                <TextInput id={id} value={timezone} onChange={(e) => setTimezone(e.target.value)} maxLength={64} className="kk-num" />
              )}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cold email a day" hint="0–100. The cap is final.">
                {(id) => (
                  <TextInput
                    id={id}
                    type="number"
                    min={0}
                    max={100}
                    value={coldEmail}
                    onChange={(e) => setColdEmail(Number(e.target.value) || 0)}
                    className="kk-num"
                  />
                )}
              </Field>
              <Field label="WhatsApp a day" hint="0–100.">
                {(id) => (
                  <TextInput
                    id={id}
                    type="number"
                    min={0}
                    max={100}
                    value={whatsappDay}
                    onChange={(e) => setWhatsappDay(Number(e.target.value) || 0)}
                    className="kk-num"
                  />
                )}
              </Field>
              <Field label="WhatsApp an hour" hint="0–20.">
                {(id) => (
                  <TextInput
                    id={id}
                    type="number"
                    min={0}
                    max={20}
                    value={whatsappHour}
                    onChange={(e) => setWhatsappHour(Number(e.target.value) || 0)}
                    className="kk-num"
                  />
                )}
              </Field>
              <Field label="Gap between sends (s)" hint="60–86400.">
                {(id) => (
                  <TextInput
                    id={id}
                    type="number"
                    min={60}
                    max={86400}
                    value={gapSeconds}
                    onChange={(e) => setGapSeconds(Number(e.target.value) || 60)}
                    className="kk-num"
                  />
                )}
              </Field>
            </div>
            <Button
              variant="primary"
              size="md"
              pending={pending}
              disabled={!canWrite || displayName.trim().length < 2}
              onClick={save}
            >
              Save settings
            </Button>
            {canWrite ? null : <p className="text-2xs text-muted">{reason('org.settings.write')}</p>}
          </div>
        )}
      </Panel>

      <Panel title="Plan" hint="Lanes and the send window follow the plan; ask for a plan change to move them.">
        {settings.isPending ? (
          <CardSkeleton lines={3} />
        ) : (
          <dl className="space-y-2 text-sm">
            <Row label="Workspace" value={settings.data?.org8 ?? '—'} mono />
            <Row label="Send window (IST)" value={settings.data?.send_window_ist || '—'} mono />
            <Row label="Updated" value={agoEpoch(settings.data?.updated_at ?? 0)} />
            <div className="pt-1">
              <span className="kk-label">Lanes</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(settings.data?.lanes ?? []).map((lane) => (
                  <StatusPill key={lane} value={lane} label={lane} />
                ))}
              </div>
            </div>
          </dl>
        )}
      </Panel>
    </div>
  );
}

function BrandPanel() {
  const { can, reason } = usePermission();
  const { run, pending } = useRunner();
  const brand = useQuery({ queryKey: ['settings', 'brand'], queryFn: () => api.org.brand(), staleTime: 30_000 });

  const [name, setName] = useState('');
  const [wordmark, setWordmark] = useState('');
  const [accent, setAccent] = useState('');
  const [logo, setLogo] = useState('');

  useEffect(() => {
    const data = brand.data;
    if (!data) return;
    setName(data.name);
    setWordmark(data.wordmark ?? '');
    setAccent(data.accent ?? '');
    setLogo(data.logo_data_url ?? '');
  }, [brand.data]);

  const canWrite = can('org.brand.write');

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const size = Math.min(256, Math.max(image.width, image.height));
        const scale = size / Math.max(image.width, image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        if (!context) return;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        setLogo(canvas.toDataURL('image/png'));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const save = () =>
    void run(
      () => api.org.saveBrand({ name: name.trim(), accent, wordmark: wordmark.trim(), logo_data_url: logo }),
      {
        pendingTitle: 'Saving the brand',
        success: 'Brand saved. The shell wears it on the next read.',
        invalidate: [['settings', 'brand'], ['org', 'brand']],
      },
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel title="Brand" hint="What this workspace is called and the mark it wears in the shell.">
        {brand.isPending ? (
          <CardSkeleton lines={4} />
        ) : (
          <div className="space-y-3">
            <Field label="Name" required>
              {(id) => <TextInput id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}
            </Field>
            <Field label="Wordmark" hint="Shown in the rail when there is no logo.">
              {(id) => (
                <TextInput id={id} value={wordmark} onChange={(e) => setWordmark(e.target.value)} maxLength={40} />
              )}
            </Field>
            <Field label="Accent" hint="A six-digit hex, or empty for the house gold.">
              {(id) => (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Accent colour"
                    value={/^#[0-9a-fA-F]{6}$/.test(accent) ? accent : '#e5b84b'}
                    onChange={(e) => setAccent(e.target.value)}
                    className="h-9 w-12 shrink-0 rounded-[var(--radius-md)] border border-obsidian-600 bg-obsidian-950"
                  />
                  <TextInput
                    id={id}
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    maxLength={7}
                    placeholder="#E5B84B"
                    className="kk-num"
                  />
                </div>
              )}
            </Field>
            <Field label="Logo" hint="Resized in the browser to 256px and stored as a data URL.">
              {(id) => (
                <input
                  id={id}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => onFile(e.target.files?.[0])}
                  className="text-sm text-muted file:mr-3 file:rounded-full file:border file:border-obsidian-600 file:bg-obsidian-850 file:px-3 file:py-1.5 file:text-sm file:text-parchment"
                />
              )}
            </Field>
            <Button
              variant="primary"
              size="md"
              pending={pending}
              disabled={!canWrite || name.trim().length < 2}
              onClick={save}
            >
              Save brand
            </Button>
            {canWrite ? null : <p className="text-2xs text-muted">{reason('org.brand.write')}</p>}
          </div>
        )}
      </Panel>

      <Panel title="Preview" hint="What the shell will show.">
        <div className="kk-inset flex items-center gap-3 px-4 py-5">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="size-10 rounded-full border border-[var(--color-obsidian-700)] object-cover" />
          ) : (
            <span
              className="kk-display flex size-10 items-center justify-center rounded-full border border-[var(--color-obsidian-700)] text-sm"
              style={{ color: accent || undefined }}
            >
              {(wordmark || name || '?').slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm text-parchment">{name || 'Unnamed workspace'}</p>
            <p className="truncate text-2xs text-muted">{wordmark || 'no wordmark'}</p>
          </div>
        </div>
        {logo ? (
          <Button variant="ghost" size="xs" className="mt-3" onClick={() => setLogo('')}>
            Remove logo
          </Button>
        ) : null}
      </Panel>

      <Panel title="This machine" hint="Motion is a budget, stored on the device — not a server setting.">
        <div className="flex flex-wrap items-center gap-3">
          <MotionTierPicker />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              forgetIntroSeen();
              window.location.reload();
            }}
          >
            Replay Orbital Dawn
          </Button>
        </div>
        <p className="mt-2 text-2xs text-muted">
          Lite drops the intro, the grain and the loops. Shift+P cycles the same tiers from anywhere in the console.
        </p>
      </Panel>
    </div>
  );
}

function MotionTierPicker() {
  const { tier, apply } = usePerfTier();
  return (
    <div className="flex items-center gap-1 rounded-[var(--radius-md)] border kk-hairline bg-obsidian-900 p-1">
      {(['cinema', 'balanced', 'lite'] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => apply(option)}
          aria-pressed={tier === option}
          className={clsx(
            'rounded-[var(--radius-sm)] px-2.5 py-1 text-2xs transition-colors',
            tier === option ? 'bg-obsidian-700 text-parchment' : 'text-muted hover:text-parchment',
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function CredentialsPanel() {
  const { can, reason } = usePermission();
  const { run, pending } = useRunner();
  const credentials = useQuery({
    queryKey: ['org', 'credentials'],
    queryFn: () => api.org.credentials(),
    staleTime: 30_000,
  });

  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<CredentialKind>('email_smtp');
  const [secret, setSecret] = useState('');

  const canWrite = can('org.credential.write');
  const rows = credentials.data ?? [];

  const add = async () => {
    const created = await run(
      () => api.org.saveCredential({ label: label.trim(), kind, secret }),
      {
        pendingTitle: 'Sealing the credential',
        success: 'Sealed. Only the label and version are ever read back.',
        invalidate: [['org', 'credentials']],
      },
    );
    if (created) {
      setLabel('');
      setSecret('');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel title="Live credentials" hint="Revoked rows stay in the table as the record of what was live when a send went out.">
        {credentials.isPending ? (
          <CardSkeleton lines={4} />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted">
            No live credential. Connect a lane from the Connect page, or seal a key here for an account that has no
            handshake.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-obsidian-800)]">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-parchment">{row.label}</p>
                  <p className="kk-num text-2xs text-faint">
                    {row.kind} · v{num(row.version)} · {row.secret_preview || 'sealed'} · {agoEpoch(row.created_at)}
                  </p>
                </div>
                <StatusPill value={row.kind} label={row.kind} />
                {canWrite ? (
                  <Button
                    size="xs"
                    variant="danger"
                    icon={<Trash2 className="size-3.5" aria-hidden />}
                    pending={pending}
                    onClick={() =>
                      void run(() => api.org.deleteCredential(row.id), {
                        pendingTitle: 'Revoking the credential',
                        success: 'Revoked. The row stays as the record.',
                        invalidate: [['org', 'credentials']],
                      })
                    }
                  >
                    Revoke
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Seal a key" hint="For an account with no connect handshake. The secret is never read back.">
        <div className="space-y-3">
          <Field label="Label" required>
            {(id) => <TextInput id={id} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />}
          </Field>
          <Field label="Purpose">
            {(id) => (
              <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as CredentialKind)}>
                {KINDS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Secret" required hint="Sealed on the gateway. It does not come back to this page.">
            {(id) => (
              <TextInput
                id={id}
                type="password"
                autoComplete="off"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                maxLength={4096}
              />
            )}
          </Field>
          <Button
            variant="primary"
            size="md"
            pending={pending}
            disabled={!canWrite || label.trim().length < 2 || secret.length === 0}
            onClick={() => void add()}
          >
            Seal credential
          </Button>
          {canWrite ? null : <p className="text-2xs text-muted">{reason('org.credential.write')}</p>}
        </div>
      </Panel>
    </div>
  );
}

function MembersPanel() {
  const { can, reason } = usePermission();
  const { run, pending } = useRunner();
  const members = useQuery({ queryKey: ['org', 'members'], queryFn: () => api.org.members(), staleTime: 30_000 });

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'founder' | 'operator' | 'viewer'>('operator');
  const [days, setDays] = useState(7);
  const [invitePath, setInvitePath] = useState<string | null>(null);

  const canWrite = can('org.member.write');
  const rows = members.data ?? [];

  const invite = async () => {
    const created = await run(() => api.org.invite({ email: email.trim(), role, days }), {
      pendingTitle: 'Creating the invite',
      success: 'Invite created. The bearer token travels by mail, never through this page.',
      invalidate: [['org', 'members']],
    });
    if (created) {
      setInvitePath(created.accept_url_path);
      setEmail('');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel title="Members" hint="Seats in this workspace, with the role each one carries.">
        {members.isPending ? (
          <CardSkeleton lines={4} />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted">No members are visible to this role.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-obsidian-800)]">
            {rows.map((row) => (
              <li key={row.user_id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-parchment">{row.display_name || row.email}</p>
                  <p className="kk-num text-2xs text-faint">{row.email}</p>
                </div>
                <StatusPill value={row.role} label={row.role} />
                <StatusPill value={row.status} label={row.status} />
                {row.mfa ? <StatusPill value="active" label="MFA" /> : <StatusPill value="idle" label="no MFA" />}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Invite" hint="An invite is a membership grant; the link expires in the window you pick.">
        <div className="space-y-3">
          <Field label="Email" required>
            {(id) => (
              <TextInput id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} />
            )}
          </Field>
          <Field label="Role">
            {(id) => (
              <Select id={id} value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
                <option value="founder">founder</option>
                <option value="operator">operator</option>
                <option value="viewer">viewer</option>
              </Select>
            )}
          </Field>
          <Field label="Days" hint="1–30.">
            {(id) => (
              <TextInput
                id={id}
                type="number"
                min={1}
                max={30}
                value={days}
                onChange={(e) => setDays(Number(e.target.value) || 7)}
                className="kk-num"
              />
            )}
          </Field>
          <Button
            variant="primary"
            size="md"
            icon={<UserPlus className="size-3.5" aria-hidden />}
            pending={pending}
            disabled={!canWrite || email.trim().length < 5}
            onClick={() => void invite()}
          >
            Create invite
          </Button>
          {canWrite ? null : <p className="text-2xs text-muted">{reason('org.member.write')}</p>}
          {invitePath ? (
            <p className="text-2xs text-gold-300">
              They accept at <span className="kk-num">{invitePath}</span> once the mail lands.
            </p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}

function SecurityPanel() {
  const { can, reason } = usePermission();
  const { me } = useSession();
  const { run, pending } = useRunner();
  const sessions = useQuery({
    queryKey: ['auth', 'sessions', me?.user_id ?? 'anonymous'],
    queryFn: () => api.auth.sessions(),
    enabled: Boolean(me),
    staleTime: 30_000,
  });

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');

  const canRevoke = can('session.revoke');
  const rows = sessions.data ?? [];

  const changePassword = async () => {
    const done = await run(() => api.auth.changePassword({ current, new: next }), {
      pendingTitle: 'Rotating the password',
      success: 'Rotated. Every session was ended, including this one.',
      invalidate: [['auth', 'sessions']],
    });
    if (done) {
      setCurrent('');
      setNext('');
      window.location.assign('/login');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title="Open sessions" hint="Every live session on this account, newest first.">
          {sessions.isPending ? (
            <CardSkeleton lines={4} />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted">No session rows were returned.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-obsidian-800)]">
              {rows.map((row) => (
                <li key={row.jti} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-parchment">
                      {row.kind}
                      {row.current ? <span className="ml-2 text-2xs text-gold-300">this session</span> : null}
                    </p>
                    <p className="kk-num text-2xs text-faint">
                      {row.org8 ?? 'no org'} · {row.role ?? 'no role'} · issued {agoEpoch(row.issued_at)}
                    </p>
                  </div>
                  <StatusPill value={row.kind} label={row.kind} />
                  {canRevoke && !row.current ? (
                    <Button
                      size="xs"
                      variant="danger"
                      pending={pending}
                      onClick={() =>
                        void run(() => api.auth.revokeSession(row.jti), {
                          pendingTitle: 'Ending that session',
                          success: 'Session ended.',
                          invalidate: [['auth', 'sessions']],
                        })
                      }
                    >
                      End
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {canRevoke ? null : <p className="mt-2 text-2xs text-muted">{reason('session.revoke')}</p>}
        </Panel>

        <Panel title="Multi-factor" hint="A second factor is what makes a stolen password useless.">
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill
              value={me?.mfa ? 'active' : 'idle'}
              label={me?.mfa ? 'MFA on' : me?.mfa_pending ? 'enrolment pending' : 'MFA off'}
            />
            <Link href="/mfa" className="text-sm text-gold-300 underline hover:text-parchment">
              {me?.mfa ? 'Manage the factor' : 'Turn it on'}
            </Link>
          </div>
        </Panel>
      </div>

      <Panel title="Password" hint="Rotating ends every session on this account, this browser included.">
        <div className="space-y-3">
          <Field label="Current password" required>
            {(id) => (
              <TextInput
                id={id}
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            )}
          </Field>
          <Field label="New password" required hint="The gateway enforces its own policy and breach list.">
            {(id) => (
              <TextInput
                id={id}
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            )}
          </Field>
          <Button
            variant="primary"
            size="md"
            pending={pending}
            disabled={current.length === 0 || next.length < 8}
            onClick={() => void changePassword()}
          >
            Rotate password
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-right text-parchment-dim ${mono ? 'kk-num' : ''}`}>{value}</dd>
    </div>
  );
}
