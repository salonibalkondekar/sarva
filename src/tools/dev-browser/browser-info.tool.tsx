import { useEffect, useMemo, useState } from 'react';
import { Answer, CalcLayout, Rows } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { named, parseUA, summary } from '../../lib/dev/useragent.ts';
import { clientHints, type Hints } from './common.tsx';

type Row = [string, string, string];
interface Section {
  id: string;
  title: string;
  rows: Row[];
}

const mq = (q: string) => matchMedia(q).matches;
const yes = (b: boolean) => (b ? 'Yes' : 'No');
const size = (w: number, h: number) => `${Math.round(w)} × ${Math.round(h)}`;

function bytes(n: number): string {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
}

function gpu(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'No WebGL';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return r.replace(/^ANGLE \((.*)\)$/, '$1');
  } catch {
    return 'Hidden';
  }
}

function features(): [string, boolean][] {
  const w = window as unknown as Record<string, unknown>;
  const n = navigator as unknown as Record<string, unknown>;
  const css = (q: string) => {
    try {
      return CSS.supports(q);
    } catch {
      return false;
    }
  };
  let webgl2 = false;
  try {
    webgl2 = !!document.createElement('canvas').getContext('webgl2');
  } catch {
    // stays false
  }
  return [
    ['WebAssembly', typeof WebAssembly === 'object'],
    ['WebGL 2', webgl2],
    ['WebGPU', 'gpu' in n],
    ['Service workers', 'serviceWorker' in n],
    ['Push messages', 'PushManager' in w],
    ['Notifications', 'Notification' in w],
    ['WebRTC', 'RTCPeerConnection' in w],
    ['WebTransport', 'WebTransport' in w],
    ['WebCodecs', 'VideoEncoder' in w],
    ['Share sheet', 'share' in n],
    ['Clipboard', 'clipboard' in n],
    ['Location', 'geolocation' in n],
    ['Bluetooth', 'bluetooth' in n],
    ['USB', 'usb' in n],
    ['Serial ports', 'serial' in n],
    ['Game controllers', 'getGamepads' in n],
    ['MIDI', 'requestMIDIAccess' in n],
    ['Open and save files', 'showOpenFilePicker' in w],
    ['Passkeys', 'PublicKeyCredential' in w],
    ['Payment Request', 'PaymentRequest' in w],
    ['Speech to text', 'SpeechRecognition' in w || 'webkitSpeechRecognition' in w],
    ['Text to speech', 'speechSynthesis' in w],
    ['Keep screen on', 'wakeLock' in n],
    ['Vibration', 'vibrate' in n],
    ['Eye dropper', 'EyeDropper' in w],
    ['Compression streams', 'CompressionStream' in w],
    ['View transitions', 'startViewTransition' in document],
    ['Popover', 'popover' in HTMLElement.prototype],
    ['CSS :has()', css('selector(:has(a))')],
    ['Container queries', css('container-type: inline-size')],
    ['CSS nesting', css('selector(&)')],
    ['Anchor positioning', css('anchor-name: --a')],
  ];
}

interface Slow {
  hints: Hints | null;
  gpu: string;
  storage: string;
}

