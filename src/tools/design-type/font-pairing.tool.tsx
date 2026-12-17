import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fontById, googleUrl, live, stack, type Font } from '../../lib/design/fonts.ts';
import { CodeBox, CssTool, Stage, type StageBg } from '../design-css/common.tsx';
import { FontPick, useFontFileInput, useLoaded, useYourFonts } from './common.tsx';

const IDEAS: { head: string; body: string; mood: string }[] = [
  { head: 'playfair-display', body: 'inter', mood: 'Magazine' },
  { head: 'fraunces', body: 'work-sans', mood: 'Warm and friendly' },
  { head: 'dm-serif-display', body: 'dm-sans', mood: 'Elegant shop' },
  { head: 'montserrat', body: 'merriweather', mood: 'Classic blog' },
  { head: 'space-grotesk', body: 'inter', mood: 'Tech product' },
  { head: 'oswald', body: 'source-serif-4', mood: 'Newspaper' },
  { head: 'bebas-neue', body: 'roboto', mood: 'Bold poster' },
  { head: 'eb-garamond', body: 'work-sans', mood: 'Literary' },
  { head: 'plus-jakarta-sans', body: 'inter', mood: 'Clean startup' },
  { head: 'raleway', body: 'lora', mood: 'Soft and refined' },
  { head: 'manrope', body: 'manrope', mood: 'Minimal, one family' },
  { head: 'outfit', body: 'nunito', mood: 'Playful' },
  { head: 'jetbrains-mono', body: 'inter', mood: 'Developer docs' },
  { head: 'roboto', body: 'crimson-pro', mood: 'Academic' },
  { head: 'libre-baskerville', body: 'montserrat', mood: 'Law firm' },
  { head: 'ibm-plex-mono', body: 'source-serif-4', mood: 'Personal notes' },
];

type Mode = 'ideas' | 'own';
type Sample = 'article' | 'landing' | 'card';
const START = { mode: 'ideas' as Mode, head: 'playfair-display', body: 'inter', headWeight: 700, bodySize: 17, sample: 'article' as Sample, bg: 'light' as StageBg, out: 'google' as 'google' | 'npm' };

function code(h: Font, b: Font, out: 'google' | 'npm', s: typeof START): string {
  const css = (bundled: boolean) => ['h1, h2, h3 {', `  font-family: ${stack(h, bundled)};`, `  font-weight: ${s.headWeight};`, '}', '', 'body {', `  font-family: ${stack(b, bundled)};`, `  font-size: ${s.bodySize}px;`, '  line-height: 1.6;', '}'].join('\n');
  const mine = [h, b].filter((f) => f.kind === 'yours');
  const note = mine.length ? `/* ${mine.map((f) => f.name).join(' and ')}: your own font, add its @font-face yourself */\n` : '';
  if (out === 'google') {
    const g = [h, b].filter((f) => f.kind !== 'yours');
    const link = g.length ? `<!-- in <head> -->\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="${googleUrl(g)}">\n\n` : '';
    return `${link}/* CSS */\n${note}${css(false)}`;
  }
  const pk = [...new Set([h, b].filter((f) => f.pkg).map((f) => f.pkg))];
  return `${pk.length ? `# install\nnpm install ${pk.join(' ')}\n\n// in your main script\n${pk.map((p) => `import '${p}';`).join('\n')}\n\n` : ''}/* CSS */\n${note}${css(true)}`;
}

