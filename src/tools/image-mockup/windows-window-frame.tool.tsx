import MockupTool from './MockupTool.tsx';

export default function WindowsWindow() {
  return <MockupTool dropTitle="Drop a screenshot to put it in a Windows-style window" frame={'windows'} initial={{ title: 'App', radius: 8, gradient: 5 }} outSuffix="window" />;
}
