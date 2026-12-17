import { useEffect, useState } from 'react';
import ExtractTool, { baseInitial, type Base } from './ExtractTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, SelectField } from '../../ui/fields.tsx';
import { Card, Table } from '../../ui/text/kit.tsx';

type Lib = typeof import('libphonenumber-js/max');
type Fmt = 'international' | 'e164' | 'national' | 'asWritten';

interface S extends Base {
  country: string;
  out: Fmt;
  validOnly: boolean;
}

let lib: Lib | null = null;
const loading = import('libphonenumber-js/max').then((m) => (lib = m));

function guessCountry(): string {
  const tag = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
  const region = tag.split('-')[1]?.toUpperCase();
  return region && region.length === 2 ? region : 'US';
}

interface Found {
  raw: string;
  number: string;
  country: string;
  type: string;
  valid: boolean;
  formatted: Record<Fmt, string>;
}

function find(text: string, s: S): Found[] {
  if (!lib) return [];
  const out: Found[] = [];
  for (const m of lib.findPhoneNumbersInText(text, { defaultCountry: s.country as never, extended: true } as never)) {
    const p = m.number;
    const valid = p.isValid();
    if (s.validOnly && !valid) continue;
    out.push({
      raw: text.slice(m.startsAt, m.endsAt),
      number: p.number,
      country: p.country ?? '',
      type: (p.getType() ?? '').toLowerCase().replace(/_/g, ' '),
      valid,
      formatted: { international: p.formatInternational(), e164: p.number, national: p.formatNational(), asWritten: text.slice(m.startsAt, m.endsAt) },
    });
  }
  return out;
}

const regionName = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(undefined, { type: 'region' }) : null;
const nameOf = (c: string) => {
  try {
    return regionName?.of(c) ?? c;
  } catch {
    return c;
  }
};

export default function ExtractPhoneNumbers() {
  const [, setReady] = useState(!!lib);
  useEffect(() => {
    loading.then(() => setReady(true));
  }, []);
  const countries = lib ? lib.getCountries().map((c) => ({ value: c as string, label: `${nameOf(c)} (+${lib!.getCountryCallingCode(c)})` })).sort((a, b) => a.label.localeCompare(b.label)) : [];
  return (
    <ExtractTool<S>
      initial={{ ...baseInitial, country: guessCountry(), out: 'international', validOnly: true }}
      extract={(t, s) => find(t, s).map((f) => f.formatted[s.out])}
      noun={['phone number', 'phone numbers']}
      header="Phone"
      saveBase="phone-numbers"
      panel={({ s, set }) => (
        <>
          {countries.length > 0 && <SelectField label="Numbers without a + are from" value={s.country} onChange={(country) => set({ country })} options={countries} />}
          <Segmented label="Write as" name="out" value={s.out} onChange={(out) => set({ out })} columns={2} options={[{ value: 'international', label: '+44 20 7946 0958' }, { value: 'e164', label: '+442079460958' }, { value: 'national', label: '020 7946 0958' }, { value: 'asWritten', label: 'As written' }]} />
          <Check label="Only real numbers" hint="Checked against each country's numbering plan" checked={s.validOnly} onChange={(validOnly) => set({ validOnly })} />
        </>
      )}
      view={({ deferred, s }) => {
        const list = deferred.trim() ? find(deferred, s) : [];
        if (!list.length) return null;
        return (
          <div>
            <Card title="Details">
              <Table label="Phone number details" head={['Found', 'Number', 'Country', 'Kind', '']} align={['l', 'l', 'l', 'l', 'l']} rows={list.slice(0, 200).map((f) => [f.raw, <span className="font-mono text-[13px]">{f.formatted.international}</span>, f.country ? nameOf(f.country) : '–', f.type || '–', f.valid ? '' : <span className="text-xs text-danger">not a real number</span>])} />
            </Card>
          </div>
        );
      }}
    />
  );
}
