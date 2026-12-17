import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import GenTool from './gen.tsx';
import { pickFrom, randBelow } from '../../lib/security/random.ts';

interface S {
  count: number;
  words: number;
  sep: 'space' | '-' | '.' | '_' | 'none' | 'digit';
  caps: 'lower' | 'title' | 'upper' | 'one';
  digit: boolean;
  symbol: boolean;
}

let WORDS: string[] = [];
const load = () => import('../../lib/security/eff-words.ts').then((m) => (WORDS = m.default));

const SYMBOLS = '!#$%&*+?@';
const SEP: Record<Exclude<S['sep'], 'digit'>, string> = { space: ' ', '-': '-', '.': '.', _: '_', none: '' };

function make(s: S): string {
  let w = Array.from({ length: s.words }, () => pickFrom(WORDS));
  if (s.caps === 'title' || s.sep === 'none') w = w.map((x) => x[0].toUpperCase() + x.slice(1));
  else if (s.caps === 'upper') w = w.map((x) => x.toUpperCase());
  else if (s.caps === 'one') {
    const k = randBelow(w.length);
    w[k] = w[k].toUpperCase();
  }
  if (s.digit) {
    const k = randBelow(w.length);
    w[k] += String(randBelow(10));
  }
  if (s.symbol) {
    const k = randBelow(w.length);
    w[k] += pickFrom(SYMBOLS);
  }
  if (s.sep === 'digit') return w.reduce((acc, x, i) => (i ? acc + String(randBelow(10)) + x : x), '');
  return w.join(SEP[s.sep]);
}

function bits(s: S): number {
  let b = s.words * Math.log2(WORDS.length || 7776);
  if (s.caps === 'one') b += Math.log2(s.words);
  if (s.digit) b += Math.log2(10 * s.words);
  if (s.symbol) b += Math.log2(SYMBOLS.length * s.words);
  if (s.sep === 'digit') b += (s.words - 1) * Math.log2(10);
  return b;
}

export default function PassphraseGenerator() {
  return (
    <GenTool<S>
      id="passphrase"
      initial={{ count: 1, words: 6, sep: '-', caps: 'lower', digit: false, symbol: false }}
      ready={load}
      make={make}
      bits={bits}
      saveName="passphrases.txt"
      panel={({ s, set }) => (
        <>
          <Slider label="Words" value={s.words} min={3} max={12} onChange={(words) => set({ words })} format={(v) => `${v} words`} />
          <Segmented
            label="Between words"
            name="sep"
            columns={3}
            value={s.sep}
            onChange={(sep) => set({ sep })}
            options={[
              { value: '-', label: 'Dash' },
              { value: 'space', label: 'Space' },
              { value: '.', label: 'Dot' },
              { value: '_', label: 'Underscore' },
              { value: 'digit', label: 'Digit' },
              { value: 'none', label: 'Nothing' },
            ]}
          />
          <Segmented
            label="Capitals"
            name="caps"
            columns={2}
            value={s.sep === 'none' ? 'title' : s.caps}
            disabled={s.sep === 'none'}
            onChange={(caps) => set({ caps })}
            options={[
              { value: 'lower', label: 'none' },
              { value: 'title', label: 'Each Word' },
              { value: 'upper', label: 'ALL' },
              { value: 'one', label: 'One WORD' },
            ]}
          />
          <Check label="Add a digit" checked={s.digit} onChange={(digit) => set({ digit })} />
          <Check label="Add a symbol" checked={s.symbol} onChange={(symbol) => set({ symbol })} />
          <p className="m-0 text-xs text-muted">
            Words from the <a className="underline" href="https://www.eff.org/dice" target="_blank" rel="noreferrer">EFF long list</a> (CC BY 3.0)
          </p>
        </>
      )}
    />
  );
}
