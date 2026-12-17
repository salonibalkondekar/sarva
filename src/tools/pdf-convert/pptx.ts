import { XML_HEAD, appProps, coreProps, packZip } from './ooxml.ts';
import { escapeXml as x } from './text-extract.ts';

export interface Slide {
  jpeg: Uint8Array;
  /** Page size in points, to place the picture with the right shape. */
  w: number;
  h: number;
  notes?: string;
}

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const emu = (pt: number) => Math.round(pt * 12700);
const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const rels = (items: [string, string, string][]) =>
  `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${REL}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;

const THEME = `${XML_HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Sarva"><a:themeElements><a:clrScheme name="Sarva"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="0F766E"/></a:accent1><a:accent2><a:srgbClr val="7C3AED"/></a:accent2><a:accent3><a:srgbClr val="C2410C"/></a:accent3><a:accent4><a:srgbClr val="1D4ED8"/></a:accent4><a:accent5><a:srgbClr val="BE123C"/></a:accent5><a:accent6><a:srgbClr val="4D7C0F"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Sarva"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Sarva"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;

export async function buildPptx(slides: Slide[], title: string): Promise<Blob> {
  // Slide size follows the first page; other pages are fitted inside it.
  const first = slides[0];
  let cx = emu(first.w);
  let cy = emu(first.h);
  // PowerPoint allows slide sides between 1 and 56 inches.
  const k = Math.min(Math.max(1, 914400 / Math.min(cx, cy)), 51206400 / Math.max(cx, cy));
  cx = Math.round(cx * k);
  cy = Math.round(cy * k);
  const withNotes = slides.some((s) => s.notes?.trim());
  const files: Record<string, string | Uint8Array> = {};
  const overrides: string[] = [];
  const ov = (part: string, type: string) => overrides.push(`<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}"/>`);

  const presRels: [string, string, string][] = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml']];
  if (withNotes) presRels.push(['rId3', 'notesMaster', 'notesMasters/notesMaster1.xml']);
  const sldIds: string[] = [];

  slides.forEach((s, i) => {
    const n = i + 1;
    // Fit the page picture inside the slide, centred.
    const scale = Math.min(cx / emu(s.w), cy / emu(s.h));
    const w = Math.round(emu(s.w) * scale);
    const h = Math.round(emu(s.h) * scale);
    const offX = Math.round((cx - w) / 2);
    const offY = Math.round((cy - h) / 2);
    files[`ppt/media/page${n}.jpeg`] = s.jpeg;
    files[`ppt/slides/slide${n}.xml`] = `${XML_HEAD}<p:sld ${NS}><p:cSld><p:spTree>${GROUP}<p:pic><p:nvPicPr><p:cNvPr id="2" name="Page ${n}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    const sRels: [string, string, string][] = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', `../media/page${n}.jpeg`]];
    if (withNotes) {
      sRels.push(['rId3', 'notesSlide', `../notesSlides/notesSlide${n}.xml`]);
      const paras = (s.notes ?? '').split('\n').map((t) => `<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${x(t)}</a:t></a:r></a:p>`).join('') || '<a:p><a:endParaRPr lang="en-US"/></a:p>';
      files[`ppt/notesSlides/notesSlide${n}.xml`] = `${XML_HEAD}<p:notes ${NS}><p:cSld><p:spTree>${GROUP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
      files[`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`] = rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${n}.xml`]]);
      ov(`/ppt/notesSlides/notesSlide${n}.xml`, 'presentationml.notesSlide+xml');
    }
    files[`ppt/slides/_rels/slide${n}.xml.rels`] = rels(sRels);
    ov(`/ppt/slides/slide${n}.xml`, 'presentationml.slide+xml');
    const rid = `rId${10 + n}`;
    presRels.push([rid, 'slide', `slides/slide${n}.xml`]);
    sldIds.push(`<p:sldId id="${255 + n}" r:id="${rid}"/>`);
  });

  files['ppt/presentation.xml'] = `${XML_HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${withNotes ? '<p:notesMasterIdLst><p:notesMasterId r:id="rId3"/></p:notesMasterIdLst>' : ''}<p:sldIdLst>${sldIds.join('')}</p:sldIdLst><p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  presRels.push(['rId4', 'presProps', 'presProps.xml'], ['rId5', 'viewProps', 'viewProps.xml'], ['rId6', 'tableStyles', 'tableStyles.xml']);
  files['ppt/_rels/presentation.xml.rels'] = rels(presRels);
  files['ppt/presProps.xml'] = `${XML_HEAD}<p:presentationPr ${NS}/>`;
  files['ppt/viewProps.xml'] = `${XML_HEAD}<p:viewPr ${NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`;
  files['ppt/tableStyles.xml'] = `${XML_HEAD}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;
  files['ppt/slideMasters/slideMaster1.xml'] = `${XML_HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GROUP}</p:spTree></p:cSld>${CLRMAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`;
  files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]);
  files['ppt/slideLayouts/slideLayout1.xml'] = `${XML_HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${GROUP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]);
  files['ppt/theme/theme1.xml'] = THEME;
  ov('/ppt/presentation.xml', 'presentationml.presentation.main+xml');
  ov('/ppt/presProps.xml', 'presentationml.presProps+xml');
  ov('/ppt/viewProps.xml', 'presentationml.viewProps+xml');
  ov('/ppt/tableStyles.xml', 'presentationml.tableStyles+xml');
  ov('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster+xml');
  ov('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout+xml');
  ov('/ppt/theme/theme1.xml', 'theme+xml');
  if (withNotes) {
    files['ppt/notesMasters/notesMaster1.xml'] = `${XML_HEAD}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GROUP}</p:spTree></p:cSld>${CLRMAP}</p:notesMaster>`;
    files['ppt/notesMasters/_rels/notesMaster1.xml.rels'] = rels([['rId1', 'theme', '../theme/theme2.xml']]);
    files['ppt/theme/theme2.xml'] = THEME;
    ov('/ppt/notesMasters/notesMaster1.xml', 'presentationml.notesMaster+xml');
    ov('/ppt/theme/theme2.xml', 'theme+xml');
  }
  files['docProps/core.xml'] = coreProps(x(title));
  files['docProps/app.xml'] = appProps('Sarva');
  files['_rels/.rels'] = rels([
    ['rId1', 'officeDocument', 'ppt/presentation.xml'],
    ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'],
    ['rId3', 'extended-properties', 'docProps/app.xml'],
  ]);
  files['[Content_Types].xml'] = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>${overrides.join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  return packZip(files, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}
