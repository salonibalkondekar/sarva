// Builds sample Word, PowerPoint, Excel, Markdown, text and HTML files for
// the Create-to-PDF tests. Run: node tests/make-create-fixtures.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import * as XLSX from 'xlsx';

const dir = new URL('./fixtures/', import.meta.url);
const png = readFileSync(new URL('wide.png', dir));
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const RELNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xmlh = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

// ---- DOCX ----
{
  const p = (text, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const li = (text) => `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const cell = (t) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const body = [
    p('Annual River Report', 'Heading1'),
    `<w:p><w:r><w:t xml:space="preserve">This paragraph has </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>bold words</w:t></w:r><w:r><w:t xml:space="preserve"> and </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>italic words</w:t></w:r><w:r><w:t xml:space="preserve"> in it. </w:t></w:r><w:r><w:t>${'The survey covered every bend of the river over twelve months. '.repeat(6)}</w:t></w:r></w:p>`,
    p('Findings', 'Heading2'),
    li('Water quality improved'),
    li('Fish counts doubled'),
    `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/></w:tblPr><w:tr>${cell('Station')}${cell('Reading')}</w:tr><w:tr>${cell('North gate')}${cell('7.2')}</w:tr><w:tr>${cell('South weir')}${cell('6.8')}</w:tr></w:tbl>`,
    `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="2857500" cy="1428750"/><wp:docPr id="1" name="Picture 1" descr="chart"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="wide.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2857500" cy="1428750"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
    p('End of report.'),
  ].join('');
  const files = {
    '[Content_Types].xml': strToU8(`${xmlh}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`),
    '_rels/.rels': strToU8(`${xmlh}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELNS}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/_rels/document.xml.rels': strToU8(`${xmlh}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="${RELNS}/image" Target="media/image1.png"/><Relationship Id="rIdSt" Type="${RELNS}/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="${RELNS}/numbering" Target="numbering.xml"/></Relationships>`),
    'word/document.xml': strToU8(`${xmlh}<w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`),
    'word/styles.xml': strToU8(`${xmlh}<w:styles ${W}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>`),
    'word/numbering.xml': strToU8(`${xmlh}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`),
    'word/media/image1.png': new Uint8Array(png),
  };
  writeFileSync(new URL('report.docx', dir), zipSync(files));
}

// ---- PPTX ----
{
  const P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const rels = (list) => strToU8(`${xmlh}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${RELNS}/${type}" Target="${target}"/>`).join('')}</Relationships>`);
  const xf = (x, y, w, h) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;
  const titlePh = (text) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US"/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const slide1 = `${xmlh}<p:sld ${P}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${titlePh('Quarterly Results')}
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Revenue grew by twelve percent</a:t></a:r></a:p><a:p><a:r><a:rPr b="1"/><a:t>Costs stayed flat</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="4" name="Box"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xf(7000000, 4200000, 1800000, 700000)}<a:prstGeom prst="roundRect"/><a:solidFill><a:schemeClr val="accent2"/></a:solidFill></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="1400"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>Shape label</a:t></a:r></a:p></p:txBody></p:sp>
</p:spTree></p:cSld></p:sld>`;
  const slide2 = `${xmlh}<p:sld ${P}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFF4E0"/></a:solidFill></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
<p:pic><p:nvPicPr><p:cNvPr id="5" name="Picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdImg"/></p:blipFill><p:spPr>${xf(500000, 1500000, 4000000, 2000000)}<a:prstGeom prst="rect"/></p:spPr></p:pic>
<p:sp><p:nvSpPr><p:cNvPr id="6" name="Text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xf(5000000, 1500000, 3800000, 1000000)}</p:spPr><p:txBody><a:bodyPr wrap="square"/><a:p><a:r><a:rPr sz="2800" b="1"/><a:t>Thank you for listening</a:t></a:r></a:p></p:txBody></p:sp>
<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="7" name="Table"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="5000000" y="3000000"/><a:ext cx="3600000" cy="740000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid><a:gridCol w="1800000"/><a:gridCol w="1800000"/></a:tblGrid><a:tr h="370000"><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>Region</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>Sales</a:t></a:r></a:p></a:txBody></a:tc></a:tr><a:tr h="370000"><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>West</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>420</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>
</p:spTree></p:cSld></p:sld>`;
  const layout = `${xmlh}<p:sldLayout ${P}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${xf(457200, 300000, 8229600, 900000)}</p:spPr><p:txBody><a:bodyPr anchor="b"/><a:p><a:r><a:t>Click to add title</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr>${xf(457200, 1400000, 6000000, 2800000)}</p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:t>Click to add text</a:t></a:r></a:p></p:txBody></p:sp>
