import { useCallback, useEffect, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { emptyReq, type Req } from '../../lib/dev/http.ts';

export interface Row {
  key: string;
  value: string;
  on: boolean;
}
export const blankRow = (): Row => ({ key: '', value: '', on: true });

/** Editable name/value rows with an always-empty row at the end to type into. */
export function RowsEditor({ rows, onChange, label, keyHint = 'Name', valueHint = 'Value', mono = true }: { rows: Row[]; onChange: (rows: Row[]) => void; label: string; keyHint?: string; valueHint?: string; mono?: boolean }) {
  const list = rows.length && rows[rows.length - 1].key === '' && rows[rows.length - 1].value === '' ? rows : [...rows, blankRow()];
  const put = (i: number, p: Partial<Row>) => {
    const next = list.map((r, j) => (j === i ? { ...r, ...p } : r));
    onChange(next.filter((r, j) => j === next.length - 1 || r.key !== '' || r.value !== ''));
  };
  const field = `field h-9 min-w-0 px-2.5 text-[13px] ${mono ? 'font-mono' : ''}`;
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={label} data-rows-editor={label}>
      {list.map((r, i) => {
        const last = i === list.length - 1;
        return (
          <div key={i} className="flex items-center gap-1.5" data-row-i={i}>
            <input type="checkbox" className={`h-4 w-4 flex-none accent-[var(--accent)] ${last ? 'invisible' : ''}`} checked={r.on} aria-label={`Use ${r.key || 'row'}`} onChange={(e) => put(i, { on: e.target.checked })} />
            <input className={`${field} w-[38%] flex-none`} value={r.key} placeholder={keyHint} aria-label={`${label} name ${i + 1}`} spellCheck={false} onChange={(e) => put(i, { key: e.target.value })} />
            <input className={`${field} flex-1`} value={r.value} placeholder={valueHint} aria-label={`${label} value ${i + 1}`} spellCheck={false} onChange={(e) => put(i, { value: e.target.value })} />
            <button type="button" className={`icon-quiet h-8 w-8 flex-none ${last ? 'invisible' : ''}`} aria-label={`Remove ${r.key || 'row'}`} onClick={() => onChange(list.filter((_, j) => j !== i && !(j === list.length - 1)))}>
              <Icon d={icons.x} size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ---- The request form shared by the HTTP client and the code generators

export type BodyKind = 'none' | 'json' | 'text' | 'form' | 'multipart';
export interface Form {
  method: string;
  url: string;
  headers: Row[];
  bodyKind: BodyKind;
  body: string;
  fields: Row[];
  auth: 'none' | 'bearer' | 'basic';
  token: string;
  user: string;
  pass: string;
  follow: boolean;
  insecure: boolean;
  timeout: string;
}

export const START: Form = {
  method: 'POST',
  url: 'https://api.example.com/v1/users',
  headers: [{ key: 'Accept', value: 'application/json', on: true }],
  bodyKind: 'json',
  body: '{\n  "name": "Asha Rao",\n  "email": "asha@example.com"\n}',
  fields: [],
  auth: 'bearer',
  token: '',
  user: '',
  pass: '',
  follow: true,
  insecure: false,
  timeout: '',
};

const KEY = 'sarva:request';
/** Kept for the tab's life so the request follows you between tools; tokens and passwords are never stored. */
export function useRequestForm(): [Form, (p: Partial<Form>) => void, () => void] {
  const [f, setF] = useState<Form>(START);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) setF({ ...START, ...JSON.parse(raw), token: '', pass: '' });
    } catch {
      /* defaults */
    }
  }, []);
  const set = useCallback((p: Partial<Form>) => {
    setF((prev) => {
      const next = { ...prev, ...p };
      try {
        const { token: _t, pass: _p, ...safe } = next;
        sessionStorage.setItem(KEY, JSON.stringify(safe));
      } catch {
        /* fine */
      }
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    setF(START);
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* fine */
    }
  }, []);
  return [f, set, reset];
}

const on = (rows: Row[]) => rows.filter((r) => r.on && r.key.trim());

export function toReq(f: Form): Req {
  const r = emptyReq();
  r.method = f.method;
  r.url = f.url.trim();
  r.headers = on(f.headers).map((h) => [h.key.trim(), h.value] as [string, string]);
  // A Content-Type that contradicts the chosen body (left over from an earlier request) gives way to the body.
  const ct = r.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
  const clash = (f.bodyKind === 'json' && !/json/i.test(ct)) || (f.bodyKind === 'form' && !/urlencoded/i.test(ct)) || (f.bodyKind === 'multipart' && !!ct) || (f.bodyKind === 'none' && !!ct);
  if (ct && clash) r.headers = r.headers.filter(([k]) => k.toLowerCase() !== 'content-type');
  const has = (n: string) => r.headers.some(([k]) => k.toLowerCase() === n);
  if (f.bodyKind === 'json' || f.bodyKind === 'text') {
    r.body = { kind: 'raw', text: f.body };
    if (!has('content-type')) r.headers.push(['Content-Type', f.bodyKind === 'json' ? 'application/json' : 'text/plain']);
  } else if (f.bodyKind === 'form') r.body = { kind: 'form', fields: on(f.fields).map((x) => [x.key, x.value]) };
  else if (f.bodyKind === 'multipart') r.body = { kind: 'multipart', parts: on(f.fields).map((x) => (x.value.startsWith('@') ? { name: x.key, value: '', file: x.value.slice(1) } : { name: x.key, value: x.value })) };
  if (f.auth === 'bearer') r.headers.push(['Authorization', `Bearer ${f.token || 'YOUR_TOKEN'}`]);
  if (f.auth === 'basic') r.auth = { user: f.user || 'user', pass: f.pass || 'password' };
  if (f.follow) r.follow = true;
  if (f.insecure) r.insecure = true;
  const t = Number(f.timeout);
  if (t > 0) r.timeout = t;
  return r;
}

export function fromReq(r: Req): Partial<Form> {
  const headers = r.headers.filter(([k, v]) => !(k.toLowerCase() === 'authorization' && /^bearer /i.test(v)));
  const bearer = r.headers.find(([k, v]) => k.toLowerCase() === 'authorization' && /^bearer /i.test(v));
  const ct = r.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
  const raw = r.body.kind === 'raw' ? r.body.text : '';
  return {
    method: r.method,
    url: r.url,
    headers: headers.map(([key, value]) => ({ key, value, on: true })),
    bodyKind: r.body.kind === 'none' ? 'none' : r.body.kind === 'form' ? 'form' : r.body.kind === 'multipart' ? 'multipart' : /json/i.test(ct) ? 'json' : 'text',
    body: raw,
    fields: r.body.kind === 'form' ? r.body.fields.map(([key, value]) => ({ key, value, on: true })) : r.body.kind === 'multipart' ? r.body.parts.map((p) => ({ key: p.name, value: p.file ? `@${p.file}` : p.value, on: true })) : [],
    auth: bearer ? 'bearer' : r.auth ? 'basic' : 'none',
    token: bearer ? bearer[1].replace(/^bearer /i, '') : '',
    user: r.auth?.user ?? '',
    pass: r.auth?.pass ?? '',
    follow: !!r.follow,
    insecure: !!r.insecure,
    timeout: r.timeout ? String(r.timeout) : '',
  };
}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

/** Method + address, headers, body and sign-in. */
export function RequestForm({ f, set, extras = true }: { f: Form; set: (p: Partial<Form>) => void; extras?: boolean }) {
  let jsonProblem = '';
  if (f.bodyKind === 'json' && f.body.trim()) {
    try {
      JSON.parse(f.body);
    } catch (e) {
      jsonProblem = (e as Error).message;
    }
  }
  return (
    <div className="flex flex-col gap-3" data-request>
      <div className="card flex flex-col gap-3 p-3">
        <Segmented label="Method" name="rq-method" hideLabel columns={4} value={f.method} onChange={(method) => set({ method })} options={METHODS.map((m) => ({ value: m, label: m }))} />
        <input className="field h-10 min-w-0 font-mono text-[13px]" aria-label="Address" placeholder="https://api.example.com/v1/items" spellCheck={false} value={f.url} onChange={(e) => set({ url: e.target.value })} />
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-ink2">Headers</span>
          <RowsEditor label="Headers" rows={f.headers} onChange={(headers) => set({ headers })} keyHint="Header" />
        </div>
      </div>
      <div className="card flex flex-col gap-3 p-3">
        <Segmented label="Body" name="rq-body" value={f.bodyKind} onChange={(bodyKind) => set({ bodyKind })} options={[{ value: 'none', label: 'None' }, { value: 'json', label: 'JSON' }, { value: 'text', label: 'Text' }, { value: 'form', label: 'Form' }, { value: 'multipart', label: 'Multipart' }]} />
        {(f.bodyKind === 'json' || f.bodyKind === 'text') && (
          <>
            <textarea className="field resize-y py-2 font-mono text-[13px] leading-relaxed" aria-label="Body" rows={6} spellCheck={false} value={f.body} onChange={(e) => set({ body: e.target.value })} />
            {jsonProblem && <p className="m-0 text-[12.5px] font-medium text-[var(--warn)]" data-json-problem>Not valid JSON yet: {jsonProblem}</p>}
          </>
        )}
        {(f.bodyKind === 'form' || f.bodyKind === 'multipart') && <RowsEditor label="Fields" rows={f.fields} onChange={(fields) => set({ fields })} keyHint="Field" valueHint={f.bodyKind === 'multipart' ? 'Value, or @path/to/file' : 'Value'} />}
      </div>
      {extras && (
        <div className="card flex flex-col gap-3 p-3">
          <Segmented label="Sign in" name="rq-auth" value={f.auth} onChange={(auth) => set({ auth })} options={[{ value: 'none', label: 'None' }, { value: 'bearer', label: 'Token' }, { value: 'basic', label: 'Basic' }]} />
          {f.auth === 'bearer' && <input className="field font-mono text-[13px]" aria-label="Token" placeholder="Token (not saved)" spellCheck={false} value={f.token} onChange={(e) => set({ token: e.target.value })} />}
          {f.auth === 'basic' && (
            <div className="grid grid-cols-2 gap-2">
              <input className="field font-mono text-[13px]" aria-label="User" placeholder="User" spellCheck={false} value={f.user} onChange={(e) => set({ user: e.target.value })} />
              <input className="field font-mono text-[13px]" aria-label="Password" type="password" placeholder="Password (not saved)" value={f.pass} onChange={(e) => set({ pass: e.target.value })} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Follow redirects, skip certificate checks, timeout. */
export function RequestOptions({ f, set, insecure = true }: { f: Form; set: (p: Partial<Form>) => void; insecure?: boolean }) {
  return (
    <>
      <Check label="Follow redirects" checked={f.follow} onChange={(follow) => set({ follow })} />
      {insecure && <Check label="Skip certificate checks" checked={f.insecure} onChange={(insecure) => set({ insecure })} />}
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Timeout in seconds
        <input className="field" inputMode="numeric" value={f.timeout} placeholder="None" onChange={(e) => set({ timeout: e.target.value.replace(/[^\d.]/g, '') })} />
      </label>
    </>
  );
}
