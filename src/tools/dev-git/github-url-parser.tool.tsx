import { Answer, CalcLayout, CopyBtn, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { ghLinks, KIND_NAME, parseGithub, type GhInfo } from '../../lib/dev/github.ts';

function read(t: string): { g?: GhInfo; error?: string } {
  if (!t.trim()) return {};
  try {
    return { g: parseGithub(t) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Let long addresses wrap after slashes rather than mid-word. */
const Soft = ({ text }: { text: string }) => <>{text.split(/(?<=[/?&])/).map((p, i) => (i ? [<wbr key={i} />, p] : p))}</>;

const SOURCE: Record<string, string> = { web: 'a web page', ssh: 'an SSH clone address', git: 'a git:// address', short: 'owner/repo shorthand', raw: 'a raw file address', api: 'the REST API', pages: 'a GitHub Pages site', zip: 'a download link', jsdelivr: 'jsDelivr' };

export default function GithubUrlParser() {
  const [s, set, reset] = useSaved('dev-github-url', { text: 'https://github.com/withastro/astro/blob/main/packages/astro/package.json#L2-L8' });
  const { g, error } = read(s.text);
  const parts: [string, string, string][] = g
    ? ([
        ['Owner', g.owner, 'owner'],
        ['Repository', g.repo ?? '', 'repo'],
        ['Branch or tag', g.kind === 'commit' ? '' : (g.ref ?? ''), 'ref'],
        ['Commit', g.sha ?? '', 'sha'],
        ['Path', g.path ?? '', 'path'],
        ['Lines', g.lines ? `${g.lines[0]}${g.lines[1] ? `–${g.lines[1]}` : ''}` : '', 'lines'],
        ['Number', g.number ? `#${g.number}` : '', 'number'],
        ['Compares', g.compare ? `${g.compare[0]} → ${g.compare[1]}` : '', 'compare'],
        ['Gist', g.gist ?? '', 'gist'],
      ] as [string, string, string][]).filter(([, v]) => v)
    : [];
  const links = g ? ghLinks(g) : [];
  return (
    <CalcLayout onReset={reset} copy={g?.repo ? () => `${g.owner}/${g.repo}` : undefined} copyLabel="Copy owner/repo">
      <Inputs cols={1}>
        <TextIn label="GitHub address" value={s.text} onChange={(text) => set({ text })} mono error={error} placeholder="https://github.com/owner/repo, git@github.com:owner/repo.git, owner/repo" />
      </Inputs>
      {g && (
        <>
          <Answer label={`From ${SOURCE[g.source] ?? 'an address'}`} value={<span data-kind={g.kind}>{KIND_NAME[g.kind]}</span>} sub={g.repo ? <span className="font-mono">{g.owner}/{g.repo}</span> : g.owner || undefined} />
          {g.notes.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-[var(--warn)]" data-notes>
              {g.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <section className="card overflow-hidden" data-parts>
            <table className="w-full border-collapse text-[13px]">
              <tbody>
                {parts.map(([k, v, id]) => (
                  <tr key={id} className="border-b border-line last:border-b-0" data-part={id}>
                    <th scope="row" className="w-36 px-3.5 py-2 text-left align-top font-normal whitespace-nowrap text-ink2">{k}</th>
                    <td className="px-2 py-2 font-mono break-words text-ink" data-v><Soft text={v} /></td>
                    <td className="w-16 px-2 py-1 text-right align-top"><CopyBtn small label="Copy" text={() => v} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card overflow-hidden" data-links>
            <div className="border-b border-line px-3.5 py-2">
              <h2 className="m-0 text-[13px] font-semibold">Related addresses</h2>
            </div>
            <table className="w-full border-collapse text-[13px]">
              <tbody>
                {links.map((l) => (
                  <tr key={l.id} className="border-b border-line last:border-b-0" data-link={l.id}>
                    <th scope="row" className="w-40 px-3.5 py-2 text-left align-top font-normal whitespace-nowrap text-ink2">{l.label}</th>
                    <td className="px-2 py-2 font-mono break-words" data-v>
                      {/^https:\/\//.test(l.value) ? (
                        <a href={l.value} target="_blank" rel="noopener noreferrer" className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-accent-strong">
                          <Soft text={l.value} />
                        </a>
                      ) : (
                        <Soft text={l.value} />
                      )}
                    </td>
                    <td className="w-16 px-2 py-1 text-right align-top"><CopyBtn small label="Copy" text={() => l.value} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </CalcLayout>
  );
}
