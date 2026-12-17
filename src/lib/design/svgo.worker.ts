// Runs SVGO away from the page, so a huge or hostile file can't freeze it.
import { optimize, type Config } from 'svgo/browser';

self.onmessage = (e: MessageEvent<{ id: number; text: string; config: Config }>) => {
  const { id, text, config } = e.data;
  try {
    const r = optimize(text, config);
    (self as unknown as Worker).postMessage({ id, data: r.data });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
