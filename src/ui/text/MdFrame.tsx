import { useMemo } from 'react';
import { escHtml, PAGE_CSS, sanitizeHtml } from '../../lib/text/markdown.ts';

/** Web pictures stay unloaded: each becomes a small labelled box instead. */
function holdWebImages(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  doc.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') ?? '';
    if (/^(data:|blob:)/i.test(src)) return;
    const box = doc.createElement('span');
    box.className = 'web-img';
    box.title = src;
    box.innerHTML = `Web picture${img.alt ? `: ${escHtml(img.alt)}` : ''}`;
    img.replaceWith(box);
  });
  doc.querySelectorAll('[srcset]').forEach((e) => e.removeAttribute('srcset'));
  return doc.body.innerHTML;
}

/**
 * Shows HTML in a sealed frame: no scripts, no forms, and nothing loaded from
 * the web unless webImages is on (then only pictures).
 */
export default function MdFrame({ html, title = 'Preview', webImages = false, css = PAGE_CSS, className = '' }: { html: string; title?: string; webImages?: boolean; css?: string; className?: string }) {
  const doc = useMemo(() => {
    const img = webImages ? 'data: blob: https: http:' : 'data: blob:';
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:"><base target="_blank"><style>${css}\nbody{max-width:none;padding:20px 24px}.web-img{display:inline-block;padding:6px 10px;border:1px dashed #b6bec8;border-radius:6px;color:#59636e;font-size:13px}</style></head><body>${webImages ? sanitizeHtml(html) : holdWebImages(sanitizeHtml(html))}</body></html>`;
  }, [html, webImages, css]);
  return <iframe title={title} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={doc} className={`block h-full min-h-[300px] w-full flex-1 border-0 bg-white ${className}`} />;
}