</p:spTree></p:cSld></p:sldLayout>`;
  const master = `${xmlh}<p:sldMaster ${P}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
<p:sp><p:nvSpPr><p:cNvPr id="9" name="Band"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xf(0, 4900000, 9144000, 243500)}<a:prstGeom prst="rect"/><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr></p:sp>
</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4000" b="1"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr marL="342900" indent="-342900"><a:buChar char="•"/><a:defRPr sz="2400"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`;
  const theme = `${xmlh}<a:theme ${P} name="T"><a:themeElements><a:clrScheme name="S"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3864"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="0F766E"/></a:accent1><a:accent2><a:srgbClr val="C2410C"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme></a:themeElements></a:theme>`;
  const pres = `${xmlh}<p:presentation ${P}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdM"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rIdS1"/><p:sldId id="257" r:id="rIdS2"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  const files = {
    '[Content_Types].xml': strToU8(`${xmlh}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>`),
    '_rels/.rels': rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]),
    'ppt/presentation.xml': strToU8(pres),
    'ppt/_rels/presentation.xml.rels': rels([['rIdM', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rIdS1', 'slide', 'slides/slide1.xml'], ['rIdS2', 'slide', 'slides/slide2.xml']]),
    'ppt/slides/slide1.xml': strToU8(slide1),
    'ppt/slides/slide2.xml': strToU8(slide2),
    'ppt/slides/_rels/slide1.xml.rels': rels([['rIdL', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    'ppt/slides/_rels/slide2.xml.rels': rels([['rIdL', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rIdImg', 'image', '../media/image1.png']]),
    'ppt/slideLayouts/slideLayout1.xml': strToU8(layout),
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['rIdM', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/slideMasters/slideMaster1.xml': strToU8(master),
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rIdL', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rIdT', 'theme', '../theme/theme1.xml']]),
    'ppt/theme/theme1.xml': strToU8(theme),
    'ppt/media/image1.png': new Uint8Array(png),
  };
  writeFileSync(new URL('deck.pptx', dir), zipSync(files));
}

// ---- XLSX ----
{
  const wb = XLSX.utils.book_new();
  const rows = [['Month', 'Region', 'Units', 'Revenue']];
  for (let i = 1; i <= 80; i += 1) rows.push([`Month ${i}`, ['North', 'South', 'East', 'West'][i % 4], i * 3, i * 125.5]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sales');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Note'], ['Figures are estimates'], ['Checked by the audit team']]), 'Notes');
  writeFileSync(new URL('sales.xlsx', dir), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

writeFileSync(new URL('notes.md', dir), `# Meeting Notes\n\nWe agreed on **three** things and one *maybe*.\n\n## Actions\n\n1. Book the hall\n2. Send invites\n\n- [x] Draft agenda\n- [ ] Order food\n\n| Name | Task |\n| --- | --- |\n| Asha | Venue |\n| Ben | Budget |\n\n\`\`\`js\nconst total = items.reduce((a, b) => a + b, 0);\n\`\`\`\n\n> Remember the deadline.\n\n<script>alert(1)</script>\n\nVisit [our site](https://example.com).\n`);
writeFileSync(new URL('letter.txt', dir), `Dear neighbour,\n\n\tThank you for the lovely garden party.\nCafé crème and naïve résumé — Ελληνικά, Русский.\n\n${'This line repeats to fill the page with wrapped text. '.repeat(40)}\n\nKind regards,\nSam\n`);
writeFileSync(new URL('page.html', dir), `<!doctype html><html><head><title>Product Sheet</title><style>body{color:red}</style><script>document.write('evil')</script></head><body><h1 style="text-align:center">Product Sheet</h1><p>The <strong>Model X</strong> kettle boils in <em>90 seconds</em>. <span style="color:#c2410c">Limited offer.</span></p><ul><li>1.7 litres</li><li>Auto shut-off</li></ul><table><thead><tr><th>Spec</th><th>Value</th></tr></thead><tbody><tr><td>Power</td><td>2200 W</td></tr></tbody></table><img src="data:image/png;base64,${png.toString('base64')}" width="300"><img src="https://example.com/tracker.png"><p><a href="https://example.com/buy">Buy now</a></p></body></html>`);
console.log('create fixtures written');