function gather(slow: Slow | null): Section[] {
  const u = parseUA(navigator.userAgent);
  const h = slow?.hints;
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean }; globalPrivacyControl?: boolean };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const off = -new Date().getTimezoneOffset();
  const utc = `UTC${off >= 0 ? '+' : '−'}${String(Math.floor(Math.abs(off) / 60)).padStart(2, '0')}:${String(Math.abs(off) % 60).padStart(2, '0')}`;
  const h12 = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12;
  const dpr = devicePixelRatio;
  const c = n.connection;
  const orient = screen.orientation?.type ?? '';
  return [
    {
      id: 'browser',
      title: 'Browser',
      rows: [
        ['Browser', h?.main || named(u.browser) || 'Unknown', 'browser'],
        ['Engine', named(u.engine), 'engine'],
        ['System', h?.system || named(u.os) || 'Unknown', 'system'],
        ['Device', u.device.type + (h?.model ? ` · ${h.model}` : u.device.model ? ` · ${u.device.model}` : ''), 'device'],
        ['Processor', h?.cpu || u.cpu || 'Not shared', 'cpu'],
        ['Cookies', n.cookieEnabled ? 'Allowed' : 'Blocked', 'cookies'],
        ['Do Not Track', n.doNotTrack === '1' ? 'On' : 'Off', 'dnt'],
        ['Global Privacy Control', n.globalPrivacyControl ? 'On' : 'Off', 'gpc'],
        ['Built-in PDF viewer', yes(!!n.pdfViewerEnabled), 'pdf'],
        ['Run by automation', yes(!!n.webdriver), 'webdriver'],
      ],
    },
    {
      id: 'screen',
      title: 'Screen',
      rows: [
        ['Screen', size(screen.width, screen.height), 'screen'],
        ['Screen in pixels', size(screen.width * dpr, screen.height * dpr), 'pixels'],
        ['Window', size(innerWidth, innerHeight), 'viewport'],
        ['Pixel ratio', `${+dpr.toFixed(2)}×`, 'dpr'],
        ['Colour depth', `${screen.colorDepth}-bit`, 'depth'],
        ['Colour range', mq('(color-gamut: rec2020)') ? 'Rec. 2020' : mq('(color-gamut: p3)') ? 'Display P3 (wide)' : 'sRGB', 'gamut'],
        ['HDR', yes(mq('(dynamic-range: high)')), 'hdr'],
        ['Orientation', orient ? (orient.startsWith('portrait') ? 'Portrait' : 'Landscape') + (orient.endsWith('secondary') ? ', flipped' : '') : '', 'orientation'],
        ['Pointer', mq('(pointer: fine)') ? 'Mouse or trackpad' : mq('(pointer: coarse)') ? 'Touch' : 'None', 'pointer'],
        ['Hover', yes(mq('(hover: hover)')), 'hover'],
        ['Touch points', String(n.maxTouchPoints), 'touch'],
      ],
    },
    {
      id: 'prefs',
      title: 'Settings',
      rows: [
        ['Colour scheme', mq('(prefers-color-scheme: dark)') ? 'Dark' : 'Light', 'scheme'],
        ['Reduce motion', yes(mq('(prefers-reduced-motion: reduce)')), 'motion'],
        ['Contrast', mq('(prefers-contrast: more)') ? 'More' : mq('(prefers-contrast: less)') ? 'Less' : 'Normal', 'contrast'],
        ['Forced colours', mq('(forced-colors: active)') ? 'On' : 'Off', 'forced'],
        ['Reduce transparency', yes(mq('(prefers-reduced-transparency: reduce)')), 'transparency'],
        ['Languages', n.languages.join(', '), 'languages'],
        ['Time zone', `${tz} (${utc})`, 'tz'],
        ['Clock', h12 ? '12-hour' : '24-hour', 'clock'],
        ['Dates look like', new Date().toLocaleDateString(undefined, { dateStyle: 'medium' }), 'date'],
        ['Numbers look like', (1234567.89).toLocaleString(), 'number'],
      ],
    },
    {
      id: 'hardware',
      title: 'Hardware and network',
      rows: [
        ['CPU threads', String(n.hardwareConcurrency ?? 'Not shared'), 'threads'],
        ['Memory', n.deviceMemory ? `${n.deviceMemory} GB or more` : 'Not shared', 'memory'],
        ['Graphics', slow?.gpu ?? '…', 'gpu'],
        ['Online', yes(n.onLine), 'online'],
        ['Connection', c?.effectiveType ? `${c.effectiveType.toUpperCase()}${c.downlink ? `, about ${c.downlink} Mb/s` : ''}${c.rtt ? `, ${c.rtt} ms` : ''}` : 'Not shared', 'connection'],
        ['Data saver', c ? yes(!!c.saveData) : 'Not shared', 'savedata'],
        ['Site storage', slow?.storage ?? '…', 'storage'],
      ],
    },
  ];
}

