'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ApiError, api } from '../../../lib/api';
import { Button } from '../../../components/ui/button';
import { Field, TextInput } from '../../../components/ui/field';

export default function ResetPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Opening the reset screen.</p>}>
      <ResetFlow />
    </Suspense>
  );
}

function ResetFlow() {
  const params = useSearchParams();
  const token = params.get('token');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sendLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.auth.passwordReset({ email: email.trim() });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.plain : 'The request did not reach the gateway.');
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirm) {
      setError('The two entries do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.auth.passwordReset({ token: token ?? undefined, new_password: password });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.plain : 'That reset link was not accepted.');
    } finally {
      setBusy(false);
    }
  };

  if (token) {
    return (
      <div className="space-y-6">
        <header className="space-y-1.5">
          <p className="kk-label">Single-use link</p>
          <h1 className="kk-display text-2xl text-parchment">Choose a new password</h1>
          <p className="text-sm text-muted">Setting a new password signs out every other session you have.</p>
        </header>

        {done ? (
          <p role="status" className="text-sm text-verdict-yes">
            Password changed.{' '}
            <Link href="/login" className="text-gold-300 underline underline-offset-2">
              Sign in
            </Link>{' '}
            with the new one.
          </p>
        ) : (
          <form onSubmit={savePassword} className="space-y-4" noValidate>
            <Field label="New password" required hint="Twelve characters or more.">
              {(id) => (
                <TextInput
                  id={id}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              )}
            </Field>
            <Field label="Repeat new password" required>
              {(id) => (
                <TextInput
                  id={id}
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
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
              Save new password
            </Button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <p className="kk-label">Account recovery</p>
        <h1 className="kk-display text-2xl text-parchment">Reset your password</h1>
        <p className="text-sm text-muted">
          We email a single-use link. If the address is not on a seat you get the same message — that is
          deliberate, so nobody can probe who has an account.
        </p>
      </header>

      {done ? (
        <p role="status" className="text-sm text-parchment-dim">
          If that address has an account, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={sendLink} className="space-y-4" noValidate>
          <Field label="Address on your seat" required>
            {(id) => (
              <TextInput
                id={id}
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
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
            Send reset link
          </Button>
        </form>
      )}

      <p className="text-xs text-muted">
        Remembered it?{' '}
        <Link href="/login" className="text-gold-300 underline underline-offset-2">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
