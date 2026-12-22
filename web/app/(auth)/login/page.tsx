'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ApiError, api, seedCsrfToken } from '../../../lib/api';
import { useSession } from '../../../hooks/use-permission';
import { Button } from '../../../components/ui/button';
import { Field, TextInput } from '../../../components/ui/field';

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Opening the sign-in screen.</p>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { applyMe } = useSession();
  const next = params.get('next') ?? '/';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const out = await api.auth.login({
        identifier: identifier.trim(),
        password,
        totp: !useRecovery && code ? code.trim() : undefined,
        recovery: useRecovery && recovery ? recovery.trim() : undefined,
      });
      seedCsrfToken(out.csrf);
      if (out.mfa_required) {
        router.replace(`/mfa?next=${encodeURIComponent(next)}`);
        return;
      }
      applyMe(await api.auth.me());
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'mfa_required') {
        setNeedsCode(true);
        setError(useRecovery ? 'That recovery code was not accepted.' : 'Enter the six-digit code from your authenticator.');
      } else if (err instanceof ApiError && (err.code === 'mfa_invalid' || err.code === 'invalid_credentials')) {
        setNeedsCode(true);
        setError(
          err.code === 'mfa_invalid'
            ? 'That code was not accepted. Codes change every 30 seconds.'
            : 'That email and password combination is not recognised.',
        );
      } else {
        setError(err instanceof ApiError ? err.plain : 'Sign-in did not complete. Check the details and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <p className="kk-label">ASTRADESK</p>
        <h1 className="kk-display text-2xl text-parchment">Sign in to your workspace</h1>
        <p className="text-sm text-muted">
          Your organisation, your evidence, your approvals. Nothing leaves this platform without a tap.
        </p>
      </header>

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email or phone" required>
          {(id) => (
            <TextInput
              id={id}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              autoComplete="username"
              inputMode="email"
              placeholder="you@company.in"
              required
            />
          )}
        </Field>

        <Field label="Password" required>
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

        {needsCode ? (
          useRecovery ? (
            <Field label="Recovery code" required hint="Each code works once.">
              {(id) => (
                <TextInput
                  id={id}
                  value={recovery}
                  onChange={(event) => setRecovery(event.target.value)}
                  autoComplete="one-time-code"
                  className="kk-num"
                  required
                />
              )}
            </Field>
          ) : (
            <Field label="Six-digit code" required hint="From your authenticator app.">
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
          )
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-verdict-no">
            {error}
          </p>
        ) : null}

        <Button type="submit" variant="primary" size="md" className="w-full" pending={busy}>
          {needsCode ? 'Verify and sign in' : 'Sign in'}
        </Button>

        {needsCode ? (
          <button
            type="button"
            onClick={() => {
              setUseRecovery((value) => !value);
              setError(null);
            }}
            className="text-xs text-muted underline underline-offset-2 hover:text-parchment"
          >
            {useRecovery ? 'Use my authenticator code instead' : 'I lost my authenticator — use a recovery code'}
          </button>
        ) : null}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t kk-hairline pt-4 text-xs text-muted">
        <Link href="/reset" className="underline underline-offset-2 hover:text-parchment">
          Forgot your password?
        </Link>
        <Link href="/request-access" className="underline underline-offset-2 hover:text-parchment">
          Request a workspace
        </Link>
      </div>
    </div>
  );
}
