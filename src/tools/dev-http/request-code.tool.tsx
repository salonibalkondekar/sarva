import { useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { PickGrid } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { CopyBtn, SaveBtn } from '../../ui/text/kit.tsx';
import type { ToolProps } from '../ToolHost.tsx';
import { TARGETS, toCode, type Target } from '../../lib/dev/http.ts';
import { RequestForm, RequestOptions, toReq, useRequestForm } from './common.tsx';

const FOR_SLUG: Record<string, Target> = { 'curl-generator': 'curl', 'fetch-generator': 'fetch', 'axios-code-generator': 'axios', 'httpie-command-generator': 'httpie' };

export default function RequestCode({ slug }: ToolProps) {
  const [f, set, reset] = useRequestForm();
  const [target, setTarget] = useState<Target>(FOR_SLUG[slug] ?? 'curl');
  const [multiline, setMultiline] = useState(true);
  const [long, setLong] = useState(false);
  const [awaitStyle, setAwait] = useState(true);
  const code = f.url.trim() ? toCode(toReq(f), target, { multiline, long, awaitStyle }) : '';
  const t = TARGETS.find((x) => x.value === target)!;
  const shell = target === 'curl' || target === 'httpie';
  const jsish = target === 'fetch' || target === 'axios';
  return (
    <ToolLayout
      mainLabel="Request"
      wide
      actions={
        <>
          <SaveBtn text={() => code} name={`request.${t.ext}`} disabled={!code} />
          <CopyBtn primary label="Copy code" disabled={!code} text={() => code} />
        </>
      }
      panelTitle="Code"
      panel={
        <>
          <PickGrid label="Write as" value={target} onChange={setTarget} options={TARGETS.map((x) => ({ value: x.value, label: x.label }))} />
          {shell && <Check label="One option per line" checked={multiline} onChange={setMultiline} />}
          {target === 'curl' && <Check label="Long option names" checked={long} onChange={setLong} />}
          {jsish && <Check label="async / await" checked={awaitStyle} onChange={setAwait} />}
          <RequestOptions f={f} set={set} />
          <button type="button" className="self-start text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={reset}>
            Start over
          </button>
        </>
      }
    >
      <div className="grid gap-3 xl:grid-cols-2">
        <RequestForm f={f} set={set} />
        <section className="card flex min-w-0 flex-col self-start overflow-hidden xl:sticky xl:top-3" data-code-card>
          <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
            <span className="text-[13px] font-semibold">{t.label}</span>
            <span className="ml-auto">
              <CopyBtn small text={() => code} disabled={!code} />
            </span>
          </div>
          <pre className="m-0 max-h-[calc(100vh-200px)] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre" data-code>
            {code || <span className="text-muted">Type an address to see the code.</span>}
          </pre>
        </section>
      </div>
    </ToolLayout>
  );
}
