import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';

export interface ToolProps {
  /** The page's tool slug. One implementation can serve several tools (e.g. PDF to JPG / PNG / WebP). */
  slug: string;
}

// Every file named <impl>.tool.tsx under src/tools is a tool. Each one is
// loaded only on its own page.
const files = import.meta.glob<{ default: ComponentType<ToolProps> }>('./**/*.tool.tsx');
const impls: Record<string, LazyExoticComponent<ComponentType<ToolProps>>> = {};
for (const [path, load] of Object.entries(files)) {
  const key = path.split('/').pop()!.replace('.tool.tsx', '');
  impls[key] = lazy(load);
}

export default function ToolHost({ impl, slug }: { impl: string; slug: string }) {
  const Tool = impls[impl];
  if (!Tool) return <p className="p-6 text-danger">This tool is not available yet.</p>;
  return (
    <Suspense fallback={<div className="m-6 h-40 rounded-2xl border-2 border-dashed border-drop-line bg-drop" aria-busy="true" />}>
      <Tool slug={slug} />
    </Suspense>
  );
}
