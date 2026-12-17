import MockupTool from './MockupTool.tsx';

export default function LaptopMockup() {
  return <MockupTool dropTitle="Drop a screenshot to show it on a laptop" frame={'laptop'} initial={{ device: '#e4e5e7', padding: 8, gradient: 7 }} outSuffix="laptop" />;
}
