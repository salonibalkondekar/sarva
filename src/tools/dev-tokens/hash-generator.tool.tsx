import { useEffect, useState } from 'react';
import TextTool, { CopyBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { PickGrid } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { formatBytes } from '../../lib/format.ts';
import { bytesOf, digest, HASHES, ready, sameDigest, show, type HashAlgo, type Out } from '../../lib/dev/hash.ts';

const MAX_FILE = 256 * 1024 * 1024;
interface S {
  as: 'text' | 'hex' | 'base64';
  out: Out;
  all: boolean;
  key: string;
  compare: string;
  lines: boolean;
  lineAlgo: string;
  file: { name: string; bytes: Uint8Array } | null;
  tooBig: string;
}

const label = (a: HashAlgo, keyed: boolean) => (keyed && a.keyed ? `HMAC-${a.name}` : a.name);

function Table({ data, s, set, loaded }: { data: Uint8Array; s: S; set: (p: Partial<S>) => void; loaded: boolean }) {
  const key = s.key ? new TextEncoder().encode(s.key) : undefined;
  const algos = HASHES.filter((a) => (s.all || a.family === 'Common') && (!key || a.keyed) && (loaded || !a.id.startsWith('xxh')));
  const rows = algos.map((a) => ({ a, d: digest(a, data, key) }));
  const hit = s.compare.trim() ? rows.find((r) => sameDigest(s.compare, r.d)) : undefined;
  return (
    <>
      <label className="card flex flex-col gap-1.5 p-3 text-[13px] font-medium text-ink2">
        Compare with
        <input className="field font-mono text-[13px]" value={s.compare} spellCheck={false} placeholder="Paste a hash you were given to check it" onChange={(e) => set({ compare: e.target.value })} />
        {s.compare.trim() && (
          <span className={`text-[13px] font-semibold ${hit ? 'text-accent-strong' : 'text-danger'}`} data-compare={hit ? 'match' : 'none'}>
            {hit ? `Matches the ${label(hit.a, !!key)} hash.` : `Matches none of the ${rows.length} hashes shown${s.all ? '' : ' (try Show all)'}.`}
          </span>
        )}
      </label>
      <section className="card overflow-hidden">
        <table className="w-full border-collapse text-[13px]" aria-label="Hashes">
          <tbody>
            {rows.map(({ a, d }) => {
              const v = show(d, s.out);
              return (
                <tr key={a.id} className={`border-b border-line last:border-b-0 ${hit?.a === a ? 'bg-accent-soft' : ''}`} data-hash={a.id}>
                  <th scope="row" className="w-36 px-3.5 py-2 text-left align-top font-medium whitespace-nowrap text-ink2">
                    {label(a, !!key)}
                    {a.weak && <span className="ml-1.5 rounded bg-surface2 px-1 py-px text-[10.5px] font-medium text-muted" title="Fine for checksums; not for passwords or signatures">weak</span>}
                  </th>
                  <td className="px-2 py-2 font-mono break-all text-ink" data-v>{v}</td>
                  <td className="w-16 px-2 py-1 text-right align-top">
                    <CopyBtn small label="Copy" text={() => v} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}

function EachLine({ text, s, loaded }: { text: string; s: S; loaded: boolean }) {
  const a = HASHES.find((h) => h.id === s.lineAlgo) ?? HASHES[2];
  if (a.id.startsWith('xxh') && !loaded) return null;
  const key = s.key && a.keyed ? new TextEncoder().encode(s.key) : undefined;
  const lines = text.split(/\r?\n/).filter((l) => l !== '');
  const out = lines.map((l) => `${show(digest(a, new TextEncoder().encode(l), key), s.out)}  ${l}`).join('\n');
  return (
    <section className="card flex flex-col overflow-hidden">
      <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
        <span className="text-[13px] font-semibold">{label(a, !!key)} of each line</span>
        <span className="text-xs text-muted">{lines.length.toLocaleString()} lines</span>
        <span className="ml-auto">
          <CopyBtn small text={() => out} />
        </span>
      </div>
      <pre className="m-0 max-h-[420px] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre" data-lines>
        {out}
      </pre>
    </section>
  );
}

export default function HashGenerator() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    ready().then(() => setLoaded(true));
  }, []);
  return (
    <TextTool<S>
      layout="below"
      placeholder="Type or paste text to hash, or drop a file…"
      openLabel="Open file"
      initial={{ as: 'text', out: 'hex', all: false, key: '', compare: '', lines: false, lineAlgo: 'sha256', file: null, tooBig: '' }}
      onFiles={async (files, set) => {
        const f = files[0];
        if (!f) return;
        if (f.size > MAX_FILE) return set({ tooBig: f.name, file: null });
        set({ file: { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, tooBig: '', lines: false });
      }}
      top={({ s, set }) =>
        s.file ? (
          <p className="m-0 flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-[13px] text-ink" data-file-note>
            Hashing the file {s.file.name} ({formatBytes(s.file.bytes.length)}), not the text box.
            <button type="button" className="ml-auto font-medium text-accent-strong underline" onClick={() => set({ file: null })}>
              Use the text instead
            </button>
          </p>
        ) : s.tooBig ? (
          <p role="alert" className="m-0 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-ink">
            {s.tooBig} is over 256 MB. <a className="font-medium text-accent-strong underline" href={`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}tools/file-hash/`}>File Hash</a> reads big files in pieces.
          </p>
        ) : null
      }
      view={({ deferred, s, set }) => {
        if (s.lines && !s.file) return <EachLine text={deferred} s={s} loaded={loaded} />;
        let data: Uint8Array;
        try {
          data = s.file ? s.file.bytes : bytesOf(deferred, s.as);
        } catch (e) {
          return <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{(e as Error).message}</p>;
        }
        return <Table data={data} s={s} set={set} loaded={loaded} />;
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Show" name="h-all" value={s.all ? 'all' : 'common'} onChange={(v) => set({ all: v === 'all' })} options={[{ value: 'common', label: 'Common' }, { value: 'all', label: `All ${HASHES.length}` }]} />
          <Segmented label="Write as" name="h-out" columns={2} value={s.out} onChange={(out) => set({ out })} options={[{ value: 'hex', label: 'hex' }, { value: 'HEX', label: 'HEX' }, { value: 'base64', label: 'Base64' }, { value: 'base64url', label: 'Base64url' }]} />
          {!s.file && <Segmented label="Read the text as" name="h-as" value={s.as} onChange={(as) => set({ as, lines: as === 'text' ? s.lines : false })} options={[{ value: 'text', label: 'Text' }, { value: 'hex', label: 'Hex' }, { value: 'base64', label: 'Base64' }]} />}
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            HMAC key
            <input className="field font-mono" value={s.key} spellCheck={false} placeholder="Leave empty for plain hashes" onChange={(e) => set({ key: e.target.value })} />
          </label>
          {!s.file && s.as === 'text' && <Check label="Hash each line" checked={s.lines} onChange={(lines) => set({ lines })} />}
          {s.lines && !s.file && <PickGrid label="With" columns={2} value={s.lineAlgo} onChange={(lineAlgo) => set({ lineAlgo })} options={HASHES.filter((a) => !s.key || a.keyed).map((a) => ({ value: a.id, label: a.name }))} />}
        </>
      )}
    />
  );
}