function report(sections: Section[], feats: [string, boolean][]): string {
  const out = [`User agent: ${navigator.userAgent}`, ''];
  for (const s of sections) out.push(`## ${s.title}`, ...s.rows.filter((r) => r[1]).map(([k, v]) => `${k}: ${v}`), '');
  out.push('## Features', `Yes: ${feats.filter((f) => f[1]).map((f) => f[0]).join(', ')}`, `No: ${feats.filter((f) => !f[1]).map((f) => f[0]).join(', ') || 'none'}`);
  return out.join('\n');
}

export default function BrowserInfo() {
  const [, setTick] = useState(0);
  const [slow, setSlow] = useState<Slow | null>(null);
  const feats = useMemo(features, []);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const queries = ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)', '(prefers-contrast: more)', '(forced-colors: active)', '(pointer: fine)', '(dynamic-range: high)', '(resolution: 2dppx)'].map((q) => matchMedia(q));
    queries.forEach((q) => q.addEventListener('change', bump));
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener('change', bump);
    for (const e of ['resize', 'online', 'offline', 'languagechange']) addEventListener(e, bump);
    screen.orientation?.addEventListener('change', bump);
    let alive = true;
    Promise.all([
      clientHints(),
      navigator.storage?.estimate?.().then((e) => `${bytes(e.usage ?? 0)} used of ${bytes(e.quota ?? 0)}`).catch(() => 'Not shared') ?? Promise.resolve('Not shared'),
    ]).then(([hints, storage]) => alive && setSlow({ hints, gpu: gpu(), storage }));
    return () => {
      alive = false;
      queries.forEach((q) => q.removeEventListener('change', bump));
      conn?.removeEventListener('change', bump);
      for (const e of ['resize', 'online', 'offline', 'languagechange']) removeEventListener(e, bump);
      screen.orientation?.removeEventListener('change', bump);
    };
  }, []);

  const sections = gather(slow);
  const u = parseUA(navigator.userAgent);
  const head = slow?.hints?.system ? `${summary({ ...u, os: null })} on ${slow.hints.system}` : summary(u);
  const saveJson = () => {
    const data = {
      userAgent: navigator.userAgent,
      ...Object.fromEntries(sections.map((s) => [s.id, Object.fromEntries(s.rows.map(([, v, id]) => [id, v]))])),
      features: Object.fromEntries(feats),
    };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'browser-info.json');
  };

  return (
    <CalcLayout
      wide
      copy={() => report(gather(slow), feats)}
      copyLabel="Copy report"
      actions={
        <button type="button" className="btn" onClick={saveJson}>
          <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
          Save JSON
        </button>
      }
    >
      <Answer label="You’re using" value={<span data-summary>{head}</span>} sub={<span data-sub>{`${u.device.type} · window ${size(innerWidth, innerHeight)} · ${mq('(prefers-color-scheme: dark)') ? 'dark' : 'light'} mode`}</span>} />
      <section className="card px-3.5 py-2 text-[12.5px] font-mono break-all text-ink2" data-ua>
        {navigator.userAgent}
      </section>
      <div className="grid gap-3 md:grid-cols-2">
        {sections.map((s) => (
          <div key={s.id} data-section={s.id}>
            <Rows title={s.title} rows={s.rows.filter((r) => r[1])} />
          </div>
        ))}
      </div>
      <section className="card p-3.5" data-features>
        <h2 className="m-0 mb-2 text-[13px] font-semibold">
          Features <span className="font-normal text-muted">{`${feats.filter((f) => f[1]).length} of ${feats.length}`}</span>
        </h2>
        <ul className="m-0 grid list-none gap-x-3 gap-y-1 p-0 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
          {feats.map(([name, ok]) => (
            <li key={name} className={`flex items-center gap-1.5 whitespace-nowrap ${ok ? 'text-ink' : 'text-muted'}`} data-feature={name} data-ok={ok ? '1' : '0'}>
              <Icon d={ok ? 'M5 12l5 5 9-10' : 'M6 6l12 12M18 6L6 18'} size={14} />
              {name}
            </li>
          ))}
        </ul>
      </section>
    </CalcLayout>
  );
}
