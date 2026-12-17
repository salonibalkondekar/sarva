import { jsonError } from './json.ts';

export type JsonRead = { ok: true; data: unknown; lines: boolean } | { ok: false; line: number; col: number; message: string };

/** Parses JSON, or JSON Lines (one value per line) when that's what it is. */
export function readJson(text: string): JsonRead {
  const t = text.replace(/^﻿/, '');
  try {
    return { ok: true, data: JSON.parse(t), lines: false };
  } catch (e) {
    const rows = t.split(/\r?\n/).filter((l) => l.trim());
    if (rows.length > 1) {
      try {
        return { ok: true, data: rows.map((l) => JSON.parse(l)), lines: true };
      } catch {
        /* not JSON Lines either */
      }
    }
    return { ok: false, ...jsonError(t, e) };
  }
}
