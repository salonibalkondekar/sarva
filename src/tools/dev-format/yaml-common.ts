import type { Document, YAMLError } from 'yaml';

/** Every document in the text (a file can hold several, split by ---). */
export async function yamlDocs(text: string): Promise<Document.Parsed[]> {
  const Y = await import('yaml');
  return Y.parseAllDocuments(text, { intAsBigInt: true, uniqueKeys: true, merge: true }) as Document.Parsed[];
}

export function yamlError(e: YAMLError): string {
  const at = e.linePos?.[0];
  const msg = e.message.split('\n')[0].replace(/ at line \d+, column \d+:?$/, '');
  return at ? `Line ${at.line}, column ${at.col}: ${msg}` : msg;
}
