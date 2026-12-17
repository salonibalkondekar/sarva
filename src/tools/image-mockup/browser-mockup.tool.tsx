import MockupTool from './MockupTool.tsx';

export default function BrowserMockup() {
  return <MockupTool dropTitle="Drop a screenshot to put it in a browser window" frame={'browser'} initial={{ bg: 'gradient', gradient: 5 }} outSuffix="browser" />;
}
