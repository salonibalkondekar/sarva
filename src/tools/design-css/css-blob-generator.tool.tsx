import { useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { blobPath, blobRadius, cssRule, radiusCss } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, DOWNLOAD, Stage, type StageBg } from './common.tsx';

type Kind = 'svg' | 'css';
type Paint = 'solid' | 'gradient';
const START = { kind: 'svg' as Kind, seed: 4321, points: 6, wobble: 65, paint: 'gradient' as Paint, c1: '#8b5cf6', c2: '#ec4899', morph: false, speed: 8, bg: 'light' as StageBg };
const roll = () => Math.floor(Math.random() * 1e9);

const attr = (v: string) => v.replace(/[<>"&]/g, '');

function svgCode(s: typeof START): string {
  const [c1, c2] = [attr(s.c1), attr(s.c2)];
  const d = blobPath(s.seed, s.points, s.wobble);
  const fill = s.paint === 'gradient' ? 'url(#blob-fill)' : c1;
  const defs = s.paint === 'gradient' ? `\n  <defs>\n    <linearGradient id="blob-fill" x1="0" y1="0" x2="1" y2="1">\n      <stop offset="0" stop-color="${c1}"/>\n      <stop offset="1" stop-color="${c2}"/>\n    </linearGradient>\n  </defs>` : '';
  const anim = s.morph ? `\n    <animate attributeName="d" dur="${s.speed}s" repeatCount="indefinite" values="${d};${blobPath(s.seed + 1, s.points, s.wobble)};${blobPath(s.seed + 2, s.points, s.wobble)};${d}"/>\n  ` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">${defs}\n  <path fill="${fill}" d="${d}">${anim}</path>\n</svg>`;
}

function cssCode(s: typeof START): string {
  const r = (k: number) => radiusCss(blobRadius(s.seed + k));
  const bg = s.paint === 'gradient' ? `linear-gradient(135deg, ${s.c1}, ${s.c2})` : s.c1;
  const rules = [cssRule('.blob', ['width: 300px;', 'aspect-ratio: 1;', `background: ${bg};`, `border-radius: ${r(0)};`, s.morph && `animation: blob-morph ${s.speed}s ease-in-out infinite;`])];
  if (s.morph) rules.push(`@keyframes blob-morph {\n  0%, 100% { border-radius: ${r(0)}; }\n  33% { border-radius: ${r(1)}; }\n  66% { border-radius: ${r(2)}; }\n}`);
  return rules.join('\n\n');
}

export default function BlobGenerator() {
  const [s, set, reset] = useSaved('design-blob', START);
  const code = s.kind === 'svg' ? svgCode(s) : cssCode(s);
  const save = () => downloadBlob(new Blob([svgCode(s)], { type: 'image/svg+xml' }), `blob-${s.seed}.svg`);
  return (
    <CssTool
      label="Blob"
      code={() => code}
      copyLabel={s.kind === 'svg' ? 'Copy SVG' : 'Copy CSS'}
      onReset={reset}
      actions={
        <>
          <button type="button" className="btn" onClick={() => set({ seed: roll() })} data-roll>
            New shape
          </button>
          {s.kind === 'svg' && (
            <button type="button" className="btn" onClick={save}>
              <Icon d={DOWNLOAD} />
              Save SVG
            </button>
          )}
        </>
      }
      panel={
        <>
          <Segmented label="Made with" name="bl-kind" value={s.kind} options={[{ value: 'svg', label: 'SVG path' }, { value: 'css', label: 'CSS only' }]} onChange={(kind: Kind) => set({ kind })} />
          {s.kind === 'svg' && (
            <>
              <Slider label="Bumps" value={s.points} min={3} max={12} onChange={(points) => set({ points })} />
              <Slider label="Wobble" value={s.wobble} min={0} max={100} onChange={(wobble) => set({ wobble })} format={(v) => `${v}%`} />
            </>
          )}
          <Segmented label="Fill" name="bl-paint" value={s.paint} options={[{ value: 'solid', label: 'Solid' }, { value: 'gradient', label: 'Gradient' }]} onChange={(paint: Paint) => set({ paint })} />
          <ColorIn compact label={s.paint === 'gradient' ? 'From' : 'Colour'} value={s.c1} onChange={(c1) => set({ c1 })} />
          {s.paint === 'gradient' && <ColorIn compact label="To" value={s.c2} onChange={(c2) => set({ c2 })} />}
          <Check label="Slowly change shape" checked={s.morph} onChange={(morph) => set({ morph })} />
          {s.morph && <Slider label="One loop takes" value={s.speed} min={2} max={30} onChange={(speed) => set({ speed })} format={(v) => `${v}s`} />}
        </>
      }
    >
      {s.kind === 'css' && <style>{cssCode(s).replace(/\.blob\b/g, '.sarva-blob').replace(/blob-morph/g, 'sarva-blob-morph')}</style>}
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={380}>
        {s.kind === 'svg' ? <div className="h-[320px] w-[320px]" dangerouslySetInnerHTML={{ __html: svgCode(s).replace(/blob-fill/g, 'sarva-blob-fill').replace(/ width="400" height="400"/, ' width="100%" height="100%"') }} data-preview /> : <div className="sarva-blob max-w-full" data-preview />}
      </Stage>
      <CodeBox code={code} />
    </CssTool>
  );
}
