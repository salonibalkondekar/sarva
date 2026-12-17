import { CalcLayout, Schedule, useSaved } from '../../ui/calc/kit.tsx';
import { Btn, Controls, Face, timeText, useKeys, useTick, useTitle } from './timer-kit.tsx';

interface S {
  startAt: number | null;
  acc: number;
  laps: number[];
}

export default function Stopwatch() {
  const [s, set, reset] = useSaved<S>('stopwatch', { startAt: null, acc: 0, laps: [] });
  const running = s.startAt !== null;
  const now = useTick(running, 33);
  const elapsed = s.acc + (running ? Math.max(0, now - s.startAt!) : 0);
  const toggle = () => (running ? set({ startAt: null, acc: s.acc + (Date.now() - s.startAt!) }) : set({ startAt: Date.now() }));
  const lap = () => running && set({ laps: [...s.laps, s.acc + (Date.now() - s.startAt!)] });
  const clear = () => !running && reset();
  useKeys({ Space: toggle, l: lap, r: clear });
  useTitle(running || elapsed > 0 ? timeText(elapsed) : null);

  const splits = s.laps.map((t, i) => t - (i ? s.laps[i - 1] : 0));
  const best = splits.length > 1 ? Math.min(...splits) : -1;
  const worst = splits.length > 1 ? Math.max(...splits) : -1;
  const current = elapsed - (s.laps.at(-1) ?? 0);
  const rows = [...s.laps.keys()].reverse();
  const avg = splits.length ? splits.reduce((a, b) => a + b, 0) / splits.length : 0;

  return (
    <CalcLayout onReset={() => !running && reset()} copy={() => timeText(elapsed, { cs: true })} copyLabel="Copy time" panel={<p className="m-0 text-[12.5px] text-muted">Space starts and stops · L laps · R resets</p>}>
      <Face label={running ? 'Running' : elapsed ? 'Stopped' : 'Ready'} sub={s.laps.length ? `Lap ${s.laps.length + 1}: ${timeText(current, { cs: true })}` : undefined}>
        {timeText(elapsed, { cs: true })}
      </Face>
      <Controls>
        <Btn primary onClick={toggle} keyHint="Space">
          {running ? 'Stop' : elapsed ? 'Resume' : 'Start'}
        </Btn>
        {running ? (
          <Btn onClick={lap} keyHint="L">
            Lap
          </Btn>
        ) : (
          <Btn onClick={clear} disabled={!elapsed} keyHint="R">
            Reset
          </Btn>
        )}
      </Controls>
      {s.laps.length > 0 && (
        <Schedule
          title={`${s.laps.length} ${s.laps.length === 1 ? 'lap' : 'laps'} · average ${timeText(avg, { cs: true })}`}
          name="stopwatch-laps"
          head={['Lap', 'Lap time', 'Total']}
          rows={rows.map((i) => [`${i + 1}${splits[i] === best ? ' · fastest' : splits[i] === worst ? ' · slowest' : ''}`, timeText(splits[i], { cs: true }), timeText(s.laps[i], { cs: true })])}
          csvHead={['Lap', 'Lap seconds', 'Total seconds']}
          csv={() => s.laps.map((t, i) => [i + 1, (splits[i] / 1000).toFixed(2), (t / 1000).toFixed(2)])}
        />
      )}
    </CalcLayout>
  );
}
