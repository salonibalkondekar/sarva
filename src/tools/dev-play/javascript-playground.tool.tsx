import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon } from '../../ui/fields.tsx';
import { CopyBtn, Pane, SaveBtn } from '../../ui/text/kit.tsx';
import { ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { addLine, CodeEditor, consoleBridge, ConsoleView, inspect, useDebounced, type Level, type LogLine } from './common.tsx';

interface S {
  code: string;
  live: boolean;
  limit: '5' | '30' | '0';
}

const START = `const people = [
  { name: 'Asha', age: 31, city: 'Pune' },
  { name: 'Liam', age: 27, city: 'Cork' },
  { name: 'Mei', age: 35, city: 'Taipei' },
];

console.table(people);

const average = people.reduce((sum, p) => sum + p.age, 0) / people.length;
console.log('Average age:', average);

const byCity = new Map(people.map((p) => [p.city, p.name]));
console.log(byCity);

await new Promise((done) => setTimeout(done, 200));
console.info('Top-level await works too.');
`;

// The worker: console bridge, then run each message as the body of an async function.
// Lines reported by the engine are 2 below the user's (the function header), hence the -2.
const WORKER = `${consoleBridge('postMessage')}
var inspect=${inspect.toString()};
self.onmessage=async function(e){
  var t0=performance.now();
  try{
    var AF=Object.getPrototypeOf(async function(){}).constructor;
    var r=await new AF(e.data)();
    if(r!==undefined)postMessage({__sarva:1,level:'result',text:inspect(r)});
    postMessage({__done:1,ms:performance.now()-t0});
  }catch(err){
    var m=/<anonymous>:(\\d+):(\\d+)/.exec(String(err&&err.stack||''));
    var where=m&&!(err instanceof SyntaxError)?' (line '+(Number(m[1])-2)+')':'';
    postMessage({__sarva:1,level:'error',text:(err&&err.name?err.name+': '+err.message:inspect(err))+where});
    postMessage({__done:1,ms:performance.now()-t0,failed:1});
  }
};`;

type Status = { state: 'idle' } | { state: 'running' } | { state: 'done'; ms: number; failed: boolean } | { state: 'stopped'; why: string };

export default function JavascriptPlayground() {
  const [s, set, reset] = useSaved<S>('dev-play-js', { code: START, live: true, limit: '5' });
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stop = (why?: string) => {
    worker.current?.terminate();
    worker.current = null;
    clearTimeout(timer.current);
    if (why) setStatus({ state: 'stopped', why });
  };

  const run = () => {
    stop();
    setLogs([]);
    if (!s.code.trim()) return setStatus({ state: 'idle' });
    // a data: address gives the worker an origin of its own, so the code can't reach this site's storage
    const w = new Worker(`data:text/javascript;charset=utf-8,${encodeURIComponent(WORKER)}`);
    worker.current = w;
    setStatus({ state: 'running' });
    w.onmessage = (e) => {
      const d = e.data;
      if (d?.__done) {
        clearTimeout(timer.current);
        setStatus({ state: 'done', ms: d.ms, failed: !!d.failed });
      } else if (d?.__sarva) setLogs((l) => (d.level === 'clear' ? [] : addLine(l, d.level as Level, d.text)));
    };
    w.onerror = (e) => {
      e.preventDefault();
      setLogs((l) => addLine(l, 'error', e.message || 'The code could not run.'));
      setStatus({ state: 'done', ms: 0, failed: true });
    };
    if (s.limit !== '0') timer.current = setTimeout(() => stop(`Stopped after ${s.limit} s. Is there a loop that never ends?`), Number(s.limit) * 1000);
    w.postMessage(s.code);
  };

  useDebounced(run, [s.code], 700, s.live);
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const info =
    status.state === 'running' ? 'Running…' : status.state === 'done' ? `${status.failed ? 'Failed' : 'Finished'} in ${status.ms < 1 ? '<1' : Math.round(status.ms)} ms` : status.state === 'stopped' ? status.why : undefined;
  return (
    <ToolLayout
      mainLabel="Playground"
      actions={
        <>
          <ResetBtn onClick={() => (stop(), reset())} />
          <SaveBtn text={() => s.code} name="script.js" label="Save .js" />
          <CopyBtn label="Copy code" text={() => s.code} />
          {status.state === 'running' ? (
            <button type="button" className="btn btn-primary" onClick={() => stop('Stopped.')}>
              <Icon d="M6 6h12v12H6z" />
              Stop
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={run}>
              <Icon d="M7 4v16l13-8z" />
              Run
            </button>
          )}
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Check label="Run as I type" checked={s.live} onChange={(live) => set({ live })} />
          <Segmented label="Stop long runs after" name="js-limit" value={s.limit} onChange={(limit) => set({ limit })} options={[{ value: '5', label: '5 s' }, { value: '30', label: '30 s' }, { value: '0', label: 'Never' }]} />
        </>
      }
    >
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-2">
        <Pane title="JavaScript" info={`${s.code.split('\n').length} lines`} className="min-h-[420px]">
          <CodeEditor value={s.code} label="JavaScript code" onChange={(code) => set({ code })} onRun={run} />
        </Pane>
        <Pane title="Console" info={<span data-status={status.state}>{info}</span>} right={logs.length ? <button type="button" className="text-xs text-ink2 hover:text-ink" onClick={() => setLogs([])}>Clear</button> : undefined} className="min-h-[420px]">
          <ConsoleView lines={logs} empty={status.state === 'running' ? 'Running…' : 'Nothing logged yet.'} />
        </Pane>
      </div>
    </ToolLayout>
  );
}
