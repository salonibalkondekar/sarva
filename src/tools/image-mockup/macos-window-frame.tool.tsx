import MockupTool from './MockupTool.tsx';

export default function MacWindow() {
  return <MockupTool dropTitle="Drop a screenshot to put it in a macOS-style window" frame={'mac'} initial={{ title: '', gradient: 1 }} outSuffix="window" />;
}
