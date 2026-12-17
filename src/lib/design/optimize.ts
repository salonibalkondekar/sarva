// SVG optimising with SVGO, in a worker. The options are Sarva's own short list.

import type { Config, PluginConfig } from 'svgo/browser';

export interface OptimizeOpts {
  /** Decimal places kept in numbers. */
  precision: number;
  keepViewBox: boolean;
  removeSize: boolean;
  keepIds: boolean;
  keepTitle: boolean;
  keepEditorData: boolean;
  mergePaths: boolean;
  shapesToPaths: boolean;
  removeScripts: boolean;
  pretty: boolean;
}

export const OPT_START: OptimizeOpts = { precision: 3, keepViewBox: true, removeSize: false, keepIds: false, keepTitle: true, keepEditorData: false, mergePaths: true, shapesToPaths: true, removeScripts: true, pretty: false };

export function svgoConfig(o: OptimizeOpts): Config {
  const plugins: PluginConfig[] = [
    {
      name: 'preset-default',
      params: {
        floatPrecision: o.precision,
        overrides: {
          cleanupIds: o.keepIds ? false : {},
          removeDesc: o.keepTitle ? false : {},
          removeEditorsNSData: o.keepEditorData ? false : {},
          mergePaths: o.mergePaths ? {} : false,
          convertShapeToPath: o.shapesToPaths ? {} : false,
        },
      },
    } as PluginConfig,
  ];
  if (!o.keepViewBox) plugins.push('removeViewBox');
  if (o.removeSize) plugins.push('removeDimensions');
  if (!o.keepTitle) plugins.push('removeTitle');
  if (o.removeScripts) plugins.push('removeScripts');
  return { multipass: true, floatPrecision: o.precision, plugins, js2svg: o.pretty ? { pretty: true, indent: 2 } : undefined };
}

let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, { ok: (s: string) => void; fail: (e: Error) => void }>();

/** Stop the worker and fail everything still waiting on it. */
function reset(msg: string) {
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) w.fail(new Error(msg));
  waiting.clear();
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./svgo.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; data?: string; error?: string }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.error !== undefined) w.fail(new Error(e.data.error));
      else w.ok(e.data.data!);
    };
    worker.onerror = () => reset('The optimiser stopped working on this file.');
  }
  return worker;
}

/** Optimise SVG text. Gives up after the time limit so a pathological file can't hang the page. */
export function optimizeSvg(text: string, o: OptimizeOpts, timeout = 30000): Promise<string> {
  const id = ++next;
  return new Promise((ok, fail) => {
    const t = setTimeout(() => reset('This file took too long to optimise.'), timeout);
    waiting.set(id, { ok: (s) => (clearTimeout(t), ok(s)), fail: (e) => (clearTimeout(t), fail(e)) });
    getWorker().postMessage({ id, text, config: svgoConfig(o) });
  });
}
