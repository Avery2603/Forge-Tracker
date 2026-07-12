// Polyfills the window.storage API (get/set/delete/list) that the app was
// originally written against inside a Claude.ai artifact, backing it with
// real browser localStorage so the exact same App.jsx code works standalone.
// Matches the documented contract: getting a missing key throws rather than
// returning null.
const PREFIX = "forge:";

function install() {
  if (window.storage) return; // already installed (e.g. hot reload)
  window.storage = {
    async get(key, shared = false) {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null) throw new Error(`Key not found: ${key}`);
      return { key, value: raw, shared };
    },
    async set(key, value, shared = false) {
      localStorage.setItem(PREFIX + key, value);
      return { key, value, shared };
    },
    async delete(key, shared = false) {
      localStorage.removeItem(PREFIX + key);
      return { key, deleted: true, shared };
    },
    async list(prefix = "", shared = false) {
      const keys = Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIX + prefix))
        .map((k) => k.slice(PREFIX.length));
      return { keys, prefix, shared };
    },
  };
}

install();
