'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../../../lib/api';
import { Button } from '../../../components/ui/button';

export default function VerifyPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Opening the verification screen.</p>}>
      <VerifyFlow />
    </Suspense>
  );
}

function VerifyFlow() {
  const params = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'failed'>(token ? 'working' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api.auth
      .verifyEmail({ token })
      .then(() => setState('done'))
      .catch((err) => {
        setState('failed');
        setError(err instanceof ApiError ? err.plain : 'That link was not accepted.');
      });
  }, [token]);

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <p className="kk-label">Email confirmation</p>
        <h1 className="kk-display text-2xl text-parchment">
          {token ? 'Confirming your address' : 'Check your email'}
        </h1>
        <p className="text-sm text-muted">
          {token
            ? 'The link is single-use and confirms the address on your seat.'
            : 'We sent a confirmation link to the address on your seat. Open it on this device.'}
        </p>
      </header>

      {state === 'working' ? <p className="text-sm text-muted">Confirming…</p> : null}
      {state === 'done' ? (
        <p role="status" className="text-sm text-verdict-yes">
          Confirmed. You can sign in now.
        </p>
      ) : null}
      {state === 'failed' ? (
        <p role="alert" className="text-sm text-verdict-no">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Link href="/login">
          <Button variant="primary" size="md">
            Go to sign in
          </Button>
        </Link>
        <Link href="/request-access" className="text-sm text-muted underline underline-offset-2 hover:text-parchment">
          Request access again
        </Link>
      </div>
    </div>
  );
}
