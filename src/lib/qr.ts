// Reading and drawing QR codes on this device.
// Reading uses jsQR (Apache-2.0); drawing uses uqr (MIT). Both load only when needed.

/** The text in the first QR code found in a picture, or null. */
export async function readQr(file: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(file);
  const { default: jsQR } = await import('jsqr');
  // Big screenshots are scaled down first; jsQR is faster and just as good on smaller pictures.
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  for (const s of scale < 1 ? [scale, 1] : [1]) {
    const w = Math.round(bmp.width * s);
    const h = Math.round(bmp.height * s);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const hit = jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (hit?.data) {
      bmp.close();
      return hit.data;
    }
  }
  bmp.close();
  return null;
}

/** An SVG QR code for the text. */
export async function qrSvg(text: string, opts: { ecc?: 'L' | 'M' | 'Q' | 'H'; border?: number } = {}): Promise<string> {
  const { renderSVG } = await import('uqr');
  return renderSVG(text, { ecc: opts.ecc ?? 'M', border: opts.border ?? 2 });
}
