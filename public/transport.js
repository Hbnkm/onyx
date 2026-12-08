// A single connection per page. Serialize updates so a slower earlier change
// can never overwrite a newer Wisp setting in the shared Bare-Mux worker.
(() => {
  let connection;
  let queue = Promise.resolve();
  let generation = 0;
  let lastError = null;
  function getConnection() {
    if (!connection) {
      if (!window.BareMux || !window.SharedWorker) throw new Error('Bare-Mux requires SharedWorker support.');
      connection = new BareMux.BareMuxConnection('/baremux/worker.js');
    }
    return connection;
  }
  function apply(wisp) {
    const requested = ++generation;
    const update = queue.catch(() => {}).then(async () => {
      // If edits arrive faster than the worker can update, skip stale values.
      if (requested !== generation) return;
      const mux = getConnection();
      await mux.setTransport('/baremux/onyx-transport.mjs', [{ bare: location.origin + '/api/bare', wisp }]);
      if (await mux.getTransport() !== '/baremux/onyx-transport.mjs') throw new Error('Bare-Mux did not activate the Onyx transport.');
      if (requested === generation) lastError = null;
    });
    queue = update.catch(error => { if (requested === generation) lastError = error; });
    return update;
  }
  async function ready() {
    // A setting may change while an earlier update is in progress.
    let current;
    do { current = queue; await current; } while (current !== queue);
    if (lastError) throw lastError;
  }
  window.OnyxTransportManager = { apply, ready };
})();
