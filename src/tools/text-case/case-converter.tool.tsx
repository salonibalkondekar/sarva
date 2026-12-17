import type { ToolProps } from '../ToolHost.tsx';
import TextTool, { Card, CopyBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { CASES, CODE_CASES, convertCase, SLUG_CASE, type CaseId, type CaseOpts } from '../../lib/text/cases.ts';

interface S extends CaseOpts {
  id: CaseId;
}

export default function CaseConverter({ slug }: ToolProps) {
  const all = slug === 'case-converter';
  return (
    <TextTool<S>
      initial={{ id: SLUG_CASE[slug] ?? 'title', titleStyle: 'chicago', keepAcronyms: true }}
      mono={false}
      output={(t, s) => convertCase(t, s.id, s)}
      saveName="text.txt"
      panelTitle="Change to"
      panel={({ s, set }) => (
        <>
          <Segmented label="Case" name="case" value={s.id} onChange={(id) => set({ id })} columns={2} options={CASES.map((c) => ({ value: c.id, label: c.label }))} />
          {s.id === 'title' && <Segmented label="Small words follow" name="style" value={s.titleStyle} onChange={(titleStyle) => set({ titleStyle })} options={[{ value: 'chicago', label: 'Chicago' }, { value: 'ap', label: 'AP' }, { value: 'apa', label: 'APA' }]} />}
          {(s.id === 'title' || s.id === 'sentence' || s.id === 'capital') && <Check label="Keep words in capitals" hint="NASA and UK stay as they are" checked={s.keepAcronyms} onChange={(keepAcronyms) => set({ keepAcronyms })} />}
          {CODE_CASES.has(s.id) && <p className="m-0 text-xs text-muted">Each line becomes one name.</p>}
        </>
      )}
      view={
        all
          ? ({ deferred, s, set }) =>
              deferred.trim() ? (
                <div>
                  <Card title="Every case">
                    <ul className="m-0 grid list-none gap-px bg-[var(--border)] p-0 md:grid-cols-2" aria-label="Every case">
                      {CASES.map((c) => {
                        const v = convertCase(deferred, c.id, s);
                        return (
                          <li key={c.id} className="flex min-w-0 items-center gap-2 bg-surface px-3 py-2 md:odd:last:col-span-2">
                            <button type="button" className="flex min-w-0 flex-1 flex-col text-left" onClick={() => set({ id: c.id })} aria-label={`Use ${c.label}`}>
                              <span className="text-[11px] font-semibold text-muted">{c.label}</span>
                              <span className="truncate text-sm">{v.split('\n')[0]}</span>
                            </button>
                            <CopyBtn small text={() => v} />
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                </div>
              ) : null
          : undefined
      }
    />
  );
}
