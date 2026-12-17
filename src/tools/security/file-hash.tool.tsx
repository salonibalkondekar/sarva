import { useEffect, useMemo, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { CopyBtn, saveText } from '../../ui/text/kit.tsx';
import { AddFileButtons, FilesDrop, useFileList } from '../../ui/files/FileList.tsx';
import { fmtSize } from '../../ui/files/charts.tsx';
import { ALGO_LABEL, hashBlob, type Algo } from '../../lib/files/hash.ts';

const ORDER: Algo[] = ['crc32', 'md5', 'sha1', 'sha256', 'sha384', 'sha512', 'sha3_256', 'blake2b', 'blake3'];
// Names used in checksum lists ("SHA256 (file) = …") and their files (.sha256, .md5 …).
const TAG: Record<Algo, string> = { crc32: 'CRC32', md5: 'MD5', sha1: 'SHA1', sha256: 'SHA256', sha384: 'SHA384', sha512: 'SHA512', sha3_256: 'SHA3-256', blake2b: 'BLAKE2b', blake3: 'BLAKE3' };

type Sums = Partial<Record<Algo, string>>;

interface Listed {
  name: string;
  algo: Algo;
  sum: string;
}

/** Reads a checksum list: "hash  name", "hash *name", "SHA256 (name) = hash" or a .sfv file ("name crc"). */
export function parseList(text: string, fileName = ''): Listed[] {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  const byLen = (h: string): Algo | null => {
    const n = h.length;
    if (n === 8) return 'crc32';
    if (n === 32) return 'md5';
    if (n === 40) return 'sha1';
    if (n === 64) return /sha3/.test(fileName.toLowerCase()) ? 'sha3_256' : ext === 'b3' || /blake3/i.test(fileName) ? 'blake3' : 'sha256';
    if (n === 96) return 'sha384';
    if (n === 128) return ext === 'b2' || /blake2/i.test(fileName) ? 'blake2b' : 'sha512';
    return null;
  };
  const tagAlgo = (t: string): Algo | null => {
    const k = t.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const map: Record<string, Algo> = { MD5: 'md5', SHA1: 'sha1', SHA256: 'sha256', SHA384: 'sha384', SHA512: 'sha512', SHA3256: 'sha3_256', BLAKE2B: 'blake2b', BLAKE2B512: 'blake2b', BLAKE3: 'blake3', CRC32: 'crc32' };
    return map[k] ?? null;
  };
  const out: Listed[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    let m = line.match(/^([A-Za-z0-9-]+) ?\((.+)\) ?= ?([0-9a-fA-F]+)$/);
    if (m) {
      const algo = tagAlgo(m[1]);
      if (algo) out.push({ name: m[2], algo, sum: m[3].toLowerCase() });
      continue;
    }
    m = line.match(/^\\?([0-9a-fA-F]{8,128})\s+[ *]?(.+)$/);
    if (m) {
      const algo = byLen(m[1]);
      if (algo) out.push({ name: m[2].trim(), algo, sum: m[1].toLowerCase() });
      continue;
    }
    m = line.match(/^(.+?)\s+([0-9a-fA-F]{8})$/);
    if (m && ext === 'sfv') out.push({ name: m[1], algo: 'crc32', sum: m[2].toLowerCase() });
  }
  return out;
}

const base = (p: string) => p.split('/').pop()!;

export default function FileHash() {
  const list = useFileList();
  const [algos, setAlgos] = useState<Algo[]>(['sha256', 'md5']);
  const [sums, setSums] = useState<Record<number, Sums>>({});
  const [working, setWorking] = useState<{ name: string; p: number } | null>(null);
  const [check, setCheck] = useState('');
  const [listed, setListed] = useState<{ name: string; rows: Listed[] } | null>(null);
  const listRef = useRef<HTMLInputElement>(null);

  // Everything the list needs must be worked out too.
  const need = useMemo(() => [...new Set([...algos, ...(listed?.rows.map((r) => r.algo) ?? [])])], [algos, listed]);

  useEffect(() => {
    const signal = { cancelled: false };
    (async () => {
      for (const it of list.items) {
        const have = sums[it.id] ?? {};
        const missing = need.filter((a) => !have[a]);
        if (!missing.length) continue;
        setWorking({ name: it.path, p: 0 });
        try {
          const r = await hashBlob(it.file, missing, (p) => !signal.cancelled && setWorking({ name: it.path, p }), signal);
          if (signal.cancelled) return;
          setSums((m) => ({ ...m, [it.id]: { ...m[it.id], ...r } }));
        } catch {
          return;
        }
      }
      if (!signal.cancelled) setWorking(null);
    })();
    return () => {
      signal.cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.items, need]);

  const want = (check.match(/\b[0-9a-fA-F]{8,128}\b/)?.[0] ?? '').toLowerCase();
  const hits = want ? list.items.flatMap((it) => Object.entries(sums[it.id] ?? {}).filter(([, v]) => v === want).map(([a]) => ({ it, a: a as Algo }))) : [];

  // Checking against a list: match by file name (or path).
  const verdicts = useMemo(() => {
    if (!listed) return null;
    const byName = new Map<string, Listed[]>();
    for (const r of listed.rows) {
      const k = r.name.replace(/^\.\//, '');
      byName.set(k, [...(byName.get(k) ?? []), r]);
      byName.set(base(k), [...(byName.get(base(k)) ?? []), r]);
    }
    const per = new Map<number, 'ok' | 'bad' | 'none' | 'wait'>();
    const used = new Set<Listed>();
    for (const it of list.items) {
      const rows = byName.get(it.path) ?? byName.get(base(it.path));
      if (!rows) {
        per.set(it.id, 'none');
        continue;
      }
      rows.forEach((r) => used.add(r));
      const s = sums[it.id] ?? {};
      if (rows.some((r) => !s[r.algo])) per.set(it.id, 'wait');
      else per.set(it.id, rows.every((r) => s[r.algo] === r.sum) ? 'ok' : 'bad');
    }
    const missing = [...new Set(listed.rows.filter((r) => !used.has(r)).map((r) => r.name))];
    return { per, missing };
  }, [listed, list.items, sums]);

  const shown = ORDER.filter((a) => need.includes(a));
  const tagged = () =>
    list.items
      .flatMap((it) => shown.filter((a) => sums[it.id]?.[a]).map((a) => `${TAG[a]} (${it.path}) = ${sums[it.id]![a]}`))
      .join('\n') + '\n';
  const csv = () => [['file', 'bytes', ...shown.map((a) => ALGO_LABEL[a])].join(','), ...list.items.map((it) => [`"${it.path.replace(/"/g, '""')}"`, it.file.size, ...shown.map((a) => sums[it.id]?.[a] ?? '')].join(','))].join('\n') + '\n';
  const done = list.items.length > 0 && !working;

  if (!list.items.length) {
    return (
      <ToolLayout mainLabel="Files" onFiles={list.add}>
        <FilesDrop title="Drop files to fingerprint" hint="Any size: files are read in pieces, never uploaded" onFiles={list.add} />
      </ToolLayout>
    );
  }

  const counts = verdicts ? { ok: [...verdicts.per.values()].filter((v) => v === 'ok').length, bad: [...verdicts.per.values()].filter((v) => v === 'bad').length } : null;

  return (
    <ToolLayout
      mainLabel="Files"
      onFiles={list.add}
      wide
      actions={
        <>
          <AddFileButtons onFiles={list.add} />
          <button type="button" className="btn btn-primary" disabled={!done} onClick={() => saveText(tagged(), 'CHECKSUMS.txt')}>
            <Icon d={icons.download} />
            Save checksums
          </button>
        </>
      }
      panelTitle="Fingerprints"
      panel={
        <>
          <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Work out</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {ORDER.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={algos.includes(a)}
                  className={`h-9 rounded-lg border px-1 text-[12px] font-medium whitespace-nowrap ${algos.includes(a) ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-muted'}`}
                  onClick={() => setAlgos((x) => (x.includes(a) ? (x.length > 1 ? x.filter((y) => y !== a) : x) : [...x, a]))}
                >
                  {ALGO_LABEL[a]}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Check a checksum
            <input className="field font-mono text-[12px]" value={check} placeholder="Paste the one the website gives" spellCheck={false} onChange={(e) => setCheck(e.target.value)} />
          </label>
          {want && (
            <p className={`m-0 rounded-lg p-2.5 text-[13px] font-medium ${hits.length ? 'bg-accent-soft text-accent-strong' : working ? 'bg-surface2 text-ink2' : 'bg-danger-soft text-danger'}`} data-check>
              {hits.length ? `Matches the ${ALGO_LABEL[hits[0].a]} of ${hits[0].it.path}` : working ? 'Still working…' : 'No file here has this checksum.'}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink2">Check against a list</span>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => listRef.current?.click()}>
                Load list…
              </button>
              {listed && (
                <>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">{listed.name} · {listed.rows.length} entries</span>
                  <button type="button" className="icon-quiet h-7 w-7" aria-label="Remove list" onClick={() => setListed(null)}>
                    <Icon d={icons.x} size={14} />
                  </button>
                </>
              )}
            </div>
            <input
              ref={listRef}
              type="file"
              className="sr-only"
              aria-label="Checksum list"
              accept=".txt,.sha256,.sha1,.md5,.sha512,.sha384,.sfv,.b3,.b2,.sum,.sums,text/plain"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) setListed({ name: f.name, rows: parseList(await f.slice(0, 20_000_000).text(), f.name) });
              }}
            />
            {listed && !listed.rows.length && <p className="m-0 text-xs text-danger">No checksums found in that file.</p>}
            {counts && listed?.rows.length ? (
              <p className={`m-0 rounded-lg p-2.5 text-[13px] font-medium ${counts.bad ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-accent-strong'}`} data-list-verdict>
                {counts.ok} match{counts.ok === 1 ? '' : 'es'}
                {counts.bad ? `, ${counts.bad} different` : ''}
                {verdicts!.missing.length ? `, ${verdicts!.missing.length} listed but not added` : ''}
              </p>
            ) : null}
          </div>
          <button type="button" className="btn btn-ghost h-8 self-start px-2.5 text-xs" disabled={!done} onClick={() => saveText(csv(), 'checksums.csv', 'text/csv')}>
            Save table
          </button>
          {working && (
            <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-ink2">
              <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
              <span className="min-w-0 truncate">Reading {base(working.name)} · {Math.round(working.p * 100)}%</span>
            </p>
          )}
        </>
      }
    >
      <div className="card flex min-h-0 flex-col overflow-hidden">
        <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
          <span className="text-[13px] font-semibold">{list.items.length} file{list.items.length === 1 ? '' : 's'} · {fmtSize(list.items.reduce((a, x) => a + x.file.size, 0))}</span>
          <button type="button" className="icon-quiet ml-auto h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => { list.clear(); setSums({}); }}>
            <Icon d={icons.x} size={14} />
            Clear
          </button>
        </div>
        <div className="max-h-[calc(100vh-200px)] overflow-auto" data-results>
          {list.items.map((it) => {
            const v = verdicts?.per.get(it.id);
            return (
              <section key={it.id} className="border-b border-line px-3 py-2.5 last:border-b-0" data-file={it.path}>
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{it.path}</span>
                  {v && v !== 'wait' && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${v === 'ok' ? 'bg-accent-soft text-accent-strong' : v === 'bad' ? 'bg-danger-soft text-danger' : 'bg-surface2 text-muted'}`} data-verdict={v}>
                      {v === 'ok' ? 'Matches list' : v === 'bad' ? 'Different from list' : 'Not in list'}
                    </span>
                  )}
                  <span className="flex-none tabular-nums text-xs text-muted">{fmtSize(it.file.size)}</span>
                  <button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${it.path}`} onClick={() => list.remove(new Set([it.id]))}>
                    <Icon d={icons.x} size={14} />
                  </button>
                </div>
                {shown.map((a) => {
                  const h = sums[it.id]?.[a];
                  const hit = !!want && h === want;
                  return (
                    <div key={a} className={`flex items-center gap-3 rounded-md px-1.5 py-0.5 ${hit ? 'bg-accent-soft' : ''}`} data-sum={a}>
                      <span className="w-24 flex-none text-xs font-medium text-muted">{ALGO_LABEL[a]}</span>
                      <code className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink" data-hex>{h ?? '…'}</code>
                      {h && <CopyBtn small label="Copy" text={() => h} />}
                    </div>
                  );
                })}
              </section>
            );
          })}
          {verdicts?.missing.length ? (
            <section className="px-3 py-2.5 text-xs text-muted" data-missing>
              Listed but not added: {verdicts.missing.slice(0, 20).join(', ')}
              {verdicts.missing.length > 20 ? ` and ${verdicts.missing.length - 20} more` : ''}
            </section>
          ) : null}
        </div>
      </div>
    </ToolLayout>
  );
}
