import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const qr = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2';
const bars = 'M4 5v14M7 5v14M9 5v14M12 5v14M15 5v14M17 5v14M20 5v14';

const tools: Record<string, ReadyInfo> = {
  'qr-code-generator': t('qr-code-generator', 'QR codes for links, text, email, calls and messages. Your colours, round dots, a logo in the middle, PNG or SVG.', qr),
  'wi-fi-qr-code': t('wi-fi-qr-code', 'A code guests scan to join your Wi-Fi without typing the password, and a card to print for the wall.', 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01'),
  'vcard-qr-code': t('vcard-qr-code', 'A contact card in a QR code: scanning offers to save your name, number, email and address. Also saves a .vcf file.', 'M4 5h16v14H4zM9 10a2 2 0 1 0 0 .01M6.5 16c.5-2 4.5-2 5 0M14 9h4M14 12h4'),
  'qr-code-scanner': t('qr-code-scanner', 'Read QR codes and barcodes with your camera or from a picture. Wi-Fi, contacts, UPI and links are explained before you open anything.', 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10'),
  'barcode-generator': t('barcode-generator', 'Code 128, Code 39, EAN-13, EAN-8, UPC-A and ITF-14 barcodes. Check digits worked out, PNG or SVG.', bars),
  'ean-13-barcode': t('barcode-generator', 'EAN-13 product barcodes with the check digit worked out and the GS1 country prefix named.', bars),
  'upc-a-barcode': t('barcode-generator', 'UPC-A barcodes for the US and Canada, with the check digit worked out.', bars),
  'upi-qr-code': t('upi-qr-code', 'A UPI QR code any Indian payments app can scan, with your name, a fixed amount if you like, and a card to print.', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM15 14l2 6 2-6M14 17h6'),
};

export default tools;
