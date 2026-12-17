import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const lockIcon = 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4';
const t = (impl: string, description: string, icon = lockIcon): ReadyInfo => ({ impl, description, accepts: pdf, icon });

const tools: Record<string, ReadyInfo> = {
  'protect-pdf': t('protect-pdf', 'Add a password to a PDF so only people who know it can open it. AES-256, done on your device.'),
  'unlock-pdf': t('unlock-pdf', 'Remove the password and limits from a PDF you can open, and save a free copy.', 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2'),
  'change-pdf-password': t('change-pdf-password', 'Open a PDF with its current password and set a new one, or remove it.'),
  'restrict-pdf-permissions': t('restrict-pdf-permissions', 'Block printing, copying or editing of a PDF while it still opens without a password.'),
};

export default tools;
