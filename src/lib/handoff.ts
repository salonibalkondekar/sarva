// Passes files from the home page drop zone to a tool page. The files are
// kept in this browser's IndexedDB for the few moments between the two
// pages and deleted as soon as the tool picks them up.
const DB = 'sarva';
const STORE = 'handoff';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** `to`: the page path meant to receive the files; other pages leave them alone. */
export async function putHandoff(files: File[], to?: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ files, at: Date.now(), to }, 'files');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function takeHandoff(): Promise<File[]> {
  try {
    const db = await open();
    const value = await new Promise<{ files: File[]; at: number; to?: string } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const req = store.get('files');
      req.onsuccess = () => {
        const v = req.result as { to?: string } | undefined;
        if (v?.to && v.to !== location.pathname) return resolve(undefined);
        store.delete('files');
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    // Ignore anything older than two minutes: it was not meant for this visit.
    if (!value || Date.now() - value.at > 120_000) return [];
    return value.files;
  } catch {
    return [];
  }
}