export default function FontPairing() {
  const [s, set, reset] = useSaved('design-font-pair', START);
  const fonts = useYourFonts();
  const file = useFontFileInput(async (f) => {
    const added = await fonts.addFiles(f);
    if (added[0]) set({ mode: 'own', body: added[0].id });
  });
  const h = fontById(s.head, fonts.yours) ?? fontById('playfair-display')!;
  const b = fontById(s.body, fonts.yours) ?? fontById('inter')!;
  useLoaded([h, b]);
  // the ideas list shows each pair in its own fonts
  useLoaded(s.mode === 'ideas' ? IDEAS.flatMap((i) => [fontById(i.head), fontById(i.body)]) : []);
  const text = code(h, b, s.out, s);
  const hw = Math.min(Math.max(s.headWeight, h.min), h.max);
  const H = { fontFamily: live(h), fontWeight: hw };
  const B = { fontFamily: live(b), fontSize: s.bodySize, lineHeight: 1.6 };
  const ink = s.bg === 'dark' ? '#f4f4f5' : '#18181b';
  const soft = s.bg === 'dark' ? '#a1a1aa' : '#52525b';
  const shuffle = () => {
    const pool = IDEAS.filter((i) => i.head !== s.head || i.body !== s.body);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    set({ head: pick.head, body: pick.body });
  };

  return (
    <CssTool
      label="Font pairing"
      code={() => text}
      copyLabel="Copy code"
      onReset={reset}
      onFiles={async (f) => {
        const added = await fonts.addFiles(f);
        if (added[0]) set({ mode: 'own', body: added[0].id });
      }}
      overlayText="Drop a font file to try it"
      actions={
        <>
          <button type="button" className="btn" onClick={() => set({ head: s.body, body: s.head })}>
            Swap
          </button>
          <button type="button" className="btn" onClick={shuffle}>
            Another idea
          </button>
        </>
      }
      panel={
        <>
          <Segmented label="Choose from" name="fp-mode" value={s.mode} options={[{ value: 'ideas', label: 'Good pairs' }, { value: 'own', label: 'Any two' }]} onChange={(mode: Mode) => set({ mode })} />
          {s.mode === 'ideas' ? (
            <div className="flex flex-col gap-1" role="radiogroup" aria-label="Good pairs">
              {IDEAS.map((i) => {
                const fh = fontById(i.head)!;
                const fb = fontById(i.body)!;
                const on = i.head === s.head && i.body === s.body;
                return (
                  <button key={i.head + i.body} type="button" role="radio" aria-checked={on} data-pair={`${i.head}+${i.body}`} className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left ${on ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface hover:border-line-strong'}`} onClick={() => set({ head: i.head, body: i.body })}>
                    <span className="text-[17px] leading-tight whitespace-nowrap text-ink" style={{ fontFamily: live(fh), fontWeight: Math.min(700, fh.max) }}>
                      {fh.name}
                    </span>
                    <span className="text-[13px] whitespace-nowrap text-ink2" style={{ fontFamily: live(fb) }}>
                      {fb.name} · {i.mood}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <FontPick label="Headings" name="fp-head" value={h.id} onChange={(head) => set({ head })} yours={fonts.yours} onAdd={file.open} />
              <FontPick label="Body text" name="fp-body" value={b.id} onChange={(body) => set({ body })} yours={fonts.yours} onAdd={file.open} />
              {fonts.note && <p className="m-0 text-xs text-danger" role="alert">{fonts.note}</p>}
            </>
          )}
          <Slider label="Heading weight" value={hw} min={h.min} max={h.max} step={h.weights ? 100 : 10} onChange={(headWeight) => set({ headWeight })} />
          <Slider label="Body size" value={s.bodySize} min={12} max={24} onChange={(bodySize) => set({ bodySize })} format={(v) => `${v}px`} />
        </>
      }
    >
      {file.input}
      <div className="flex items-center justify-between gap-3">
        <div className="w-[300px]">
          <Segmented label="Sample" hideLabel name="fp-sample" value={s.sample} options={[{ value: 'article', label: 'Article' }, { value: 'landing', label: 'Landing' }, { value: 'card', label: 'Card' }]} onChange={(sample: Sample) => set({ sample })} />
        </div>
        <p className="m-0 text-right text-[13px] text-muted" data-names>
          {h.name} + {b.name}
        </p>
      </div>
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={420} options={['light', 'dark']} style={{ alignItems: 'flex-start', justifyContent: 'flex-start' }}>
        <div className="w-full max-w-[680px] pt-4" style={{ color: ink }} data-preview>
          {s.sample === 'article' && (
            <article>
              <p className="m-0 mb-2 text-[13px] tracking-wide uppercase" style={{ ...B, fontSize: 13, color: soft }}>
                Field notes
              </p>
              <h1 className="m-0 mb-3 text-[40px] leading-[1.1]" style={H} data-head>
                Small gardens make the best weekends
              </h1>
              <p className="m-0 mb-4" style={{ ...B, color: soft, fontSize: s.bodySize + 2 }}>
                A few pots on a balcony can feed you herbs all summer and give you a quiet hour every morning.
              </p>
              <p className="m-0 mb-4" style={B} data-body>
                Start with what you cook most. Basil, mint and coriander grow fast, forgive missed watering and taste far better than the bunches from the shop. Give them six hours of sun, a pot with a hole in the bottom and a handful of compost each month.
              </p>
              <h2 className="m-0 mb-2 text-[26px] leading-tight" style={H}>
                What to plant first
              </h2>
              <p className="m-0" style={B}>
                Choose two or three plants, not ten. Learn how they like their soil before adding more.
              </p>
            </article>
          )}
          {s.sample === 'landing' && (
            <div className="flex flex-col items-start gap-4">
              <h1 className="m-0 text-[48px] leading-[1.05]" style={H} data-head>
                Plan less. Ship more.
              </h1>
              <p className="m-0 max-w-[520px]" style={{ ...B, color: soft, fontSize: s.bodySize + 2 }} data-body>
                One calm place for your team’s work, so the busy part of the week is the doing, not the deciding.
              </p>
              <span className="rounded-lg px-4 py-2.5 text-[15px] text-white" style={{ ...B, fontSize: 15, background: '#0f766e', fontWeight: 600 }}>
                Try it free
              </span>
              <div className="mt-4 grid w-full gap-4 sm:grid-cols-3">
                {[
                  ['Boards', 'See every task and who has it.'],
                  ['Notes', 'Write it once, find it later.'],
                  ['Reports', 'Know what moved this week.'],
                ].map(([t, d]) => (
                  <div key={t}>
                    <h3 className="m-0 mb-1 text-[19px]" style={H}>
                      {t}
                    </h3>
                    <p className="m-0" style={{ ...B, color: soft, fontSize: s.bodySize - 1 }}>
                      {d}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {s.sample === 'card' && (
            <div className="mx-auto flex max-w-[360px] flex-col gap-3 rounded-2xl border p-6" style={{ borderColor: s.bg === 'dark' ? '#3f3f46' : '#e4e4e7', background: s.bg === 'dark' ? '#27272a' : '#ffffff' }}>
              <p className="m-0 text-[13px]" style={{ ...B, fontSize: 13, color: soft }}>
                Recipe · 25 minutes
              </p>
              <h2 className="m-0 text-[30px] leading-tight" style={H} data-head>
                Lemon pepper pasta
              </h2>
              <p className="m-0" style={B} data-body>
                Butter, lemon zest, black pepper and a spoon of the pasta water. Dinner in the time the water takes to boil.
              </p>
            </div>
          )}
        </div>
      </Stage>
      <CodeBox code={text} tabs={[{ value: 'google', label: 'Google Fonts' }, { value: 'npm', label: 'Self-host' }]} tab={s.out} onTab={(out) => set({ out })} />
    </CssTool>
  );
}
