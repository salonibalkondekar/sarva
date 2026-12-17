// Shared by the browser tools: what the browser says about itself in client hints.

export interface Hints {
  brands: string;
  full: string;
  /** The browser's own name and full version, without Chromium. */
  main: string;
  system: string;
  cpu: string;
  model: string;
  mobile: boolean;
}

interface UAData {
  brands: { brand: string; version: string }[];
  mobile: boolean;
  platform: string;
  getHighEntropyValues(h: string[]): Promise<Record<string, unknown>>;
}

const real = (b: { brand: string }) => !/Not.?A.?Brand/i.test(b.brand);

function systemName(platform: string, v: string): string {
  const major = parseInt(v, 10);
  if (platform === 'Windows' && v) return major >= 13 ? 'Windows 11' : major > 0 ? 'Windows 10' : 'Windows 7, 8 or 8.1';
  if (platform === 'macOS' && v) return `macOS ${v.replace(/\.0$/, '')}`;
  return [platform, v].filter(Boolean).join(' ');
}

/** null when the browser has no client hints (Firefox, Safari). */
export async function clientHints(): Promise<Hints | null> {
  const d = (navigator as Navigator & { userAgentData?: UAData }).userAgentData;
  if (!d) return null;
  let hi: Record<string, unknown> = {};
  try {
    hi = await d.getHighEntropyValues(['architecture', 'bitness', 'model', 'platformVersion', 'fullVersionList', 'wow64']);
  } catch {
    // the low-entropy values are still worth showing
  }
  const list = (hi.fullVersionList as { brand: string; version: string }[] | undefined)?.filter(real) ?? [];
  const full = list.map((b) => `${b.brand} ${b.version}`).join(', ');
  const top = list.find((b) => b.brand !== 'Chromium') ?? list[0];
  const arch = String(hi.architecture ?? '');
  const bits = String(hi.bitness ?? '');
  const cpu = arch ? `${arch === 'x86' && bits === '64' ? 'x64' : arch === 'arm' && bits === '64' ? 'ARM 64-bit' : arch}${hi.wow64 ? ' (32-bit browser)' : ''}` : '';
  return {
    brands: d.brands.filter(real).map((b) => `${b.brand} ${b.version}`).join(', '),
    full,
    main: top ? `${top.brand} ${top.version}` : '',
    system: systemName(d.platform, String(hi.platformVersion ?? '')),
    cpu,
    model: String(hi.model ?? ''),
    mobile: d.mobile,
  };
}
