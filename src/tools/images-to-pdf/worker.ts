import { buildPdf, type PdfOptions, type PreparedImage } from './engine.ts';

export interface BuildRequest {
  images: { buffer: ArrayBuffer; kind: 'jpg' | 'png' }[];
  opts: PdfOptions;
}
export type BuildReply =
  | { type: 'progress'; done: number; total: number }
  | { type: 'done'; buffer: ArrayBuffer }
  | { type: 'error'; message: string };

const ctx = self as unknown as { postMessage(msg: BuildReply, transfer?: Transferable[]): void };

self.onmessage = async (e: MessageEvent<BuildRequest>) => {
  try {
    const images: PreparedImage[] = e.data.images.map((i) => ({ bytes: new Uint8Array(i.buffer), kind: i.kind }));
    const out = await buildPdf(images, e.data.opts, (done, total) => ctx.postMessage({ type: 'progress', done, total }));
    const buffer = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
    ctx.postMessage({ type: 'done', buffer }, [buffer]);
  } catch (err) {
    ctx.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
