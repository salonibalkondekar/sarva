import { useEffect, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { addFontFile, canListInstalled, ensure, FONTS, fontById, installedFonts, isFontFile, KINDS, type Font, type FontKind } from '../../lib/design/fonts.ts';

/** Bundled fonts plus any the user brought this visit. Their own fonts are never stored. */
export function useYourFonts() {
  const [yours, setYours] = useState<Font[]>([]);
  const [note, setNote] = useState('');
  const addFiles = async (files: File[]) => {
    const ok = files.filter(isFontFile);
    if (!ok.length) return setNote('Those aren’t font files. Use TTF, OTF, WOFF or WOFF2.'), [];
    const added: Font[] = [];
    for (const f of ok) {
      try {
        added.push(await addFontFile(f));
      } catch {
        setNote(`${f.name} couldn’t be read as a font.`);
      }
    }
    if (added.length) setNote('');
    setYours((y) => [...y, ...added]);
    return added;
  };
  const addInstalled = async () => {
    try {
      const list = await installedFonts();
      if (!list) return setNote('This browser can’t list installed fonts. Drop font files instead.'), [];
      if (!list.length) return setNote('No installed fonts were shared.'), [];
      setNote('');
      setYours((y) => [...y.filter((f) => !f.id.startsWith('local-')), ...list]);
      return list;
    } catch {
      setNote('Permission to see installed fonts was not given.');
      return [];
    }
  };
  return { yours, addFiles, addInstalled, note, all: [...FONTS, ...yours] };
}

/** Make sure the fonts are drawn with their real files; returns true once they are. */
export function useLoaded(fonts: (Font | undefined)[]): boolean {
  const key = fonts.map((f) => f?.id ?? '').join('|');
  const [done, setDone] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all(fonts.filter(Boolean).map((f) => ensure(f!))).then(() => live && setDone(key));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return done === key;
}

/** A font chooser: a kind switch, then the names. No dropdown. */
export function FontPick({ label, value, onChange, yours = [], name, onAdd }: { label: string; value: string; onChange: (id: string) => void; yours?: Font[]; name: string; onAdd?: () => void }) {
  const cur = fontById(value, yours);
  const kinds = [...KINDS, ...(yours.length ? [{ value: 'yours' as const, label: 'Yours' }] : [])];
  const [kind, setKind] = useState<FontKind | 'yours'>(cur?.kind ?? 'sans');
  useEffect(() => {
    if (cur) setKind(cur.kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const list = (kind === 'yours' ? yours : FONTS.filter((f) => f.kind === kind)).slice(0, 400);
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0" data-fontpick={name}>
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">{label}</legend>
      <Segmented label={`${label}: kind`} hideLabel name={`${name}-kind`} value={kind} options={kinds} onChange={setKind} />
      <div className="grid max-h-[268px] grid-cols-2 gap-1 overflow-y-auto pt-1" role="radiogroup" aria-label={label}>
        {list.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={f.id === value} data-font={f.id} className={`h-8 rounded-md border px-2 text-left text-[13px] whitespace-nowrap ${f.id === value ? 'border-accent-strong bg-accent-soft font-medium text-ink' : 'border-line bg-surface text-ink2 hover:text-ink'}`} onClick={() => onChange(f.id)}>
            {f.name}
          </button>
        ))}
        {onAdd && kind !== 'yours' && (
          <button type="button" className="h-8 rounded-md border border-dashed border-line-strong px-2 text-left text-[13px] whitespace-nowrap text-ink2 hover:text-ink" onClick={onAdd}>
            Your own font…
          </button>
        )}
      </div>
    </fieldset>
  );
}

/** Hidden file input for fonts, opened by a button elsewhere. */
export function useFontFileInput(onFiles: (f: File[]) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = <input ref={ref} type="file" hidden multiple accept=".ttf,.otf,.woff,.woff2,font/*" onChange={(e) => (onFiles([...(e.target.files ?? [])]), (e.target.value = ''))} data-fontfile />;
  return { input, open: () => ref.current?.click() };
}

export { canListInstalled };
