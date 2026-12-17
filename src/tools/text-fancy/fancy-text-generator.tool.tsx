import type { ToolProps } from '../ToolHost.tsx';
import TextTool, { Card, CopyBtn } from '../../ui/text/kit.tsx';
import { SLUG_STYLES, STYLES } from '../../lib/text/fancy.ts';

interface S {
  pick: string;
}

export default function FancyText({ slug }: ToolProps) {
  const ids = SLUG_STYLES[slug] ?? SLUG_STYLES['fancy-text-generator'];
  const styles = ids.map((id) => STYLES.find((s) => s.id === id)!);
  return (
    <TextTool<S>
      storageKey="sarva:fancy"
      placeholder="Type something to style…"
      initial={{ pick: styles[0].id }}
      primary={({ deferred, s }) => {
        const st = styles.find((x) => x.id === s.pick) ?? styles[0];
        return <CopyBtn primary label={`Copy ${st.name.toLowerCase()}`} disabled={!deferred} text={() => st.make(deferred)} />;
      }}
      view={({ deferred, s, set }) => (
        <Card title="Styles" right={<span className="text-xs text-muted">click one to pick it, or copy it straight away</span>}>
          <ul className="m-0 flex list-none flex-col p-0" aria-label="Styles">
            {styles.map((st) => {
              const v = st.make(deferred || 'Your text here');
              const on = s.pick === st.id;
              return (
                <li key={st.id} data-style={st.id} className={`flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0 ${on ? 'bg-accent-soft' : ''}`}>
                  <button type="button" className="flex min-w-0 flex-1 flex-col text-left" aria-pressed={on} onClick={() => set({ pick: st.id })}>
                    <span className="text-[11px] font-semibold text-muted">{st.name}</span>
                    <span className={`break-words text-[17px] leading-snug ${deferred ? 'text-ink' : 'text-muted'}`}>{v}</span>
                  </button>
                  <CopyBtn small text={() => st.make(deferred)} disabled={!deferred} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    />
  );
}
