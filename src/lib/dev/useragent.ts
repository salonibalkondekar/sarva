// Reads a User-Agent string: browser, engine, operating system, device, CPU,
// and the bots and command-line tools that send their own.

export type DeviceType = 'Desktop' | 'Phone' | 'Tablet' | 'TV' | 'Console' | 'Headset' | 'Bot' | 'Tool';

export interface Named {
  name: string;
  version: string;
}

export interface UaInfo {
  browser: Named | null;
  engine: Named | null;
  os: Named | null;
  device: { type: DeviceType; vendor: string; model: string };
  cpu: string;
  bot: { name: string; kind: string } | null;
  tool: Named | null;
  /** Things the string can't say, or says wrongly. */
  notes: string[];
}

const BOTS: [string, RegExp, string][] = [
  ['Googlebot', /Googlebot(?:-Image|-Video|-News)?/, 'Google search crawler'],
  ['Google Inspection Tool', /Google-InspectionTool/, 'Google Search Console test'],
  ['AdsBot-Google', /AdsBot-Google/, 'Google Ads checker'],
  ['Google AdSense', /Mediapartners-Google/, 'Google AdSense crawler'],
  ['Storebot-Google', /Storebot-Google/, 'Google Shopping crawler'],
  ['Google Read Aloud', /Google-Read-Aloud/, 'Google text-to-speech fetcher'],
  ['Lighthouse', /Chrome-Lighthouse/, 'Page speed audit'],
  ['Bingbot', /bingbot/i, 'Bing search crawler'],
  ['Bing preview', /BingPreview/, 'Bing preview fetcher'],
  ['DuckDuckBot', /DuckDuckBot/, 'DuckDuckGo crawler'],
  ['Baiduspider', /Baiduspider/, 'Baidu search crawler'],
  ['YandexBot', /YandexBot|YandexImages|YandexMobileBot/, 'Yandex search crawler'],
  ['Applebot', /Applebot/, 'Apple search (Siri, Spotlight) crawler'],
  ['Facebook link preview', /facebookexternalhit|facebookcatalog/, 'Link preview fetcher'],
  ['Meta AI crawler', /meta-externalagent|meta-externalfetcher/, 'AI crawler'],
  ['Twitterbot', /Twitterbot/, 'Link preview fetcher'],
  ['LinkedInBot', /LinkedInBot/, 'Link preview fetcher'],
  ['Slackbot', /Slackbot|Slack-ImgProxy/, 'Link preview fetcher'],
  ['Discordbot', /Discordbot/, 'Link preview fetcher'],
  ['TelegramBot', /TelegramBot/, 'Link preview fetcher'],
  ['WhatsApp', /^WhatsApp\//, 'Link preview fetcher'],
  ['Pinterestbot', /Pinterestbot|Pinterest\//, 'Pinterest crawler'],
  ['Redditbot', /redditbot/, 'Link preview fetcher'],
  ['GPTBot', /GPTBot/, 'OpenAI training crawler'],
  ['ChatGPT-User', /ChatGPT-User/, 'Fetches pages for a ChatGPT user'],
  ['OAI-SearchBot', /OAI-SearchBot/, 'OpenAI search crawler'],
  ['ClaudeBot', /ClaudeBot/, 'Anthropic training crawler'],
  ['Claude-User', /Claude-User/, 'Fetches pages for a Claude user'],
  ['Claude-SearchBot', /Claude-SearchBot/, 'Anthropic search crawler'],
  ['anthropic-ai', /anthropic-ai/, 'Anthropic crawler'],
  ['PerplexityBot', /PerplexityBot/, 'Perplexity search crawler'],
  ['Perplexity-User', /Perplexity-User/, 'Fetches pages for a Perplexity user'],
  ['CCBot', /CCBot/, 'Common Crawl (open web archive)'],
  ['Bytespider', /Bytespider/, 'ByteDance crawler'],
  ['Amazonbot', /Amazonbot/, 'Amazon crawler'],
  ['AhrefsBot', /AhrefsBot|AhrefsSiteAudit/, 'SEO crawler'],
  ['SemrushBot', /SemrushBot/, 'SEO crawler'],
  ['MJ12bot', /MJ12bot/, 'SEO crawler (Majestic)'],
  ['DotBot', /DotBot/, 'SEO crawler (Moz)'],
  ['PetalBot', /PetalBot/, 'Huawei search crawler'],
  ['SeznamBot', /SeznamBot/, 'Seznam search crawler'],
  ['Sogou', /Sogou/, 'Sogou search crawler'],
  ['Internet Archive', /ia_archiver|archive\.org_bot/, 'Web archive crawler'],
  ['UptimeRobot', /UptimeRobot/, 'Uptime monitor'],
  ['Pingdom', /Pingdom/, 'Uptime monitor'],
];

const TOOLS: [string, RegExp][] = [
  ['curl', /^curl\/([\w.-]+)/],
  ['Wget', /^Wget\/([\w.-]+)/i],
  ['Python requests', /python-requests\/([\w.]+)/],
  ['Python urllib', /Python-urllib\/([\w.]+)/],
  ['Python httpx', /python-httpx\/([\w.]+)/],
  ['Python aiohttp', /aiohttp\/([\w.]+)/],
  ['Postman', /PostmanRuntime\/([\w.]+)/],
  ['Insomnia', /insomnia\/([\w.]+)/],
  ['HTTPie', /HTTPie\/([\w.]+)/],
  ['axios', /axios\/([\w.]+)/],
  ['node-fetch', /node-fetch(?:\/([\w.]+))?/],
  ['Node.js', /^node$|^undici$|^Node\.js\/([\w.]+)/],
  ['Deno', /^Deno\/([\w.]+)/],
  ['Bun', /^Bun\/([\w.]+)/],
  ['Go', /Go-http-client\/([\w.]+)/],
  ['OkHttp', /okhttp\/([\w.]+)/],
  ['Java', /^Java(?:-http-client)?\/([\w.]+)/],
  ['Apache HttpClient', /Apache-HttpClient\/([\w.]+)/],
  ['PowerShell', /(?:WindowsPowerShell|PowerShell)\/([\w.]+)/],
  ['Perl', /libwww-perl\/([\w.]+)/],
  ['Guzzle (PHP)', /GuzzleHttp\/([\w.]+)/],
  ['Ruby', /^Ruby$|Faraday v([\w.]+)/],
  ['Dart', /^Dart\/([\w.]+)/],
];

// first match wins, so the ones that also say "Chrome" or "Safari" come first
const BROWSERS: [string, RegExp][] = [
  ['Facebook app', /FBAV\/([\d.]+)/],
  ['Facebook app', /FBAN\//],
  ['Instagram app', /Instagram ([\d.]+)/],
  ['TikTok app', /(?:musical_ly|TikTok)[_ /]?([\d.]*)/],
  ['Snapchat app', /Snapchat\/([\d.]+)/],
  ['LINE app', /\bLine\/([\d.]+)/],
  ['WeChat', /MicroMessenger\/([\d.]+)/],
  ['Electron app', /Electron\/([\d.]+)/],
  ['Meta Quest Browser', /OculusBrowser\/([\d.]+)/],
  ['Edge', /\bEdg(?:e|A|iOS)?\/([\d.]+)/],
  ['Opera', /\b(?:OPR|OPT|OPiOS)\/([\d.]+)/],
  ['Opera Mini', /Opera Mini\/([\d.]+)/],
  ['Opera', /\bOpera[/ ].*?Version\/([\d.]+)/],
  ['Opera', /\bOpera[/ ]([\d.]+)/],
  ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
  ['Yandex Browser', /YaBrowser\/([\d.]+)/],
  ['UC Browser', /UCBrowser\/([\d.]+)/],
  ['Vivaldi', /Vivaldi\/([\d.]+)/],
  ['DuckDuckGo', /\bDdg\/([\d.]+)/],
  ['Amazon Silk', /Silk\/([\d.]+)/],
  ['Firefox', /\b(?:Firefox|FxiOS)\/([\d.]+)/],
  ['Headless Chrome', /HeadlessChrome\/([\d.]+)/],
  ['Chrome', /\bCriOS\/([\d.]+)/],
  ['Android web view', /; wv\).*?Chrome\/([\d.]+)/],
  ['Chromium', /Chromium\/([\d.]+)/],
  ['Chrome', /\bChrome\/([\d.]+)/],
  ['Internet Explorer', /\bMSIE ([\d.]+)/],
  ['Internet Explorer', /Trident\/.*?rv:([\d.]+)/],
  ['Safari', /Version\/([\d.]+).*?Safari\//],
  ['Android browser', /Android.*?Version\/([\d.]+)/],
  ['In-app web view', /(?:iPhone|iPad|iPod).*?AppleWebKit(?!.*Safari)/],
  ['Safari', /Safari\//],
];

const WINDOWS: Record<string, string> = {
  '10.0': '10 or 11',
  '6.3': '8.1',
  '6.2': '8',
  '6.1': '7',
  '6.0': 'Vista',
  '5.2': 'XP x64',
  '5.1': 'XP',
  '5.0': '2000',
};

const dots = (v: string) => v.replace(/_/g, '.');

function firstMatch<T extends [string, RegExp, ...unknown[]]>(list: T[], ua: string): [T, RegExpMatchArray] | null {
  for (const item of list) {
    const m = ua.match(item[1]);
    if (m) return [item, m];
  }
  return null;
}

function readOs(ua: string, notes: string[]): Named | null {
  let m: RegExpMatchArray | null;
  if ((m = ua.match(/Windows Phone(?: OS)? ([\d.]+)/))) return { name: 'Windows Phone', version: m[1] };
  if (/Xbox/.test(ua)) return { name: 'Xbox', version: (ua.match(/Xbox (One|Series [XS])/) ?? [])[1] ?? '' };
  if ((m = ua.match(/Windows NT ([\d.]+)/))) {
    if (m[1] === '10.0') notes.push('Windows 11 still says “Windows NT 10.0”, so this string can’t tell 10 from 11. Client hints can.');
    return { name: 'Windows', version: WINDOWS[m[1]] ?? `NT ${m[1]}` };
  }
  if (/Windows/.test(ua)) return { name: 'Windows', version: '' };
  if ((m = ua.match(/\biPad\b.*? OS ([\d_]+)/))) return { name: 'iPadOS', version: dots(m[1]) };
  if ((m = ua.match(/\b(?:iPhone|iPod)\b.*? OS ([\d_]+)/))) return { name: 'iOS', version: dots(m[1]) };
  if (/AppleTV/.test(ua)) return { name: 'tvOS', version: dots((ua.match(/OS ([\d_]+)/) ?? [])[1] ?? '') };
  if ((m = ua.match(/HarmonyOS[ /]?([\d.]*)/))) return { name: 'HarmonyOS', version: m[1] };
  if ((m = ua.match(/Android[ /]?([\d.]*)/))) return { name: 'Android', version: m[1] };
  if ((m = ua.match(/CrOS \S+ ([\d.]+)/))) return { name: 'ChromeOS', version: m[1] };
  if ((m = ua.match(/Mac OS X ?([\d_.]*)/))) {
    const v = dots(m[1]);
    if (v === '10.15.7' || v === '10.15') notes.push('Browsers stopped updating the Mac version at 10.15, so the real macOS version is hidden.');
    return { name: 'macOS', version: v };
  }
  if (/Macintosh/.test(ua)) return { name: 'macOS', version: '' };
  if ((m = ua.match(/KAIOS\/([\d.]+)/i))) return { name: 'KaiOS', version: m[1] };
  if ((m = ua.match(/Tizen[ /]([\d.]+)/))) return { name: 'Tizen', version: m[1] };
  if ((m = ua.match(/Web0S|webOS/i))) return { name: 'webOS', version: '' };
  if ((m = ua.match(/PlayStation (\d|Vita|Portable)/))) return { name: `PlayStation ${m[1]}`, version: (ua.match(/PlayStation \S+ ([\d.]+)/) ?? [])[1] ?? '' };
  if ((m = ua.match(/Nintendo (Switch|WiiU|3DS)/))) return { name: `Nintendo ${m[1]}`, version: '' };
  if (/Ubuntu/.test(ua)) return { name: 'Ubuntu', version: (ua.match(/Ubuntu\/([\d.]+)/) ?? [])[1] ?? '' };
  if (/Fedora/.test(ua)) return { name: 'Fedora', version: '' };
  if (/Debian/.test(ua)) return { name: 'Debian', version: '' };
  if ((m = ua.match(/(FreeBSD|OpenBSD|NetBSD)/))) return { name: m[1], version: '' };
  if (/Linux|X11/.test(ua)) return { name: 'Linux', version: '' };
  return null;
}

function readEngine(ua: string, os: Named | null): Named | null {
  let m: RegExpMatchArray | null;
  if ((m = ua.match(/\bEdge\/([\d.]+)/))) return { name: 'EdgeHTML', version: m[1] };
  if ((m = ua.match(/Trident\/([\d.]+)/))) return { name: 'Trident', version: m[1] };
  if ((m = ua.match(/Presto\/([\d.]+)/))) return { name: 'Presto', version: m[1] };
  const webkit = ua.match(/AppleWebKit\/([\d.]+)/);
  if (os && (os.name === 'iOS' || os.name === 'iPadOS') && webkit) return { name: 'WebKit', version: webkit[1] };
  if ((m = ua.match(/rv:([\d.]+)\) Gecko\/\d/))) return { name: 'Gecko', version: m[1] };
  if ((m = ua.match(/Chrome\/(\d+)/)) && +m[1] >= 28) return { name: 'Blink', version: m[1] };
  if (webkit) return { name: 'WebKit', version: webkit[1] };
  return null;
}

const VENDORS: [RegExp, string][] = [
  [/^(?:SM-|SAMSUNG|GT-|SCH-|SGH-)/i, 'Samsung'],
  [/^(?:Pixel|Nexus)/, 'Google'],
  [/^(?:Redmi|POCO|Mi |MI |Xiaomi)/i, 'Xiaomi'],
  [/^moto/i, 'Motorola'],
  [/^(?:ONEPLUS|OnePlus)/i, 'OnePlus'],
  [/^(?:HUAWEI|Honor)/i, 'Huawei'],
  [/^Nokia/i, 'Nokia'],
  [/^(?:LG-|LM-)/, 'LG'],
  [/^CPH\d/, 'OPPO'],
  [/^vivo/i, 'vivo'],
  [/^RMX\d/, 'realme'],
  [/^(?:KF[A-Z]{2,4}|AFT)/, 'Amazon'],
];

function readDevice(ua: string, os: Named | null, notes: string[]): { type: DeviceType; vendor: string; model: string } {
  let vendor = '';
  let model = '';
  if (/iPhone/.test(ua)) [vendor, model] = ['Apple', 'iPhone'];
  else if (/iPad/.test(ua)) [vendor, model] = ['Apple', 'iPad'];
  else if (/iPod/.test(ua)) [vendor, model] = ['Apple', 'iPod touch'];
  else if (/Macintosh/.test(ua)) [vendor, model] = ['Apple', 'Mac'];
  else if (os?.name === 'Android') {
    const m = ua.match(/Android[ /]?[\d.]*;(?: [a-z]{2}[-_][a-zA-Z]{2};)? ([^;)]+?)(?: Build\/[^;)]*)?[;)]/);
    if (m) {
      model = m[1].trim();
      if (model === 'K') {
        model = '';
        notes.push('“Android 10; K” is what Chrome sends for every Android phone now: the real Android version and model are hidden.');
      } else vendor = VENDORS.find(([re]) => re.test(model))?.[1] ?? '';
    }
  }
  if (/Xbox|PlayStation|Nintendo/.test(ua)) return { type: 'Console', vendor: /Xbox/.test(ua) ? 'Microsoft' : /PlayStation/.test(ua) ? 'Sony' : 'Nintendo', model };
  if (/OculusBrowser|Quest|Pico/.test(ua)) return { type: 'Headset', vendor: /Pico/.test(ua) ? 'Pico' : 'Meta', model };
  if (/SmartTV|SMART-TV|Tizen.*TV|Web0S|webOS.*TV|AppleTV|CrKey|BRAVIA|HbbTV|\bAFT[A-Z]|GoogleTV|Android TV|\bTV Safari/i.test(ua)) return { type: 'TV', vendor, model };
  if (/iPad|Tablet|Kindle|Silk|PlayBook/.test(ua) || (os?.name === 'Android' && !/Mobile/.test(ua))) return { type: 'Tablet', vendor, model };
  if (/Mobi|iPhone|iPod|Windows Phone|KAIOS|Opera Mini/i.test(ua)) return { type: 'Phone', vendor, model };
  return { type: 'Desktop', vendor, model };
}

