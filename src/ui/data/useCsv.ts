import { useEffect, useState } from 'react';
import { decodeText, parseCsv, square, type Delimiter, type Problem } from '../../lib/data/csv.ts';
import { takeHandoff } from '../../lib/handoff.ts';

export interface CsvFile {
  id: number;
  file: File;
  text: string;
  encoding: string;
  rows: string[][];
  delimiter: Delimiter;
  problems: Problem[];
}
let nextId = 0;

export const CSV_ACCEPT = '.csv,.tsv,.txt,.tab,.psv,text/csv,text/tab-separated-values,text/plain';

/** CSV files opened and parsed; parsed again when the separator choice changes. */
export function useCsvFiles(sep: Delimiter | 'auto', multiple = true) {
  const [files, setFiles] = useState<CsvFile[]>([]);
  const [error, setError] = useState('');
  const add = async (list: File[]) => {
    setError('');
    const fresh: CsvFile[] = [];
    for (const file of list) {
      if (file.size > 300 * 1024 * 1024) {
        setError(`${file.name} is over 300 MB, too big to open in a browser tab.`);
        continue;
      }
      const { text, encoding } = decodeText(new Uint8Array(await file.arrayBuffer()));
      const p = parseCsv(text, sep === 'auto' ? undefined : sep);
      fresh.push({ id: (nextId += 1), file, text, encoding, rows: square(p.rows), delimiter: p.delimiter, problems: p.problems });
    }
    setFiles((prev) => (multiple ? [...prev, ...fresh] : fresh.slice(0, 1)));
  };
  useEffect(() => {
    setFiles((prev) =>
      prev.map((f) => {
        const p = parseCsv(f.text, sep === 'auto' ? undefined : sep);
        return { ...f, rows: square(p.rows), delimiter: p.delimiter, problems: p.problems };
      }),
    );
  }, [sep]);
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) void add(f);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { files, setFiles, add, error, remove: (id: number) => setFiles((p) => p.filter((f) => f.id !== id)) };
}
