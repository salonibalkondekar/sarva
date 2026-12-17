import { Answer, CalcLayout, Inputs, PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { encodePart, withQuery, type SpaceAs } from '../../lib/dev/urls.ts';

interface S {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  id: string;
  space: SpaceAs;
  lower: boolean;
}

const PRESETS: { value: string; label: string; source: string; medium: string }[] = [
  { value: 'google', label: 'Google Ads', source: 'google', medium: 'cpc' },
  { value: 'meta', label: 'Facebook ad', source: 'facebook', medium: 'paid_social' },
  { value: 'insta', label: 'Instagram post', source: 'instagram', medium: 'social' },
  { value: 'linkedin', label: 'LinkedIn post', source: 'linkedin', medium: 'social' },
  { value: 'news', label: 'Newsletter', source: 'newsletter', medium: 'email' },
  { value: 'wa', label: 'WhatsApp', source: 'whatsapp', medium: 'messaging' },
  { value: 'qr', label: 'Printed QR', source: 'qr', medium: 'print' },
  { value: 'yt', label: 'YouTube video', source: 'youtube', medium: 'video' },
];

const FIELDS: { k: keyof S; tag: string; label: string; hint: string }[] = [
  { k: 'source', tag: 'utm_source', label: 'Source', hint: 'google, newsletter' },
  { k: 'medium', tag: 'utm_medium', label: 'Medium', hint: 'cpc, email, social' },
  { k: 'campaign', tag: 'utm_campaign', label: 'Campaign', hint: 'diwali_sale' },
  { k: 'term', tag: 'utm_term', label: 'Term', hint: 'paid keyword' },
  { k: 'content', tag: 'utm_content', label: 'Content', hint: 'blue_button' },
  { k: 'id', tag: 'utm_id', label: 'Campaign ID', hint: 'abc.123' },
];

export default function UtmLinkBuilder() {
  const [s, set, reset] = useSaved<S>('dev-utm', { url: 'https://example.com/sale', source: 'newsletter', medium: 'email', campaign: 'Winter Sale', term: '', content: '', id: '', space: '_', lower: true });
  const val = (v: string) => (s.lower ? v.trim().toLowerCase() : v.trim());
  const pairs = FIELDS.filter((f) => val(s[f.k] as string)).map((f) => [f.tag, val(s[f.k] as string)] as const);
  const qs = pairs.map(([k, v]) => `${k}=${encodePart(v, s.space)}`).join('&');
  let urlError = '';
  let full = '';
  if (s.url.trim()) {
    const base = /^[a-z][a-z0-9+.-]*:/i.test(s.url.trim()) ? s.url.trim() : `https://${s.url.trim()}`;
    try {
      new URL(base);
      full = withQuery(base, qs, true, FIELDS.map((f) => f.tag));
    } catch {
      urlError = 'That isn’t a web address.';
    }
  }
  const missing = (['source', 'medium', 'campaign'] as const).filter((k) => !val(s[k]));
  const preset = PRESETS.find((p) => p.source === val(s.source) && p.medium === val(s.medium))?.value ?? '';
  return (
    <CalcLayout
      onReset={reset}
      copy={() => full}
      copyLabel="Copy link"
      panel={
        <>
          <PickGrid
            label="Where it’s going"
            value={preset}
            onChange={(v) => {
              const p = PRESETS.find((x) => x.value === v)!;
              set({ source: p.source, medium: p.medium });
            }}
            options={PRESETS}
          />
          <Segmented label="Spaces become" name="utm-space" columns={4} value={s.space} onChange={(space) => set({ space })} options={[{ value: '_', label: '_' }, { value: '-', label: '-' }, { value: '%20', label: '%20' }, { value: '+', label: '+' }]} />
          <Check label="Lower case" checked={s.lower} onChange={(lower) => set({ lower })} />
        </>
      }
    >
      <Inputs cols={1}>
        <TextIn label="Page address" value={s.url} onChange={(url) => set({ url })} mono error={urlError || undefined} placeholder="https://example.com/page" />
      </Inputs>
      <Inputs cols={3}>
        {FIELDS.map((f) => (
          <TextIn key={f.k} label={f.label} value={s[f.k] as string} onChange={(v) => set({ [f.k]: v } as Partial<S>)} placeholder={f.hint} />
        ))}
      </Inputs>
      {full && (
        <Answer label="Tagged link" value={<span className="font-mono text-[15px] leading-snug font-medium break-all" data-link>{full}</span>} sub={missing.length ? `Analytics tools expect ${missing.join(', ')} too.` : `${pairs.length} tags · ${full.length} characters`} />
      )}
    </CalcLayout>
  );
}