function readCpu(ua: string, notes: string[]): string {
  if (/WOW64/.test(ua)) {
    notes.push('WOW64 means a 32-bit browser running on 64-bit Windows.');
    return '64-bit Windows, 32-bit browser';
  }
  if (/x86_64|x64|Win64|amd64/i.test(ua)) return 'x64 (64-bit Intel or AMD)';
  if (/aarch64|arm_?64/i.test(ua)) return 'ARM 64-bit';
  if (/armv\d|armv8l|\barm\b/i.test(ua)) return 'ARM';
  if (/i[3-6]86/.test(ua)) return 'x86 (32-bit)';
  if (/PPC|PowerPC/.test(ua)) return 'PowerPC';
  if (/Intel Mac OS X/.test(ua)) {
    notes.push('Macs with Apple silicon still say “Intel” here, so the chip can’t be told from this string.');
    return 'Intel or Apple silicon';
  }
  return '';
}

export function parseUA(raw: string): UaInfo {
  const ua = raw.trim();
  const notes: string[] = [];
  const botHit = firstMatch(BOTS, ua);
  let bot = botHit ? { name: botHit[0][0], kind: botHit[0][2] } : null;
  if (!bot && /bot\b|crawler|spider|crawl\b|slurp/i.test(ua)) bot = { name: (ua.match(/([\w-]*(?:bot|crawler|spider))\b/i) ?? [])[1] ?? 'Unknown bot', kind: 'Crawler' };
  const toolHit = bot ? null : firstMatch(TOOLS, ua);
  const tool = toolHit ? { name: toolHit[0][0], version: toolHit[1][1] ?? '' } : null;

  const os = readOs(ua, notes);
  if (os?.name === 'Android' && /Android 10; K\)/.test(ua)) os.version = '';
  const engine = readEngine(ua, os);
  const b = firstMatch(BROWSERS, ua);
  let browser: Named | null = b ? { name: b[0][0], version: b[1][1] ?? '' } : null;
  if (tool) browser = null;

  if (browser && /^\d+\.0\.0\.0$/.test(browser.version) && /Chrome|Edge|Opera|Chromium|web view/.test(browser.name)) notes.push('Chromium browsers hide all but the main version (x.0.0.0). The full number comes from client hints.');
  if (browser && /iOS|iPadOS/.test(os?.name ?? '') && browser.name !== 'Safari' && engine?.name === 'WebKit') notes.push('On iPhone and iPad, other browsers are usually built on Safari’s WebKit engine.');
  if (os?.name === 'macOS' && browser?.name === 'Safari' && !/Mobile/.test(ua)) notes.push('An iPad asking for desktop sites sends exactly this, so it may not be a Mac.');
  if (bot) notes.push('Anyone can send this text. To trust a crawler, check its IP address with a reverse DNS lookup.');

  const cpu = readCpu(ua, notes);
  const device = bot ? { type: 'Bot' as const, vendor: '', model: '' } : tool ? { type: 'Tool' as const, vendor: '', model: '' } : readDevice(ua, os, notes);
  return { browser, engine, os, device, cpu, bot, tool, notes };
}

export const named = (n: Named | null) => (n ? `${n.name}${n.version ? ' ' + n.version : ''}` : '');
const major = (v: string) => v.split('.')[0];

/** "Chrome 124 on Windows 10 or 11" */
export function summary(u: UaInfo): string {
  if (u.bot) return u.bot.name;
  if (u.tool) return named(u.tool);
  const b = u.browser ? `${u.browser.name}${u.browser.version ? ' ' + major(u.browser.version) : ''}` : 'Unknown browser';
  return u.os ? `${b} on ${named(u.os)}` : b;
}

export const SAMPLES: { label: string; ua: string }[] = [
  { label: 'Chrome, PC', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
  { label: 'Safari, Mac', ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15' },
  { label: 'iPhone', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' },
  { label: 'Android', ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
  { label: 'Galaxy', ua: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36' },
  { label: 'Firefox, Linux', ua: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' },
  { label: 'Edge', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0' },
  { label: 'iPad', ua: 'Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1' },
  { label: 'Googlebot', ua: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.69 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
  { label: 'curl', ua: 'curl/8.7.1' },
];
