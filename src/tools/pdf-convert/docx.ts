import { XML_HEAD, appProps, coreProps, packZip } from './ooxml.ts';
import { escapeXml as x } from './text-extract.ts';

export type DocBlock =
  | { t: 'p'; text: string; bold?: boolean; level?: number }
  | { t: 'break' }
  | { t: 'image'; data: Uint8Array; ext: 'png' | 'jpeg'; widthPt: number; heightPt: number; page: { w: number; h: number } };

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const tw = (pt: number) => Math.round(pt * 20);
const emu = (pt: number) => Math.round(pt * 12700);

function sect(w: number, h: number, margin: number) {
  return `<w:sectPr><w:pgSz w:w="${tw(w)}" w:h="${tw(h)}"${w > h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(margin)}" w:right="${tw(margin)}" w:bottom="${tw(margin)}" w:left="${tw(margin)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
}

export async function buildDocx(blocks: DocBlock[], opts: { title: string; page: { w: number; h: number } }): Promise<Blob> {
  const media: Record<string, Uint8Array> = {};
  const rels: string[] = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'];
  const body: string[] = [];
  let img = 0;
  const images = blocks.filter((b) => b.t === 'image').length;
  for (const b of blocks) {
    if (b.t === 'break') body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    else if (b.t === 'p') {
      const style = b.level ? `<w:pStyle w:val="Heading${b.level}"/>` : '';
      const rpr = b.bold && !b.level ? '<w:rPr><w:b/></w:rPr>' : '';
      body.push(`<w:p>${style ? `<w:pPr>${style}</w:pPr>` : ''}<w:r>${rpr}<w:t xml:space="preserve">${x(b.text)}</w:t></w:r></w:p>`);
    } else {
      img += 1;
      const rid = `rIdImg${img}`;
      media[`word/media/image${img}.${b.ext}`] = b.data;
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${img}.${b.ext}"/>`);
      const cx = emu(b.widthPt);
      const cy = emu(b.heightPt);
      const drawing = `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${img}" name="Page ${img}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${img}" name="image${img}.${b.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
      // Each page picture sits in its own section, sized to that page, so mixed page sizes keep their shape.
      const last = img === images;
      const ppr = `<w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>${last ? '' : sect(b.page.w, b.page.h, 0)}</w:pPr>`;
      body.push(`<w:p>${ppr}<w:r>${drawing}</w:r></w:p>`);
    }
  }
  const lastImage = [...blocks].reverse().find((b) => b.t === 'image') as Extract<DocBlock, { t: 'image' }> | undefined;
  const finalSect = lastImage ? sect(lastImage.page.w, lastImage.page.h, 0) : sect(opts.page.w, opts.page.h, 56.7);
  const document = `${XML_HEAD}<w:document ${W}><w:body>${body.join('')}${finalSect}</w:body></w:document>`;
  const heading = (n: number, size: number) =>
    `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  const styles = `${XML_HEAD}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading(1, 36)}${heading(2, 30)}${heading(3, 26)}</w:styles>`;
  const types = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  const rootRels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  return packZip(
    {
      '[Content_Types].xml': types,
      '_rels/.rels': rootRels,
      'word/document.xml': document,
      'word/styles.xml': styles,
      'word/_rels/document.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
      'docProps/core.xml': coreProps(x(opts.title)),
      'docProps/app.xml': appProps('Sarva'),
      ...media,
    },
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
}
