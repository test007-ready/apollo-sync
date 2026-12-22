'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ApiError, api } from '../../../lib/api';
import { Button } from '../../../components/ui/button';
import { Field, TextArea, TextInput } from '../../../components/ui/field';

export default function RequestAccessPage() {
  const [orgName, setOrgName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.auth.requestAccess({
        email: email.trim(),
        org_name: orgName.trim(),
        display_name: displayName.trim(),
        password,
        note,
      });
      setMessage(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.plain : 'The request did not reach the gateway.');
    } finally {
      setBusy(false);
    }
  };

  if (message) {
    return (
      <div className="space-y-5">
        <header className="space-y-1.5">
          <p className="kk-label">Request received</p>
          <h1 className="kk-display text-2xl text-parchment">Waiting for an administrator</h1>
        </header>
        <p role="status" className="text-sm text-parchment-dim">
          {message}
        </p>
        <p className="text-xs text-muted">
          Approval provisions a separate database for your organisation. Nothing is created until a KALKI
          administrator taps approve.
        </p>
        <Link href="/login" className="text-sm text-gold-300 underline underline-offset-2">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <p className="kk-label">New workspace</p>
        <h1 className="kk-display text-2xl text-parchment">Request access</h1>
        <p className="text-sm text-muted">
          A KALKI administrator approves every request. You get an invite once your organisation is provisioned.
        </p>
      </header>

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Organisation" required>
          {(id) => (
            <TextInput
              id={id}
              value={orgName}
              onChange={(event) => setOrgName(event.target.value)}
              autoComplete="organization"
              required
            />
          )}
        </Field>
        <Field label="Your name" required hint="Shown in the audit trail.">
          {(id) => (
            <TextInput
              id={id}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              autoComplete="name"
              required
            />
          )}
        </Field>
        <Field label="Work email" required>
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
        <Field label="Password" required hint="Twelve characters or more.">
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
        <Field label="What will you use it for" hint="Optional. Two lines is enough.">
          {(id) => <TextArea id={id} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />}
        </Field>

        {error ? (
          <p role="alert" className="text-sm text-verdict-no">
            {error}
          </p>
        ) : null}

        <Button type="submit" variant="primary" size="md" className="w-full" pending={busy}>
          Send access request
        </Button>
      </form>

      <p className="text-xs text-muted">
        Already have a seat?{' '}
        <Link href="/login" className="text-gold-300 underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </div>
  );
}
