import TextTool from '../../ui/text/kit.tsx';
import { PickGrid } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { parseCurl, TARGETS, toCode, type Target } from '../../lib/dev/http.ts';
import { fromReq } from './common.tsx';

interface S {
  target: Target;
  multiline: boolean;
  awaitStyle: boolean;
}

const SAMPLE = `curl 'https://api.example.com/v1/orders?status=open' \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  -H 'Content-Type: application/json' \\
  --data-raw '{"item":"lamp","qty":2}'`;

function convert(t: string, s: S) {
  if (!t.trim()) return { text: '' };
  try {
    const p = parseCurl(t);
    return { text: toCode(p.req, s.target, { multiline: s.multiline, long: false, awaitStyle: s.awaitStyle }), info: p.notes.length ? `${p.notes.length} note${p.notes.length > 1 ? 's' : ''} below` : `${p.req.method} ${new URL(p.req.url).host}`, notes: p.notes, req: p.req };
  } catch (e) {
    return { text: '', error: (e as Error).message };
  }
}

export default function CurlConverter() {
  return (
    <TextTool<S>
      mono
      initial={{ target: 'fetch', multiline: true, awaitStyle: true }}
      inputLabel="cURL command"
      resultLabel="Code"
      placeholder={SAMPLE}
      output={(t, s) => convert(t, s)}
      saveName={(s) => `request.${TARGETS.find((x) => x.value === s.target)!.ext}`}
      view={({ deferred, s }) => {
        const r = convert(deferred, s);
        if (!('notes' in r) || !r.req) return null;
        return (
          <div className="flex flex-col gap-2">
            {r.notes!.length > 0 && (
              <ul className="card m-0 flex list-none flex-col gap-1 p-3 text-[13px] text-ink2" data-notes>
                {r.notes!.map((n) => (
                  <li key={n}>• {n}</li>
                ))}
              </ul>
            )}
            <a
              className="self-start text-[13px] font-medium text-accent-strong underline"
              href={`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}tools/curl-generator/`}
              onClick={() => {
                try {
                  const { token: _t, pass: _p, ...safe } = { ...fromReq(r.req!) };
                  sessionStorage.setItem('sarva:request', JSON.stringify(safe));
                } catch {
                  /* fine */
                }
              }}
            >
              Edit it as a form
            </a>
          </div>
        );
      }}
      panel={({ s, set }) => (
        <>
          <PickGrid label="Write as" value={s.target} onChange={(target) => set({ target })} options={TARGETS.filter((x) => x.value !== 'curl').map((x) => ({ value: x.value, label: x.label }))} />
          {s.target === 'httpie' && <Check label="One option per line" checked={s.multiline} onChange={(multiline) => set({ multiline })} />}
          {(s.target === 'fetch' || s.target === 'axios') && <Check label="async / await" checked={s.awaitStyle} onChange={(awaitStyle) => set({ awaitStyle })} />}
        </>
      )}
    />
  );
}
