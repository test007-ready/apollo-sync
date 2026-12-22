'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, PauseCircle, ShieldCheck } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Modal } from '../../../components/ui/dialog';
import { Field, TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, epochMs } from '../../../lib/format';
import type { BrowserSessionRow } from '../../../types/api';

type Dialog = { kind: 'verify' | 'novnc'; session: BrowserSessionRow } | null;

export default function SessionsPage() {
  const { can, role } = usePermission();
  const { run, pending } = useRunner();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [challenge, setChallenge] = useState('');
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState(15);

  const sessions = useQuery({
    queryKey: ['sessions', 'browser'],
    queryFn: () => api.sessions.list(),
    refetchInterval: 20_000,
  });

  const rows = sessions.data ?? [];
  const isFounder = role === 'founder';

  const close = () => {
    setDialog(null);
    setChallenge('');
    setReason('');
    setMinutes(15);
  };

  const submit = async () => {
    if (!dialog) return;
    const { kind, session } = dialog;
    const result =
      kind === 'verify'
        ? await run(() => api.sessions.verify({ session_id: session.id, challenge: challenge.trim() }), {
            pendingTitle: 'Queueing the verification',
            success: 'Verification queued. Watch the live stream for the result.',
            invalidate: [['sessions']],
          })
        : await run(() => api.sessions.novncStart({ session_id: session.id, reason: reason.trim(), minutes }), {
            pendingTitle: 'Opening the viewer',
            success: 'The viewer is starting. The countdown arrives on the live stream.',
            invalidate: [['sessions']],
          });
    if (result) close();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Collection sessions"
        blurb="The browsers the collector drives. Verify a session when a platform challenges it, or watch one live when you need to see what it sees."
        meta={
          <>
            <span className="kk-label">{rows.length} sessions</span>
            <span className="kk-num text-2xs text-faint">{rows.filter((row) => row.state === 'live').length} live</span>
          </>
        }
      />

      <Panel title="Browser pool" hint="State is owned by the gateway; the console only asks.">
        {sessions.isPending ? (
          <CardSkeleton lines={4} />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted">
            No browser sessions exist yet. The collector creates one the first time a rule needs a page it cannot read
            over plain HTTP.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-obsidian-800)]">
            {rows.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-parchment">
                    {session.profile_label ?? 'Unlabelled profile'}{' '}
                    <span className="kk-num text-2xs text-faint">{session.id}</span>
                  </p>
                  <p className="text-2xs text-muted">
                    {session.proxy_bound ? 'proxy bound' : 'no proxy'} · last used {agoEpoch(session.last_used_at)}
                    {session.sticky_until ? ` · sticky until ${new Date(epochMs(session.sticky_until) ?? 0).toLocaleTimeString('en-GB')}` : ''}
                  </p>
                </div>
                <StatusPill value={session.state} />
                {can('browser.control') ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="xs"
                      variant="outline"
                      icon={<ShieldCheck className="size-3.5" aria-hidden />}
                      onClick={() => setDialog({ kind: 'verify', session })}
                    >
                      Verify
                    </Button>
                    {isFounder ? (
                      <Button
                        size="xs"
                        variant="outline"
                        icon={<Eye className="size-3.5" aria-hidden />}
                        onClick={() => setDialog({ kind: 'novnc', session })}
                      >
                        Watch live
                      </Button>
                    ) : null}
                    <Button
                      size="xs"
                      variant="quiet"
                      icon={<PauseCircle className="size-3.5" aria-hidden />}
                      pending={pending}
                      disabled={session.state === 'paused'}
                      onClick={() =>
                        void run(() => api.sessions.pause(session.id), {
                          pendingTitle: 'Pausing the session',
                          success: 'Session paused and its container is being torn down.',
                          invalidate: [['sessions']],
                        })
                      }
                    >
                      Pause
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Modal
        open={Boolean(dialog)}
        onOpenChange={(open) => !open && close()}
        title={dialog?.kind === 'verify' ? 'Verify this session' : 'Watch this session live'}
        description={
          dialog?.kind === 'verify'
            ? 'Paste the challenge the platform showed. The worker answers it in the browser; nothing is sent to a person.'
            : 'Opening a logged-in browser is the same as handing over the account, so the reason is recorded on both sides of the queue.'
        }
        footer={
          <>
            <Button variant="ghost" size="md" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              pending={pending}
              disabled={dialog?.kind === 'verify' ? challenge.trim().length < 6 : reason.trim().length < 3}
              onClick={() => void submit()}
            >
              {dialog?.kind === 'verify' ? 'Queue verification' : 'Open the viewer'}
            </Button>
          </>
        }
      >
        {dialog?.kind === 'verify' ? (
          <Field label="Challenge" required hint="At least six characters, exactly as the platform showed it.">
            {(id) => (
              <TextInput
                id={id}
                value={challenge}
                onChange={(event) => setChallenge(event.target.value)}
                maxLength={128}
                className="kk-num"
              />
            )}
          </Field>
        ) : (
          <div className="space-y-3">
            <Field label="Reason" required hint="Recorded in the audit trail with your account.">
              {(id) => (
                <TextInput
                  id={id}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={200}
                  placeholder="Why you need to watch this browser"
                />
              )}
            </Field>
            <Field label="Minutes" hint="The viewer closes itself; 60 is the ceiling.">
              {(id) => (
                <TextInput
                  id={id}
                  type="number"
                  min={1}
                  max={60}
                  value={minutes}
                  onChange={(event) => setMinutes(Number(event.target.value) || 15)}
                  className="kk-num"
                />
              )}
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
