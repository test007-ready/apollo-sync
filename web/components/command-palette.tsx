'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { clsx } from 'clsx';
import { usePermission } from '../hooks/use-permission';

interface Command {
  id: string;
  label: string;
  hint: string;
  href: string;
  capability?: Parameters<ReturnType<typeof usePermission>['can']>[0];
}

const COMMANDS: Command[] = [
  { id: 'overview', label: 'Go to overview', hint: 'Workspace pulse', href: '/' },
  { id: 'leads', label: 'Go to leads', hint: 'Triage matrix', href: '/leads', capability: 'lead.read' },
  { id: 'map', label: 'Go to signal map', hint: 'Live India radar', href: '/map', capability: 'map.read' },
  { id: 'signals', label: 'Go to signals and rules', hint: 'Collection rules', href: '/signals', capability: 'signal.read' },
  { id: 'taps', label: 'Go to approvals', hint: 'Tap Law queue', href: '/taps', capability: 'tap.read' },
  { id: 'sessions', label: 'Go to collection sessions', hint: 'Browser fleet', href: '/sessions', capability: 'browser.control' },
  { id: 'crm', label: 'Go to CRM sync', hint: 'EspoCRM mirror', href: '/crm-sync', capability: 'crm.sync' },
  { id: 'connect', label: 'Go to connect', hint: 'One-click WhatsApp', href: '/connect', capability: 'org.read' },
  { id: 'settings', label: 'Go to settings', hint: 'Caps, brand, members, security', href: '/settings', capability: 'org.read' },
  { id: 'platform', label: 'Go to tenants', hint: 'Control plane', href: '/platform', capability: 'platform.admin' },
];

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onNavigate?: (href: string) => void;
}) {
  const router = useRouter();
  const { can } = usePermission();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo(
    () => COMMANDS.filter((command) => !command.capability || can(command.capability)),
    [can],
  );

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter(
      (command) => command.label.toLowerCase().includes(needle) || command.hint.toLowerCase().includes(needle),
    );
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setIndex((value) => (matches.length ? (value + 1) % matches.length : 0));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setIndex((value) => (matches.length ? (value - 1 + matches.length) % matches.length : 0));
      }
      if (event.key === 'Enter' && matches[index]) {
        event.preventDefault();
        go(matches[index].href);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, matches, index]);

  const go = (href: string) => {
    onOpenChange(false);
    if (onNavigate) onNavigate(href);
    else router.push(href);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-obsidian-950/75 px-4 pt-[12vh]"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="kk-panel w-full max-w-xl overflow-hidden border-obsidian-600"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b kk-hairline px-3">
          <Search className="size-4 text-muted" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(0);
            }}
            placeholder="Where to?"
            aria-label="Search commands"
            className="h-11 w-full bg-transparent text-sm text-parchment outline-none placeholder:text-faint"
          />
          <kbd className="kk-num rounded border kk-hairline px-1.5 py-0.5 text-2xs text-faint">esc</kbd>
        </div>

        <ul role="listbox" className="max-h-[50vh] overflow-y-auto p-1.5">
          {matches.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches that.</li>
          ) : (
            matches.map((command, position) => (
              <li key={command.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={position === index}
                  onMouseEnter={() => setIndex(position)}
                  onClick={() => go(command.href)}
                  className={clsx(
                    'flex w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm',
                    position === index ? 'bg-obsidian-800 text-parchment' : 'text-parchment-dim hover:bg-obsidian-850',
                  )}
                >
                  <span>{command.label}</span>
                  <span className="text-2xs text-faint">{command.hint}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
