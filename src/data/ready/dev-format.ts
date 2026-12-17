import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string, ext: string[]): ReadyInfo => ({ impl, description, icon, accepts: { ext: [...ext, 'txt'], mime: ['text/plain'] } });
const lines = 'M4 6h16M8 12h12M8 18h8';
const squeeze = 'M4 12h16M8 8l4 4-4 4M16 8l-4 4 4 4';

const tools: Record<string, ReadyInfo> = {
  'sql-formatter': t('sql', 'Lay out SQL for 12 dialects: PostgreSQL, MySQL, SQL Server, Oracle, SQLite, BigQuery and more. Keyword case and indent your way.', lines, ['sql']),
  'sql-minifier': t('sql', 'SQL on one line with comments taken out. Strings, quoted names and optimizer hints are left exactly as they are.', squeeze, ['sql']),
  'yaml-formatter': t('yaml-formatter', 'Tidy YAML and keep its comments: indent, list style, quotes and line width. Several documents in one file are fine.', lines, ['yaml', 'yml']),
  'yaml-json': t('yaml-json', 'YAML to JSON and JSON to YAML, spotting which way to go. Anchors are expanded and big numbers stay exact.', 'M4 8h12l-3-3M20 16H8l3 3', ['yaml', 'yml', 'json']),
  'xml-formatter': t('xml-formatter', 'Lay out or minify XML, SVG and plist files. Text mixed with tags is left alone so nothing shifts.', lines, ['xml', 'svg', 'plist', 'xsd', 'xsl', 'rss', 'atom', 'gpx', 'kml']),
  'xml-validator': t('xml-validator', 'Check that XML is well-formed: the exact line and column of any mistake, plus a count of every tag.', 'M5 12l5 5L20 7', ['xml', 'svg', 'plist', 'xsd', 'xsl', 'rss', 'atom', 'gpx', 'kml']),
  'html-formatter': t('web-format', 'Lay out HTML with its CSS and scripts, using Prettier. Choose indent, line width and attributes one per line.', lines, ['html', 'htm']),
  'html-minifier': t('html-minifier', 'Make HTML smaller: comments out, spaces collapsed, CSS minified, attributes shortened. pre, textarea and scripts are kept safe.', squeeze, ['html', 'htm']),
  'css-formatter': t('web-format', 'Lay out CSS, SCSS or Less with Prettier.', lines, ['css', 'scss', 'less']),
  'css-minifier': t('css-minifier', 'Make CSS smaller with csso: merges rules, shortens colours and values, and keeps /*! licence */ comments.', squeeze, ['css']),
};

export default tools;
