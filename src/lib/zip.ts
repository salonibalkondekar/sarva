import { zip, unzip, type Zippable } from 'fflate';

export interface OutFile {
  name: string;
  blob: Blob;
}

/** Packs files into one ZIP. Names are made unique. */
export async function zipFiles(files: OutFile[]): Promise<Blob> {
  const data: Zippable = {};
  const used = new Set<string>();
  for (const f of files) {
    let name = f.name;
    let n = 2;
    while (used.has(name)) {
      const dot = f.name.lastIndexOf('.');
      name = dot > 0 ? `${f.name.slice(0, dot)} (${n})${f.name.slice(dot)}` : `${f.name} (${n})`;
      n += 1;
    }
    used.add(name);
    const already = /\.(jpe?g|png|webp|zip|docx|xlsx|pptx|gz)$/i.test(name);
    data[name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: already ? 0 : 6 }];
  }
  const bytes = await new Promise<Uint8Array>((resolve, reject) => zip(data, (err, out) => (err ? reject(err) : resolve(out))));
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

export function unzipBytes(bytes: Uint8Array): Promise<Record<string, Uint8Array>> {
  return new Promise((resolve, reject) => unzip(bytes, (err, out) => (err ? reject(err) : resolve(out))));
}
