'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { ApiError } from '../lib/api';
import { pushToast, updateToast } from '../lib/toast';

export interface RunOptions {
  /** Query prefixes to invalidate whether the call lands or not. */
  invalidate?: readonly (readonly string[])[];
  success?: string;
  /** Suppress the toast when the caller renders its own result state. */
  quiet?: boolean;
  pendingTitle?: string;
}

function toastId(): string {
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Every mutation in the console goes through here: one pending toast, one settled toast, and the
 * same cache invalidation whether the request lands or fails — so a failed write can never leave a
 * stale list on screen.
 */
export function useRunner() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, opts: RunOptions = {}): Promise<T | null> => {
      setPending(true);
      const id = toastId();
      if (!opts.quiet) {
        pushToast({ id, tone: 'neutral', title: opts.pendingTitle ?? 'Working', pending: true, ttlMs: 0 });
      }
      try {
        const result = await fn();
        for (const key of opts.invalidate ?? []) {
          void queryClient.invalidateQueries({ queryKey: key as string[] });
        }
        if (!opts.quiet) {
          updateToast(id, { tone: 'good', pending: false, title: 'Done', body: opts.success, ttlMs: 4000 });
        }
        return result;
      } catch (error) {
        for (const key of opts.invalidate ?? []) {
          void queryClient.invalidateQueries({ queryKey: key as string[] });
        }
        if ((error as Error)?.name === 'AbortError') return null;
        const message =
          error instanceof ApiError ? error.plain : ((error as Error)?.message ?? 'The request failed.');
        const patch = {
          tone: 'bad' as const,
          pending: false,
          title: 'Not applied',
          body: message,
          ref: error instanceof ApiError ? error.requestId || undefined : undefined,
          ttlMs: 8000,
        };
        if (opts.quiet) pushToast({ id: `${id}-err`, ...patch });
        else updateToast(id, patch);
        return null;
      } finally {
        setPending(false);
      }
    },
    [queryClient],
  );

  return { run, pending };
}
