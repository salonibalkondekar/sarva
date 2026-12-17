import type { ReactNode } from 'react';
import { CopyBtn } from '../../ui/calc/kit.tsx';

/** Label / value rows where each value can be copied. */
export function CopyRows({ title, rows, right }: { title?: ReactNode; rows: [string, string, string][]; right?: ReactNode }) {
  return (
    <section className="card overflow-hidden" data-rows>
      {title && (
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
          <h2 className="m-0 text-[13px] font-semibold">{title}</h2>
          {right && <span className="ml-auto">{right}</span>}
        </div>
      )}
      <table className="w-full border-collapse text-[13px]">
        <tbody>
          {rows.map(([k, v, id]) => (
            <tr key={id} className="border-b border-line last:border-b-0" data-row={id}>
              <th scope="row" className="w-40 px-3.5 py-1.5 text-left align-top font-normal whitespace-nowrap text-ink2">{k}</th>
              <td className="px-2 py-1.5 font-mono break-all text-ink" data-v>{v}</td>
              <td className="w-16 px-2 py-1 text-right align-top">{v && <CopyBtn small label="Copy" text={() => v} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** An address in binary with the network bits in the accent colour. */
export function Bits({ bits, prefix, sep }: { bits: string; prefix: number; sep: string }) {
  let seen = 0;
  return (
    <code className="font-mono text-[12.5px] break-all" data-bits>
      {bits.split('').map((c, i) => {
        if (c === sep) return <span key={i} className="text-muted">{c}</span>;
        const net = seen++ < prefix;
        return (
          <span key={i} className={net ? 'text-accent-strong' : 'text-ink2'}>
            {c}
          </span>
        );
      })}
    </code>
  );
}
