// Builds src/data/tool-icons.ts: one Lucide icon (ISC licence, https://lucide.dev) per tool,
// for tools that had no icon of their own or shared one with other tools.
// Each icon is flattened to a single SVG path so every place that draws <path d={icon}/> keeps working.
// Run: node scripts/tool-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';

export const map = {
  // PDF
  'pdf-to-images': 'images', 'pdf-to-jpg': 'file-image', 'pdf-to-png': 'image-down', 'pdf-to-webp': 'file-input',
  'extract-pdf-images': 'image-up', 'pdf-to-word': 'file-type', 'pdf-to-excel': 'sheet',
  'extract-pdf-pages': 'file-output', 'delete-pdf-pages': 'file-x', 'remove-pdf-page-range': 'file-minus',
  'reorder-pdf-pages': 'arrow-down-up', 'duplicate-pdf-pages': 'copy-plus', 'reverse-pdf-pages': 'arrow-down-wide-narrow',
  'pdf-odd-even-pages': 'columns-2', 'pdf-organizer': 'layout-grid', 'pdf-interleave': 'shuffle',
  'pdf-editor': 'file-pen-line', 'pdf-header-and-footer': 'panel-top', 'add-date-to-pdf': 'calendar-plus',
  'pdf-bates-numbering': 'arrow-up-1-0', 'flatten-pdf-form': 'layers-2', 'fill-pdf-form': 'text-cursor-input',
  'resize-pdf-pages': 'scaling', 'add-margins-to-pdf': 'square-dashed', 'n-up-pdf': 'grid-2x2',
  'compress-pdf': 'shrink', 'protect-pdf': 'file-lock', 'unlock-pdf': 'lock-open', 'change-pdf-password': 'key-round',
  'restrict-pdf-permissions': 'shield-ban', 'pdf-presentation-mode': 'presentation', 'pdf-metadata': 'file-search',
  'remove-pdf-metadata': 'file-x-2', 'pdf-size-analyzer': 'chart-pie', 'pdf-structure-inspector': 'folder-tree',
  'pdf-page-counter': 'file-digit', 'pdf-page-size-and-orientation': 'ruler', 'pdf-version-checker': 'badge-check',
  'pdf-font-inspector': 'type', 'pdf-attachment-extractor': 'paperclip', 'pdf-color-space-inspector': 'swatch-book',
  'pdf-word-counter': 'whole-word',
  // Images
  'image-converter': 'refresh-cw', 'jpg-to-png': 'image', 'png-to-jpg': 'image-minus', 'jpg-to-webp': 'earth',
  'png-to-webp': 'monitor-smartphone', 'webp-to-jpg': 'image-play', 'webp-to-png': 'picture-in-picture-2', 'avif-to-jpg': 'sparkles',
  'avif-to-png': 'sparkle', 'bmp-to-png': 'grid-3x3', 'gif-to-png': 'film', 'image-to-ico': 'app-window-mac',
  'image-to-ascii-art': 'square-code', 'heic-to-jpg': 'smartphone', 'heic-to-png': 'tablet-smartphone', 'tiff-to-jpg': 'printer',
  'image-compressor': 'minimize-2', 'image-optimizer': 'gauge', 'image-resizer': 'move-diagonal', 'image-cropper': 'focus',
  'image-rotator': 'rotate-cw', 'image-flipper': 'flip-horizontal-2', 'circle-crop': 'circle-dashed',
  'rounded-corners': 'squircle', 'image-border': 'frame', 'resize-image-to-kb': 'weight', 'upscale-image': 'image-upscale',
  'batch-resize-images': 'expand', 'batch-convert-images': 'repeat', 'batch-compress-images': 'package',
  'batch-rotate-images': 'rotate-ccw-square', 'batch-crop-images': 'scissors-square', 'batch-transform-images': 'wand-sparkles',
  'photo-editor': 'paintbrush', 'image-redact': 'eye-off', 'pixelate': 'grid-3x2', 'image-watermark': 'stamp',
  'add-caption-to-image': 'captions', 'add-text-to-image': 'type-outline', 'meme-generator': 'laugh',
  'grayscale-image': 'contrast', 'sepia-filter': 'coffee', 'invert-image': 'circle-slash-2', 'duotone-effect': 'blend',
  'posterize-image': 'layers-3', 'threshold-image': 'sun-dim', 'emboss-effect': 'mountain', 'edge-detection': 'scan-line',
  'photo-to-pencil-sketch': 'pencil', 'halftone-generator': 'dot', 'pixelate-image': 'grid-2x2-plus',
  'colorize-image': 'palette', 'vignette-effect': 'aperture', 'film-grain': 'clapperboard', 'blur-image': 'droplet',
  'sharpen-image': 'triangle', 'gamma-correction': 'sun-medium', 'hue-shift': 'rainbow', 'solarize-image': 'sun',
  'image-color-blindness': 'eye', 'remove-white-background': 'eraser', 'green-screen-remover': 'leaf',
  'gif-maker': 'gallery-horizontal', 'image-viewer': 'scan-eye', 'image-metadata': 'info', 'remove-image-metadata': 'shield-off',
  // Text
  'markdown-preview': 'book-open', 'markdown-toc-generator': 'list-tree', 'markdown-link-extractor': 'book-marked',
  'markdown-diff': 'file-diff', 'line-counter': 'list-ordered', 'text-diff': 'git-compare', 'whitespace-visualizer': 'space',
  'slug-generator': 'link', 'remove-empty-lines': 'list-x', 'extract-urls': 'external-link', 'extract-hashtags': 'hash',
  'extract-numbers': 'pi', 'case-converter': 'case-sensitive', 'camel-case': 'case-lower', 'pascal-case': 'case-upper',
  'snake-case': 'minus', 'kebab-case': 'ellipsis', 'constant-case': 'baseline', 'dot-case': 'circle-dot',
  'path-case': 'slash', 'lowercase': 'arrow-down-a-z', 'uppercase': 'arrow-up-a-z', 'title-case': 'heading',
  'sentence-case': 'letter-text', 'fancy-text-generator': 'wand', 'bold-text-generator': 'bold', 'italic-text-generator': 'italic',
  'cursive-text-generator': 'signature', 'strikethrough-text': 'strikethrough', 'upside-down-text': 'flip-vertical',
  'small-caps-text': 'a-large-small', 'bubble-text': 'message-circle', 'fancy-text-to-plain-text': 'remove-formatting',
  // Audio & video
  'video-converter': 'file-video', 'compress-video': 'video', 'trim-video': 'scissors', 'resize-video': 'monitor-up',
  'change-video-speed': 'fast-forward', 'video-frame-extractor': 'image-plus', 'video-thumbnails': 'layout-panel-top',
  'video-metadata': 'file-search-2', 'compress-video-for-whatsapp': 'message-circle-more', 'compress-video-for-email': 'mail',
  'audio-converter': 'file-audio', 'audio-trimmer': 'audio-lines', 'change-audio-speed': 'timer-reset',
  'remove-silence': 'volume-x', 'waveform-viewer': 'audio-waveform', 'images-to-gif': 'gallery-vertical-end',
  'gif-frame-extractor': 'gallery-thumbnails', 'screen-recorder': 'screen-share',
  // Data
  'excel-to-csv': 'file-spreadsheet', 'csv-to-excel': 'table-2', 'excel-to-json': 'file-json', 'json-to-excel': 'table-properties',
  'excel-viewer': 'table', 'numbers-to-excel': 'apple', 'excel-to-numbers': 'table-cells-merge', 'ods-to-excel': 'file-box',
  'csv-analyzer': 'chart-column', 'missing-value-analyzer': 'circle-help', 'csv-validator': 'list-checks',
  'tsv-to-csv': 'arrow-right-left', 'csv-to-tsv': 'indent-increase', 'json-studio': 'braces', 'json-validator': 'file-check',
  'json-schema-generator': 'file-json-2', 'csv-to-json': 'file-code', 'json-to-csv': 'rows-3', 'statistics-calculator': 'sigma',
  // Files
  'file-size-analyzer': 'hard-drive',
  // Security
  'random-base64': 'dices', 'encrypt-file': 'lock', 'decrypt-file': 'key', 'file-hash': 'file-key',
  'token-inspector': 'ticket', 'exif-viewer': 'camera', 'exif-remover': 'map-pin-off',
  // Calculators & utilities
  'compound-interest': 'trending-up', 'simple-interest': 'percent', 'cagr-calculator': 'chart-line', 'loan-calculator': 'landmark',
  'emi-calculator': 'calendar-clock', 'sip-calculator': 'piggy-bank', 'tip-calculator': 'hand-coins',
  'scientific-calculator': 'calculator', 'scientific-calculator-pro': 'square-function', 'percentage-change': 'chart-no-axes-combined',
  'date-difference': 'calendar-range', 'time-zone-converter': 'globe', 'world-clock': 'clock', 'week-number': 'calendar-days',
  'countdown-timer': 'hourglass', 'stopwatch': 'timer', 'barcode-generator': 'barcode', 'ean-13-barcode': 'scan-barcode',
  'upc-a-barcode': 'shopping-cart', 'random-number-generator': 'dice-3', 'dice-roller': 'dice-5', 'resolution-calculator': 'monitor',
  // Business
  'invoice-generator': 'receipt', 'quote-generator': 'clipboard-list', 'expense-report': 'wallet', 'proforma-invoice': 'file-clock',
  'timesheet-to-invoice': 'clock-arrow-up', 'profit-margin-calculator': 'badge-percent', 'markup-calculator': 'badge-plus',
  'break-even-calculator': 'scale', 'revenue-calculator': 'banknote', 'salary-calculator': 'briefcase', 'roi-calculator': 'coins',
  'roas-calculator': 'megaphone', 'cpm-calculator': 'view', 'cpc-calculator': 'mouse-pointer-click',
  // Social
  'social-image-resizer': 'proportions', 'instagram-post-image': 'square', 'instagram-story-image': 'rectangle-vertical',
  'x-post-image': 'rectangle-horizontal', 'x-header-image': 'panel-top-open', 'linkedin-post-image': 'briefcase-business',
  'linkedin-banner-image': 'gallery-horizontal-end', 'youtube-thumbnail-image': 'tv', 'youtube-banner-image': 'tv-minimal-play',
  'og-image-maker': 'share-2',
  // Developer
  'base64-encoder': 'lock-keyhole', 'base64-decoder': 'lock-keyhole-open', 'url-encoder': 'link-2', 'url-decoder': 'unlink',
  'html-encoder': 'code', 'html-decoder': 'code-xml', 'hex-encoder': 'hexagon', 'hex-decoder': 'box',
  'ascii-converter': 'keyboard', 'octal-converter': 'octagon', 'unicode-escape-converter': 'languages',
  'code-point-converter': 'pointer', 'base32': 'binary', 'unicode-character-inspector': 'search-code',
  'json-flatten': 'fold-horizontal', 'json-escape': 'quote', 'json-unescape': 'text-quote', 'jsonpath-tester': 'route',
  'sql-formatter': 'database', 'sql-minifier': 'database-zap', 'yaml-formatter': 'list', 'xml-formatter': 'file-code-2',
  'xml-validator': 'file-check-2', 'html-formatter': 'align-left', 'html-minifier': 'minimize', 'css-formatter': 'paintbrush-vertical',
  'css-minifier': 'fold-vertical', 'regex-tester': 'regex', 'regex-patterns': 'library', 'regex-escape': 'asterisk',
  'diff-checker': 'diff', 'jwt-decoder': 'ticket-check', 'hash-generator': 'key-square', 'uuid-generator': 'fingerprint',
  'nano-id-generator': 'id-card', 'url-parser': 'scan-search', 'url-cleaner': 'brush-cleaning', 'utm-cleaner': 'filter-x',
  'utm-link-builder': 'square-arrow-out-up-right', 'query-string-builder': 'blocks', 'query-string-parser': 'list-filter', 'curl-converter': 'terminal',
  'curl-generator': 'square-terminal', 'fetch-generator': 'arrow-down-to-line', 'axios-code-generator': 'cloud-download',
  'httpie-command-generator': 'square-chevron-right', 'http-headers-reference': 'heading-1', 'http-status-codes': 'circle-check-big',
  'mime-type-lookup': 'file-type-2', 'git-command-reference': 'git-branch', 'gitignore-generator': 'folder-x',
  'conventional-commit-builder': 'git-commit-horizontal', 'git-branch-name-generator': 'git-branch-plus',
  'semver-calculator': 'tags', 'semver-parser': 'tag', 'github-url-parser': 'folder-git-2', 'csv-to-sql-insert': 'server-cog',
  'json-to-sql-insert': 'database-backup', 'sql-insert-generator': 'square-plus', 'sql-in-clause-generator': 'parentheses',
  'mock-data-generator': 'flask-conical', 'mock-json-generator': 'test-tube', 'mock-csv-generator': 'test-tubes',
  'html-playground': 'layout-template', 'css-playground': 'brush', 'javascript-playground': 'play', 'code-to-image': 'gallery-vertical',
  'subnet-calculator': 'network', 'subnet-splitter': 'split', 'ip-range-to-cidr': 'arrow-right-to-line', 'ipv6-calculator': 'server',
  'ip-address-converter': 'router', 'user-agent-inspector': 'user-search', 'browser-info': 'app-window', 'ascii-table': 'layout-list',
  // Design
  'gradient-generator': 'paint-bucket', 'mesh-gradient-generator': 'waves', 'css-shadow-generator': 'square-stack',
  'neumorphism-generator': 'circle', 'neo-brutalism-generator': 'square-asterisk', 'svg-optimizer': 'pen-tool',
  'pattern-generator': 'grip', 'viewport-unit-calculator': 'scan',
};

