// Shared by window and service worker; independent of UV's cookie database.
(() => {
  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('onyx-config', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('settings');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Onyx settings database is blocked.'));
    });
  }
  async function getWisp() {
    const db = await open();
    try { return await new Promise((resolve, reject) => { const tx = db.transaction('settings', 'readonly'); const request = tx.objectStore('settings').get('wisp'); request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : ''); request.onerror = () => reject(request.error); }); } finally { db.close(); }
  }
  let writes = Promise.resolve();
  function setWisp(value) {
    const next = writes.catch(() => {}).then(async () => {
      const db = await open();
      try { await new Promise((resolve, reject) => { const tx = db.transaction('settings', 'readwrite'); tx.objectStore('settings').put(value, 'wisp'); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Settings write aborted.')); }); } finally { db.close(); }
    });
    writes = next;
    return next;
  }
  globalThis.OnyxSettingsStore = { getWisp, setWisp };
})();
