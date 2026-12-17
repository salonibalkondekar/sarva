import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Puts a tool's main buttons (e.g. Add images, Create PDF) into the page's top bar. */
export default function HeaderActions({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setTarget(document.getElementById('tool-actions')), []);
  return target ? createPortal(children, target) : null;
}