const ICONS = new URL('../node_modules/lucide-static/icons/', import.meta.url);
const n = (v) => +(+v).toFixed(3);
function toPath(svg) {
  const parts = [];
  for (const [, tag, attrs] of svg.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*)\/?>/g)) {
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    if (tag === 'path') parts.push(a.d);
    else if (tag === 'circle' || tag === 'ellipse') {
      const cx = n(a.cx), cy = n(a.cy), rx = n(a.r ?? a.rx), ry = n(a.r ?? a.ry);
      parts.push(`M${n(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${n(2 * rx)} 0a${rx} ${ry} 0 1 0 ${n(-2 * rx)} 0`);
    } else if (tag === 'rect') {
      const x = n(a.x ?? 0), y = n(a.y ?? 0), w = n(a.width), h = n(a.height);
      const rx = Math.min(n(a.rx ?? a.ry ?? 0), w / 2, h / 2), ry = Math.min(n(a.ry ?? a.rx ?? 0), h / 2);
      parts.push(rx
        ? `M${n(x + rx)} ${y}h${n(w - 2 * rx)}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${n(h - 2 * ry)}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${n(-(w - 2 * rx))}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${n(-(h - 2 * ry))}a${rx} ${ry} 0 0 1 ${rx} ${-ry}z`
        : `M${x} ${y}h${w}v${h}h${-w}z`);
    } else if (tag === 'line') parts.push(`M${a.x1} ${a.y1}L${a.x2} ${a.y2}`);
    else parts.push(`M${a.points.trim().replace(/\s+/g, ' ')}${tag === 'polygon' ? 'z' : ''}`);
  }
  return parts.join('');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const missing = [];
  const out = {};
  for (const [slug, name] of Object.entries(map)) {
    try { out[slug] = toPath(readFileSync(new URL(`${name}.svg`, ICONS), 'utf8')); } catch { missing.push(`${slug}: ${name}`); }
  }
  if (missing.length) { console.error('Missing Lucide icons:\n' + missing.join('\n')); process.exit(1); }
  const body = Object.entries(out).map(([s, d]) => `  '${s}': '${d}',`).join('\n');
  writeFileSync(new URL('../src/data/tool-icons.ts', import.meta.url),
    `// Generated by scripts/tool-icons.mjs from Lucide (ISC licence, https://lucide.dev). Do not edit by hand.\nexport const toolIcons: Record<string, string> = {\n${body}\n};\n`);
  console.log('wrote', Object.keys(out).length, 'icons');
}
