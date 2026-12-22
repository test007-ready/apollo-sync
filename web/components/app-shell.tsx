'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  Building2,
  Command,
  GaugeCircle,
  KeyRound,
  LogOut,
  Map as MapIcon,
  Plug,
  Radio,
  RefreshCcwDot,
  ShieldAlert,
  ShieldCheck,
  Sigma,
  Swords,
  Tag,
  Users,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '../lib/api';
import { forgetImpersonatedOrg, recallImpersonatedOrg } from '../lib/impersonation';
import { useKalkiSse } from '../hooks/use-kalki-sse';
import { useHotkeys } from '../hooks/use-hotkeys';
import { usePermission, useSession } from '../hooks/use-permission';
import { CommandPalette } from './command-palette';
import { PerfPill } from './perf-pill';
import { StatusPill } from './status-pill';

const NAV = [
  { href: '/', label: 'Overview', icon: GaugeCircle, capability: 'org.read' as const },
  { href: '/leads', label: 'Leads', icon: Users, capability: 'lead.read' as const },
  { href: '/map', label: 'Signal map', icon: MapIcon, capability: 'map.read' as const },
  { href: '/signals', label: 'Signals and rules', icon: Radio, capability: 'signal.read' as const },
  { href: '/competitors', label: 'Competitors', icon: Swords, capability: 'lead.read' as const },
  { href: '/lists', label: 'Lists and views', icon: Tag, capability: 'lead.read' as const },
  { href: '/sessions', label: 'Collection sessions', icon: Sigma, capability: 'browser.control' as const },
  { href: '/crm-sync', label: 'CRM sync', icon: RefreshCcwDot, capability: 'crm.sync' as const },
  { href: '/taps', label: 'Approvals', icon: ShieldCheck, capability: 'tap.read' as const },
  { href: '/connect', label: 'Connect', icon: Plug, capability: 'org.read' as const },
  { href: '/settings', label: 'Settings', icon: KeyRound, capability: 'org.read' as const },
  { href: '/platform', label: 'Tenants', icon: Building2, capability: 'platform.admin' as const },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { can } = usePermission();
  const { me, brand, impersonating, signOut } = useSession();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { state } = useKalkiSse({ enabled: true });

  const health = useQuery({ queryKey: ['ops', 'health'], queryFn: () => api.ops.health(), staleTime: 30_000 });
  const waiting = useQuery({
    queryKey: ['taps', 'pending-count'],
    queryFn: async () => (await api.taps.list(100)).filter((tap) => tap.status === 'pending').length,
    refetchInterval: 30_000,
    enabled: can('tap.read'),
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const items = NAV.filter((item) => can(item.capability));

  // Number keys walk the rail the seat can actually see, so the shortcut never lands on a refused page.
  useHotkeys(
    Object.fromEntries(
      items.slice(0, 9).map((item, index) => [
        String(index + 1),
        () => {
          if (pathname !== item.href) router.push(item.href);
        },
      ]),
    ),
  );

  const leaveClientView = async () => {
    const orgId = recallImpersonatedOrg();
    forgetImpersonatedOrg();
    // Abandoning revokes the parent session too, so the only honest landing is the sign-in page.
    if (orgId) await api.platform.abandonImpersonation(orgId).catch(() => null);
    router.replace('/login');
  };

  return (
    <div className="kk-grain flex min-h-dvh flex-col">
      {impersonating ? (
        <div
          role="region"
          aria-label="You are viewing a client workspace"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gold-500/60 bg-gold-500/12 px-4 py-2"
        >
          <ShieldAlert className="size-4 shrink-0 text-gold-300" aria-hidden />
          <p className="text-sm text-parchment">
            Client view — inside{' '}
            <span className="text-gold-300">{impersonating.org_name ?? impersonating.org8 ?? 'this workspace'}</span>{' '}
            as {impersonating.role ?? 'a client seat'}.
          </p>
          <p className="text-2xs text-parchment-dim">
            Every write is recorded against your account and shares its request id with the client audit trail.
          </p>
          <button
            type="button"
            onClick={() => void leaveClientView()}
            className="ml-auto rounded-full border border-gold-600/60 px-2.5 py-1 text-2xs text-gold-300 transition-colors hover:bg-gold-500/15"
          >
            End client view
          </button>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-3 border-b kk-hairline bg-obsidian-950/85 px-3 backdrop-blur">
        <Link href="/" className="flex items-center gap-2">
          <span
            aria-hidden
            className="grid size-6 place-items-center rounded-[var(--radius-xs)] border text-2xs font-semibold"
            style={{
              borderColor: brand?.accent ?? 'var(--color-gold-600)',
              color: brand?.accent ?? 'var(--color-gold-500)',
            }}
          >
            {brand?.logo_data_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logo_data_url} alt="" className="size-full rounded-[2px] object-contain" />
            ) : (
              'A'
            )}
          </span>
          <span className="kk-wordmark hidden text-2xs text-parchment sm:inline">ASTRADESK</span>
        </Link>

        <span aria-hidden className="hidden h-4 w-px bg-obsidian-700 sm:block" />
        <p className="min-w-0 truncate text-sm text-parchment-dim">
          {brand?.name ?? me?.org_name ?? 'No workspace bound'}
          <span className="kk-num ml-2 hidden text-2xs text-faint md:inline">{me?.org8 ?? ''}</span>
        </p>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden items-center gap-2 rounded-[var(--radius-md)] border kk-hairline bg-obsidian-900 px-2.5 py-1 text-2xs text-muted hover:text-parchment sm:inline-flex"
          >
            <Command className="size-3" aria-hidden />
            Search and run
            <kbd className="kk-num rounded border kk-hairline px-1 text-2xs text-faint">⌘K</kbd>
          </button>

          <PerfPill className="hidden sm:inline-flex" />

          <span
            title={`Live stream: ${state}`}
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs',
              state === 'open'
                ? 'border-verdict-yes/40 bg-verdict-yes/10 text-verdict-yes'
                : state === 'off'
                  ? 'border-obsidian-700 text-faint'
                  : 'border-verdict-warn/40 bg-verdict-warn/10 text-verdict-warn',
            )}
          >
            <span aria-hidden className="size-1.5 rounded-full bg-current" />
            {state === 'open' ? 'live' : state}
          </span>

          {health.data ? <StatusPill value={health.data.state} /> : null}

          <span className="hidden max-w-[14rem] truncate text-2xs text-muted lg:inline">{me?.email}</span>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border kk-hairline px-2 py-1 text-2xs text-muted hover:text-parchment"
          >
            <LogOut className="size-3" aria-hidden />
            Sign out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Workspace"
          className="hidden w-14 shrink-0 flex-col items-center gap-1 border-r kk-hairline bg-obsidian-950/60 py-3 md:flex"
        >
          {items.map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'relative grid size-9 place-items-center rounded-[var(--radius-md)] transition-colors',
                  active
                    ? 'bg-obsidian-800 text-gold-300 shadow-[inset_2px_0_0_0_var(--color-gold-500)]'
                    : 'text-muted hover:bg-obsidian-850 hover:text-parchment',
                )}
              >
                <item.icon className="size-4" aria-hidden />
                {item.href === '/taps' && (waiting.data ?? 0) > 0 ? (
                  <span className="kk-num absolute -right-1 -top-1 rounded-full border border-gold-600/60 bg-gold-500/20 px-1 text-[10px] text-gold-300">
                    {waiting.data}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <main id="kalki-main" className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[100rem] px-4 py-5 pb-24 md:px-6">{children}</div>
        </main>
      </div>

      <nav
        aria-label="Workspace"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-1 overflow-x-auto border-t kk-hairline bg-obsidian-950/95 px-2 py-1.5 md:hidden"
      >
        {items.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'flex min-w-[3.5rem] flex-col items-center gap-0.5 rounded-[var(--radius-sm)] px-2 py-1 text-[10px]',
                active ? 'text-gold-300' : 'text-muted',
              )}
            >
              <item.icon className="size-4" aria-hidden />
              {item.label.split(' ')[0]}
            </Link>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onNavigate={(href) => router.push(href)} />
    </div>
  );
}
