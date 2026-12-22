'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ApiError, api, seedCsrfToken } from '../../../lib/api';
import { useSession } from '../../../hooks/use-permission';
import { Button } from '../../../components/ui/button';
import { Field, TextInput } from '../../../components/ui/field';
import type { TotpEnrollment } from '../../../types/api';

export default function MfaPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Opening the security screen.</p>}>
      <EnrollFlow />
    </Suspense>
  );
}

function EnrollFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const { me, applyMe } = useSession();
  const next = params.get('next') ?? '/';

  const [password, setPassword] = useState('');
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enrollment) return;
    let cancelled = false;
    QRCode.toDataURL(enrollment.otpauth, {
      width: 208,
      margin: 1,
      color: { dark: '#02040A', light: '#F8FAFC' },
    })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [enrollment]);

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setEnrollment(await api.auth.totpEnroll({ password }));
    } catch (err) {
      setError(err instanceof ApiError ? err.plain : 'That password was not accepted.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.auth.totpVerify({ code: code.trim() });
      const fresh = await api.auth.me();
      seedCsrfToken(fresh.csrf);
      let landed = fresh;
      // Verification re-mints an org-less session, so the workspace has to be selected again.
      const seat = fresh.memberships.find((m) => m.status === 'active');
      if (!fresh.org8 && seat) {
        const rotated = await api.auth.refresh({ org: seat.org_id });
        seedCsrfToken(rotated.csrf);
        landed = await api.auth.me();
      }
      applyMe(landed);
      router.replace(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.plain : 'That code was not accepted.');
    } finally {
      setBusy(false);
    }
  };

  if (!me) {
    return (
      <div className="space-y-4">
        <h1 className="kk-display text-2xl text-parchment">Two-step verification</h1>
        <p className="text-sm text-muted">Sign in first, then set up your authenticator.</p>
        <Link href="/login" className="text-sm text-gold-300 underline underline-offset-2">
          Go to sign in
        </Link>
      </div>
    );
  }

  if (!enrollment) {
    return (
      <div className="space-y-6">
        <header className="space-y-1.5">
          <p className="kk-label">Required for this seat</p>
          <h1 className="kk-display text-2xl text-parchment">Turn on two-step verification</h1>
          <p className="text-sm text-muted">
            Owners and platform staff cannot hold a workspace session without an authenticator. Confirm your
            password to generate the secret.
          </p>
        </header>

        <form onSubmit={start} className="space-y-4" noValidate>
          <Field label="Your password" required>
            {(id) => (
              <TextInput
                id={id}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            )}
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-verdict-no">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" size="md" className="w-full" pending={busy}>
            Generate my authenticator secret
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <p className="kk-label">Step 2 of 2</p>
        <h1 className="kk-display text-2xl text-parchment">Scan, then confirm</h1>
        <p className="text-sm text-muted">{enrollment.note}</p>
      </header>

      <div className="kk-panel flex flex-col items-center gap-4 p-4 sm:flex-row sm:items-start">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="Authenticator QR code" className="size-52 rounded-[var(--radius-md)]" />
        ) : (
          <div className="grid size-52 place-items-center rounded-[var(--radius-md)] border kk-hairline text-2xs text-muted">
            QR unavailable — use the key
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="kk-label">Manual key</p>
          <p className="kk-num break-all rounded-[var(--radius-sm)] border kk-hairline bg-obsidian-950 px-2.5 py-2 text-xs text-parchment">
            {enrollment.secret}
          </p>
          <p className="text-2xs text-muted">
            {enrollment.algorithm} · {enrollment.digits} digits · {enrollment.period}s window · ±{enrollment.window}
          </p>
        </div>
      </div>

      <section className="space-y-2">
        <p className="kk-label">Recovery codes — shown once</p>
        <p className="text-xs text-muted">Store these somewhere only you can reach. Each one works a single time.</p>
        <ul className="grid grid-cols-2 gap-1.5">
          {enrollment.recovery_codes.map((value) => (
            <li
              key={value}
              className="kk-num rounded-[var(--radius-sm)] border kk-hairline bg-obsidian-950 px-2.5 py-1.5 text-xs text-parchment-dim"
            >
              {value}
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={confirm} className="space-y-4" noValidate>
        <Field label="Code from your authenticator" required>
          {(id) => (
            <TextInput
              id={id}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="kk-num tracking-[0.3em]"
              required
            />
          )}
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-verdict-no">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="md" className="w-full" pending={busy}>
          Confirm and open my workspace
        </Button>
      </form>
    </div>
  );
}
