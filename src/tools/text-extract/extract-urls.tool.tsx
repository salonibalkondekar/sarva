import ExtractTool, { baseInitial, type Base } from './ExtractTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { findUrls } from './extract.ts';

interface S extends Base {
  bare: boolean;
  domainOnly: boolean;
  http: boolean;
}

export default function ExtractUrls() {
  return (
    <ExtractTool<S>
      initial={{ ...baseInitial, bare: false, domainOnly: false, http: false }}
      extract={(t, s) => findUrls(t, s)}
      noun={['link', 'links']}
      header="URL"
      saveBase="links"
      panel={({ s, set }) => (
        <>
          <Check label="Also find addresses without http" hint="like example.com/page" checked={s.bare} onChange={(bare) => set({ bare })} />
          <Check label="Add https:// where missing" checked={s.http} disabled={s.domainOnly} onChange={(http) => set({ http })} />
          <Check label="Only the domain" hint="https://www.site.com/a → site.com" checked={s.domainOnly} onChange={(domainOnly) => set({ domainOnly })} />
        </>
      )}
    />
  );
}
