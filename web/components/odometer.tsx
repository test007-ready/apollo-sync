'use client';

import type { ComponentProps } from 'react';
import NumberFlow from '@number-flow/react';
import { clsx } from 'clsx';

/** Every headline number rolls to its new value instead of snapping — 380 ms, one easing. */
export function Odometer({
  value,
  className,
  format,
}: {
  value: number;
  className?: string;
  format?: ComponentProps<typeof NumberFlow>['format'];
}) {
  return (
    <NumberFlow
      value={Number.isFinite(value) ? value : 0}
      format={format}
      className={clsx('kk-num', className)}
      transformTiming={{ duration: 380, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' }}
    />
  );
}
