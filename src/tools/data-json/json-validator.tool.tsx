import TextTool from '../../ui/text/kit.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { kindName, printJson, stats } from '../../lib/data/jsonparse.ts';
import { JSON_KEY, JSON_PLACEHOLDER, Problems, useParsed, where } from './shared.tsx';

function Report({ text, setText }: { text: string; setText: (t: string) => void }) {
  const p = useParsed(text);
  if (!text.trim()) return <p className="m-0 text-sm text-muted">Paste JSON to check it.</p>;
  const errors = p.issues.filter((i) => i.severity === 'error');
  const fatal = errors.filter((i) => !i.fix);
  const notes = p.issues.filter((i) => i.severity === 'warning');
  const st = p.node ? stats(p.node) : null;
  return (
    <>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-3 py-2.5 text-sm font-medium ${p.valid ? 'bg-accent-soft text-accent-strong' : fatal.length ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`} role="status" data-verdict>
        <Icon d={p.valid ? icons.check : icons.x} size={16} />
        <span className="mr-auto">
          {p.valid
            ? `Valid ${p.lines ? `JSON Lines · ${(p.node as { e: unknown[] }).e.length.toLocaleString()} records` : `JSON · ${kindName(p.node!)}`}`
            : fatal.length
              ? `Not valid JSON. ${where(fatal[0])}: ${fatal[0].text}`
              : `Not valid JSON: ${errors.length} mistake${errors.length === 1 ? '' : 's'}, all mendable`}
        </span>
        {!p.valid && !fatal.length && p.node && (
          <button type="button" className="btn btn-primary h-8 px-3 text-xs" onClick={() => setText(printJson(p.node!, { indent: 2 }) + '\n')}>Mend and format</button>
        )}
      </div>
      {st && (
        <p className="m-0 text-[13px] text-ink2" data-stats>
          {st.values.toLocaleString()} values · {st.keys.toLocaleString()} keys · nested {st.depth} deep · {(new Blob([text]).size / 1024).toFixed(1)} KB
          {notes.length ? ` · ${notes.length} note${notes.length === 1 ? '' : 's'}` : ''}
        </p>
      )}
      <Problems issues={p.issues} label="JSON" />
    </>
  );
}

export default function JsonValidator() {
  return <TextTool<Record<string, never>> mono storageKey={JSON_KEY} inputLabel="JSON" placeholder={JSON_PLACEHOLDER} initial={{}} layout="below" view={({ text, setText }) => <Report text={text} setText={setText} />} />;
}
