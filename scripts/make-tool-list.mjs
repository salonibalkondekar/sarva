// Writes docs/tool-list.md from the catalogue. Run with: npm run list
import { writeFileSync } from 'node:fs';
import { categories, tools, validate } from '../src/data/registry.ts';

const problems = validate();
if (problems.length) {
  console.error('Catalogue problems:\n- ' + problems.join('\n- '));
  process.exit(1);
}

const label = { same: 'Same', better: 'Better', new: 'New' };
const count = (list, origin) => list.filter((t) => t.origin === origin).length;
const jk = tools.filter((t) => t.origin !== 'new').length;
const done = tools.filter((t) => t.ready).length;

let md = `# Sarva tool list

This file is generated from \`src/data/catalog.ts\` by \`npm run list\`. Edit the catalogue, not this file.

- **${tools.length} tools in total.** ${jk} are JellyKit's full list (all ${jk} of its tool pages, none left out). ${count(tools, 'new')} are new tools JellyKit does not have.
- **${count(tools, 'better')} tools** will do more than JellyKit's version.
- **${done} of ${tools.length} built so far.**

"vs JellyKit" column: **Same** = built to the same level. **Better** = ours does more. **New** = JellyKit does not have it.

We build the categories in the order below, and the tools inside a category from top to bottom.

| # | Category | Tools | From JellyKit | New | Built |
|---|---|---|---|---|---|
`;
categories.forEach((c, i) => {
  md += `| ${i + 1} | [${c.name}](#${i + 1}-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}) | ${c.tools.length} | ${c.jellykit} | ${count(c.tools, 'new')} | ${c.tools.filter((t) => t.ready).length} |\n`;
});

let n = 0;
categories.forEach((c, i) => {
  md += `\n## ${i + 1}. ${c.name}\n\n${c.blurb} ${c.tools.length} tools.\n`;
  for (const g of c.groups) {
    md += `\n### ${g.name}\n\n| # | Tool | vs JellyKit | Status | Notes |\n|---|---|---|---|---|\n`;
    for (const t of g.tools) {
      n += 1;
      md += `| ${n} | ${t.name} | ${label[t.origin]} | ${t.ready ? '**Built**' : 'To do'} | ${t.note ?? ''} |\n`;
    }
  }
});

writeFileSync(new URL('../docs/tool-list.md', import.meta.url), md);
console.log(`Wrote docs/tool-list.md: ${tools.length} tools, ${jk} from JellyKit, ${done} built.`);
