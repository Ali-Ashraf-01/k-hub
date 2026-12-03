// Minimal browser globals so React SSR can execute browser-only modules.
const store = new Map();

const localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
  key: (index) => [...store.keys()][index] ?? null,
  get length() {
    return store.size;
  },
};

globalThis.localStorage = localStorage;

const documentStub = {
  documentElement: {
    style: {},
    lang: "",
    dir: "",
    setAttribute() {},
    getAttribute() {
      return null;
    },
  },
  body: { style: {} },
  head: { appendChild() {} },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({
    style: {},
    setAttribute() {},
    appendChild() {},
    getContext: () => null,
    addEventListener() {},
    removeEventListener() {},
  }),
  createTextNode: () => ({}),
  addEventListener() {},
  removeEventListener() {},
};

globalThis.document = documentStub;

const windowStub = {
  localStorage,
  document: documentStub,
  navigator: { userAgent: "node", platform: "node", language: "en" },
  location: { pathname: "/", search: "", hash: "", href: "/", origin: "" },
  history: { scrollRestoration: "auto", pushState() {}, replaceState() {} },
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {
    return true;
  },
  atob: (value) => Buffer.from(value, "base64").toString("binary"),
  btoa: (value) => Buffer.from(value, "binary").toString("base64"),
  scrollTo() {},
  scrollX: 0,
  scrollY: 0,
  innerWidth: 1280,
  innerHeight: 800,
  requestAnimationFrame: () => 0,
  cancelAnimationFrame() {},
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  Worker: class Worker {
    postMessage() {}
    terminate() {}
    addEventListener() {}
    removeEventListener() {}
  },
  Blob: globalThis.Blob,
  URL: globalThis.URL,
  matchMedia: () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }),
};

// heic2any builds a worker URL at module load; Node's implementation only
// accepts its own Blob instances, so neutralise it for SSR.
globalThis.URL.createObjectURL = () => "blob:stub";
globalThis.URL.revokeObjectURL = () => {};

globalThis.window = windowStub;
globalThis.Worker = windowStub.Worker;

try {
  globalThis.navigator = globalThis.navigator ?? windowStub.navigator;
} catch {
  /* read-only navigator on newer Node — already provided */
}
