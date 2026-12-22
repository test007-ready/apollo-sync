'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, LocateFixed } from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '../../../lib/api';
import { DotInspector, type InspectorDot } from '../../../components/dot-inspector';
import { PageHeader } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Select, TextInput } from '../../../components/ui/field';
import { agoEpoch, hostOf, num, truncate } from '../../../lib/format';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapSignal } from '../../../types/api';

const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const MAX_DOTS = 50;

type Dot = InspectorDot;

/** A dot is the map-facing slice of a signal, carrying just enough evidence for the inspector. */
function dotOf(item: MapSignal): Dot {
  return {
    id: item.signal_id,
    lat: item.lat,
    lng: item.lng,
    kind: (item.signal_type as Dot['kind']) ?? 'comment',
    label: item.name || item.company || 'signal',
    platform: item.platform,
    score: item.score,
    pin_code: item.pin_code,
    company: item.company,
    entity_id: item.entity_id,
    source_url: item.source_url,
    summary: item.extracted_summary || item.signal_text,
    captured_at: item.captured_at,
  };
}

export default function SignalMapPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ remove: () => void; flyTo: (opts: { center: [number, number]; zoom: number }) => void; addMarker: (dot: Dot) => void; clear: () => void } | null>(null);
  const [platform, setPlatform] = useState('');
  const [signalType, setSignalType] = useState('');
  const [hours, setHours] = useState(48);
  const [minScore, setMinScore] = useState('');
  const [live, setLive] = useState<Dot[]>([]);
  const [selected, setSelected] = useState<MapSignal | null>(null);
  const [pinned, setPinned] = useState<Dot | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const signals = useQuery({
    queryKey: ['map', 'signals', platform, signalType, hours, minScore],
    queryFn: () =>
      api.map.signals({
        platform: platform || undefined,
        signal_type: (signalType || undefined) as 'comment' | 'review' | 'hiring' | undefined,
        hours,
        min_score: minScore === '' ? undefined : Number(minScore),
        limit: 200,
      }),
    staleTime: 20_000,
  });

  const pins = useQuery({ queryKey: ['map', 'india'], queryFn: () => api.map.india({ limit: 500 }), staleTime: 60_000 });

  useEffect(() => {
    let cancelled = false;
    let map: { remove: () => void } | null = null;

    (async () => {
      const maplibre = (await import('maplibre-gl')).default;
      if (cancelled || !containerRef.current) return;
      const instance = new maplibre.Map({
        container: containerRef.current,
        style: STYLE,
        center: [78.96, 22.5],
        zoom: 4.2,
        attributionControl: { compact: true },
      });
      map = instance;
      const markers: import('maplibre-gl').Marker[] = [];

      mapRef.current = {
        remove: () => instance.remove(),
        flyTo: (opts) => instance.flyTo({ center: opts.center, zoom: opts.zoom, duration: 900 }),
        clear: () => {
          for (const marker of markers) marker.remove();
          markers.length = 0;
        },
        addMarker: (dot) => {
          const element = document.createElement('button');
          element.type = 'button';
          element.className = clsx('kk-live-dot', dot.kind === 'review' && 'kk-live-review', dot.kind === 'hiring' && 'kk-live-hiring');
          element.title = `${dot.label} · ${dot.platform}`;
          element.setAttribute('aria-label', `${dot.label} on ${dot.platform}`);
          element.onclick = () => {
            setSelected(null);
            setPinned(dot);
          };
          const marker = new maplibre.Marker({ element }).setLngLat([dot.lng, dot.lat]).addTo(instance);
          markers.push(marker);
          if (markers.length > MAX_DOTS) markers.shift()?.remove();
        },
      };
      instance.on('load', () => setMapReady(true));
    })().catch(() => setMapReady(false));

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  const dots = useMemo<Dot[]>(() => {
    const fromApi = (signals.data?.items ?? []).slice(0, MAX_DOTS).map(dotOf);
    return [...live, ...fromApi].slice(0, MAX_DOTS);
  }, [live, signals.data]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    mapRef.current.clear();
    for (const dot of dots) mapRef.current.addMarker(dot);
  }, [dots, mapReady]);

  useEffect(() => {
    const url = api.mapStreamUrl({
      platform: platform || undefined,
      signal_type: signalType || undefined,
      min_score: minScore === '' ? undefined : Number(minScore),
    });
    const source = new EventSource(url, { withCredentials: true });
    const onDot = (event: MessageEvent) => {
      try {
        const payload = JSON.parse(String(event.data)) as Record<string, unknown>;
        const lat = Number(payload.lat);
        const lng = Number(payload.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        setLive((current) =>
          [
            {
              id: String(payload.signal_id ?? `${lat}-${lng}-${Date.now()}`),
              lat,
              lng,
              kind: (payload.signal_type as Dot['kind']) ?? 'comment',
              label: String(payload.name ?? payload.signal_text ?? 'new signal'),
              platform: String(payload.platform ?? ''),
              score: Number.isFinite(Number(payload.score)) ? Number(payload.score) : undefined,
              pin_code: payload.pin_code == null ? undefined : String(payload.pin_code),
              company: payload.company == null ? undefined : String(payload.company),
              source_url: payload.source_url == null ? undefined : String(payload.source_url),
              summary: String(payload.extracted_summary ?? payload.signal_text ?? ''),
            },
            ...current,
          ].slice(0, MAX_DOTS),
        );
      } catch {
        // A non-JSON frame still proves the stream is alive.
      }
    };
    source.addEventListener('signal_dot', onDot as EventListener);
    return () => source.close();
  }, [minScore, platform, signalType]);

  const items = signals.data?.items ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Signal map"
        blurb="Live India radar. Every dot is a signal the collector captured for this workspace, placed by its PIN code."
        meta={
          <>
            <span className="kk-label">{num(signals.data?.total ?? items.length)} signals</span>
            <span className="kk-num text-2xs text-faint">last {hours} h</span>
            {pins.data ? <span className="kk-num text-2xs text-faint">{num(pins.data.pins.length)} districts</span> : null}
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            icon={<LocateFixed className="size-3.5" aria-hidden />}
            onClick={() => mapRef.current?.flyTo({ center: [78.96, 22.5], zoom: 4.2 })}
          >
            Reset view
          </Button>
        }
      />

      <section className="kk-panel flex flex-wrap items-end gap-3 p-3">
        <label className="w-40">
          <span className="kk-label">Platform</span>
          <Select className="mt-1" value={platform} onChange={(event) => setPlatform(event.target.value)}>
            <option value="">All platforms</option>
            <option value="google">Google</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="linkedin">LinkedIn</option>
            <option value="youtube">YouTube</option>
          </Select>
        </label>
        <label className="w-40">
          <span className="kk-label">Signal type</span>
          <Select className="mt-1" value={signalType} onChange={(event) => setSignalType(event.target.value)}>
            <option value="">All types</option>
            <option value="comment">Comment</option>
            <option value="review">Review</option>
            <option value="hiring">Hiring</option>
          </Select>
        </label>
        <label className="w-32">
          <span className="kk-label">Window (h)</span>
          <TextInput
            className="mt-1 kk-num"
            type="number"
            value={hours}
            onChange={(event) => setHours(Number(event.target.value) || 24)}
          />
        </label>
        <label className="w-32">
          <span className="kk-label">Min score</span>
          <TextInput className="mt-1 kk-num" type="number" value={minScore} onChange={(event) => setMinScore(event.target.value)} />
        </label>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="kk-panel relative overflow-hidden">
          <div ref={containerRef} className="h-[60vh] w-full" />
          {!mapReady ? (
            <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">
              Loading the base map…
            </p>
          ) : null}
          {pinned ? <DotInspector dot={pinned} onClose={() => setPinned(null)} /> : null}
          <div className="flex flex-wrap items-center gap-3 border-t kk-hairline px-3 py-2 text-2xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="kk-live-dot" aria-hidden /> comment
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="kk-live-dot kk-live-review" aria-hidden /> review
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="kk-live-dot kk-live-hiring" aria-hidden /> hiring
            </span>
            <span className="ml-auto kk-num">{dots.length} dots on screen (cap {MAX_DOTS})</span>
          </div>
        </section>

        <section className="kk-panel flex max-h-[60vh] flex-col overflow-hidden">
          <div className="border-b kk-hairline px-3 py-2">
            <h2 className="text-sm text-parchment">Signals in this window</h2>
            <p className="text-2xs text-muted">Click a row to fly there.</p>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-[var(--color-obsidian-800)] overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-3 py-8 text-center text-sm text-muted">
                No signals in this window yet. Widen it or run a poll.
              </li>
            ) : (
              items.map((item) => (
                <li key={item.signal_id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setPinned(null);
                      mapRef.current?.flyTo({ center: [item.lng, item.lat], zoom: 9 });
                    }}
                    className={clsx(
                      'w-full px-3 py-2.5 text-left transition-colors hover:bg-obsidian-850',
                      selected?.signal_id === item.signal_id && 'bg-obsidian-800',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <StatusPill value={item.platform} label={item.platform} />
                      <span className="kk-num text-2xs text-faint">{item.signal_type}</span>
                      <span className="kk-num ml-auto text-2xs text-faint">{agoEpoch(item.captured_at)}</span>
                    </div>
                    <p className="mt-1 truncate text-sm text-parchment">{item.name || item.company || 'Unnamed'}</p>
                    <p className="truncate text-2xs text-muted">{truncate(item.signal_text || item.extracted_summary || '', 90)}</p>
                  </button>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      {selected ? (
        <section className="kk-panel p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-md text-parchment">{selected.name || selected.company || 'Signal'}</h2>
              <p className="mt-0.5 text-2xs text-muted">
                {selected.platform} · {selected.signal_type} · {selected.pin_code ?? 'no PIN'} · score {num(selected.score)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selected.source_url ? (
                <a
                  href={selected.source_url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-2xs text-muted hover:text-gold-300"
                >
                  {hostOf(selected.source_url)}
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              ) : null}
              <Button size="xs" variant="ghost" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
          <p className="mt-3 max-w-prose text-sm text-parchment-dim">{selected.signal_text}</p>
          {selected.extracted_summary ? (
            <p className="mt-2 max-w-prose text-2xs text-muted">{selected.extracted_summary}</p>
          ) : null}
          <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="kk-label">Phone</dt>
              <dd className="kk-num text-sm text-parchment-dim">{selected.phone ?? '—'}</dd>
            </div>
            <div>
              <dt className="kk-label">Email</dt>
              <dd className="text-sm text-parchment-dim">{selected.email ?? '—'}</dd>
            </div>
            <div>
              <dt className="kk-label">Role</dt>
              <dd className="text-sm text-parchment-dim">{selected.entity_role}</dd>
            </div>
            <div>
              <dt className="kk-label">CRM</dt>
              <dd className="text-sm text-parchment-dim">{selected.crm_stage ?? '—'}</dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}
