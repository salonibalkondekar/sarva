// Runs regular expressions away from the page, so a pattern that never finishes can be stopped.

export interface RxMatch {
  index: number;
  end: number;
  text: string;
  groups: (string | null)[];
  named: Record<string, string | null>;
}
export type RxReq = { id: number; pattern: string; flags: string; text: string; op: 'match' | 'replace' | 'split'; replace?: string; limit?: number };
export type RxRes = { id: number; error?: string; matches?: RxMatch[]; total?: number; result?: string; parts?: string[] };

self.onmessage = (e: MessageEvent<RxReq>) => {
  const { id, pattern, flags, text, op, replace = '', limit = 10000 } = e.data;
  let re: RegExp;
  try {
    re = new RegExp(pattern, flags);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /, '') } satisfies RxRes);
    return;
  }
  if (op === 'replace') {
    (self as unknown as Worker).postMessage({ id, result: text.replace(re, replace) } satisfies RxRes);
    return;
  }
  if (op === 'split') {
    (self as unknown as Worker).postMessage({ id, parts: text.split(re) } satisfies RxRes);
    return;
  }
  const matches: RxMatch[] = [];
  let total = 0;
  const take = (m: RegExpExecArray) => {
    total += 1;
    if (matches.length < limit) matches.push({ index: m.index, end: m.index + m[0].length, text: m[0], groups: m.slice(1).map((g) => g ?? null), named: m.groups ? Object.fromEntries(Object.entries(m.groups).map(([k, v]) => [k, v ?? null])) : {} });
  };
  if (re.global || re.sticky) {
    re.lastIndex = 0;
    for (;;) {
      const m = re.exec(text);
      if (!m) break;
      take(m);
      if (m[0] === '') re.lastIndex += 1;
      if (!re.global && re.sticky && m[0] === '') break;
    }
  } else {
    const m = re.exec(text);
    if (m) take(m);
  }
  (self as unknown as Worker).postMessage({ id, matches, total } satisfies RxRes);
};
