import { useEffect, useState } from 'react';
import { formatBytes } from '../lib/format.ts';

const CAPABILITIES: { name: string; use: string; test: () => boolean }[] = [
  { name: 'Background threads (Web Workers)', use: 'heavy work without freezing the page', test: () => typeof Worker !== 'undefined' },
  { name: 'WebAssembly', use: 'fast engines for PDF, Office and media files', test: () => typeof WebAssembly === 'object' },
  { name: 'Image decoding (createImageBitmap)', use: 'reading photos quickly', test: () => typeof createImageBitmap === 'function' },
  { name: 'OffscreenCanvas', use: 'image work in a background thread', test: () => typeof OffscreenCanvas !== 'undefined' },
  { name: 'Local storage (IndexedDB)', use: 'favourites and passing files between pages', test: () => typeof indexedDB !== 'undefined' },
  { name: 'Video encoding (WebCodecs)', use: 'fast video and audio conversion', test: () => typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder === 'function' },
  { name: 'GPU compute (WebGPU)', use: 'AI tools such as background removal', test: () => 'gpu' in navigator },
  { name: 'Save to a chosen folder', use: 'saving many files at once', test: () => 'showDirectoryPicker' in window },
];

export default function PrivacyTools({ part }: { part: 'storage' | 'capabilities' }) {
  return part === 'storage' ? <Storage /> : <Capabilities />;
}

function Storage() {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [done, setDone] = useState(false);

  async function measure() {
    const est = await navigator.storage?.estimate?.();
    if (est) setUsage({ used: est.usage ?? 0, quota: est.quota ?? 0 });
  }
  useEffect(() => {
    measure();
  }, []);

  async function erase() {
    if (!window.confirm('Erase everything Sarva has stored in this browser? Your theme, favourites, recent tools and saved tool settings will be reset.')) return;
    const ours = (k: string) => k.startsWith('sarva-') || k.startsWith('sarva:');
    for (const store of [localStorage, sessionStorage]) Object.keys(store).filter(ours).forEach((k) => store.removeItem(k));
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('sarva');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
    if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
    setDone(true);
    measure();
  }

  return (
    <div className="card mt-1 flex flex-wrap items-center gap-4 p-5">
      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
        <p className="m-0 text-sm font-semibold">
          {usage ? `${formatBytes(usage.used)} used` : 'Checking…'}
          {usage && usage.quota > 0 && <span className="font-normal text-muted"> of about {formatBytes(usage.quota)} available</span>}
        </p>
        <p className="m-0 text-[13px] text-muted">{done ? 'Erased. Sarva has nothing stored in this browser now.' : 'Stored in this browser only. Never synced or sent anywhere.'}</p>
      </div>
      <button type="button" className="btn border border-danger bg-transparent text-danger hover:bg-danger-soft" onClick={erase}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
        Erase local data
      </button>
    </div>
  );
}

function Capabilities() {
  const [results, setResults] = useState<boolean[] | null>(null);
  useEffect(() => setResults(CAPABILITIES.map((c) => { try { return c.test(); } catch { return false; } })), []);
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {CAPABILITIES.map((c, i) => {
        const ok = results?.[i];
        return (
          <li key={c.name} className="flex items-start gap-3 text-[15px]">
            <span
              className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-md ${ok === undefined ? 'bg-surface2' : ok ? 'bg-accent text-on-accent' : 'bg-surface2 text-muted'}`}
              aria-hidden="true"
            >
              {ok !== undefined && (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d={ok ? 'M5 12l5 5 9-10' : 'M6 6l12 12M18 6L6 18'} />
                </svg>
              )}
            </span>
            <span className="text-ink2">
              <strong className="font-semibold text-ink">{c.name}</strong> · {c.use}
              <span className="sr-only">{ok === undefined ? '' : ok ? ': supported' : ': not supported'}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
