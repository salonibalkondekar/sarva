import TextTool from '../../ui/text/kit.tsx';
import JsonTree from '../../ui/data/JsonTree.tsx';
import { JSON_KEY, JSON_PLACEHOLDER, useParsed, where } from './shared.tsx';

function View({ text }: { text: string }) {
  const p = useParsed(text);
  if (!text.trim()) return <p className="m-0 p-3 text-sm text-muted">The tree shows here.</p>;
  if (!p.node) {
    const e = p.issues.find((i) => i.severity === 'error' && !i.fix)!;
    return <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{where(e)}: {e.text}</p>;
  }
  return <JsonTree node={p.node} height="calc(100vh - 230px)" />;
}

export default function JsonViewer() {
  return <TextTool<Record<string, never>> mono wide storageKey={JSON_KEY} inputLabel="JSON" placeholder={JSON_PLACEHOLDER} initial={{}} view={({ deferred }) => <View text={deferred} />} />;
}
