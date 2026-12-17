import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const link = 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1';
const code = 'M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12';
const book = 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M9 7h6';

const tools: Record<string, ReadyInfo> = {
  'url-parser': t('url-parser', 'Take a web address apart: scheme, host, port, path, every query parameter decoded, and warnings for hidden user names and look-alike domains.', link),
  'url-cleaner': t('url-cleaner', 'Strip tracking from links: utm tags, fbclid, gclid and dozens more, unwrap Google and Facebook redirect links, and shorten Amazon links. Works on whole messages.', link),
  'utm-cleaner': t('url-cleaner', 'Take the utm_source, utm_medium and other utm tags off links, one or a whole message full.', link),
  'utm-link-builder': t('utm-link-builder', 'Tag a link for campaign tracking: source, medium, campaign and more, with presets for ads, email and social, kept tidy and lower case.', link),
  'query-string-builder': t('query-string-builder', 'Build a query string row by row, encoded for you, with your choice of spaces and repeated names. Paste a link to edit its query.', link),
  'query-string-parser': t('query-string-parser', 'Turn a query string into JSON, with nested keys like a[b]=1, lists, numbers and true/false, plus a table of every parameter.', link),
  'http-client': t('http-client', 'Send a request from your browser and see the status, timing, body and headers. It contacts the address you type, and only when you press Send.', 'M5 12h14M13 6l6 6-6 6'),
  'curl-converter': t('curl-converter', 'Turn a cURL command into fetch, Axios, Python, HTTPie, PHP, Go or PowerShell code, with notes on any option that doesn’t carry over.', code),
  'curl-generator': t('request-code', 'Fill in a request and get the cURL command, ready to paste into a terminal. Switch to fetch, Python or Go in one click.', code),
  'fetch-generator': t('request-code', 'Fill in a request and get JavaScript fetch() code, with JSON bodies, forms, sign-in and timeouts handled.', code),
  'axios-code-generator': t('request-code', 'Fill in a request and get the Axios call, with headers, data, auth and timeout set out.', code),
  'httpie-command-generator': t('request-code', 'Fill in a request and get the HTTPie command, with JSON fields written the short HTTPie way.', code),
  'http-headers-reference': t('http-headers-reference', '80 headers explained in plain words, by kind. Paste your own headers to have each one explained and missing security headers flagged.', book),
  'http-status-codes': t('http-status-codes', 'Every HTTP status code in plain words, with which are worth retrying and which caches keep, plus nginx and Cloudflare’s own.', book),
  'mime-type-lookup': t('mime-type-lookup', 'Find the MIME type for an extension or the other way round, and drop a file to learn what it really is from its contents.', book),
};

export default tools;
