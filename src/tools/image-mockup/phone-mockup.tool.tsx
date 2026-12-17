import MockupTool from './MockupTool.tsx';

export default function PhoneMockup() {
  return <MockupTool dropTitle="Drop a screenshot to show it on a phone" frame={'phone'} initial={{ padding: 10, gradient: 4 }} outSuffix="phone" />;
}
