import { useMemo, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, TextField } from '../../ui/fields.tsx';
import FaviconWorkspace from './FaviconWorkspace.tsx';
import { textArt, type IconOpts } from './icons.ts';

const FONTS = [
  { value: 'system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif', label: 'Sans' },
  { value: 'Georgia, "Times New Roman", serif', label: 'Serif' },
  { value: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', label: 'Mono' },
  { value: '"Segoe Script", "Brush Script MT", cursive', label: 'Script' },
];

export default function TextFavicon() {
  const [text, setText] = useState('S');
  const [color, setColor] = useState('#ffffff');
  const [font, setFont] = useState(FONTS[0].value);
  const [weight, setWeight] = useState(800);
  const [opts, setOpts] = useState<IconOpts>({ fit: 'fit', padding: 16, bg: '#0f766e', shape: 'rounded' });
  const art = useMemo(() => textArt(text, { color, font, weight }), [text, color, font, weight]);
  return (
    <FaviconWorkspace
      art={art}
      opts={opts}
      setOpts={setOpts}
      zipName="favicon.zip"
      extra={
        <>
          <TextField label="Letters or emoji" value={text} onChange={(v) => setText([...v].slice(0, 4).join(''))} hint="Up to 4 characters, e.g. S, AB or 🚀." />
          <Segmented label="Font" name="font" columns={4} value={font} onChange={setFont} options={FONTS} />
          <Segmented label="Weight" name="weight" value={weight} onChange={setWeight} options={[{ value: 400, label: 'Regular' }, { value: 600, label: 'Semibold' }, { value: 800, label: 'Heavy' }]} />
          <ColorField label="Letter colour" value={color} onChange={setColor} />
        </>
      }
    />
  );
}
