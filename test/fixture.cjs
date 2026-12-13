// Exercise the plugin against a fake vault and a deterministic clock.
const vm = require("node:vm");

class Bus {
  refs = new Map();
  on(name, fn) {
    const list = this.refs.get(name) ?? new Set();
    const ref = { name, fn, owner: this };
    list.add(ref);
    this.refs.set(name, list);
    return ref;
  }
  count(name) { return this.refs.get(name)?.size ?? 0; }
  emit(name, ...args) { for (const ref of [...(this.refs.get(name) ?? [])]) ref.fn(...args); }
  offref(ref) { this.refs.get(ref.name)?.delete(ref); }
}

const fixtureSettings = () => ({
  watchFolder: "", keywords: "", delayTime: 2000, delayTimeUnit: "ms",
  priorityMode: "rule", scanFolder: "", realTimeMonitoring: true,
  rules: ["red", "blue", "done", "closed", "stored", "green", "yellow"].map((triggerValue, i) => ({
    watchProperty: i >= 2 && i <= 4 ? "status" : "tags", triggerValue, id: i + 1, enabled: true,
    targetFolder: "dest" + (i), blockingValue: "", copyMode: false, archiveFolder: false,
    watchMode: "property", matchMode: "exact", filenamePattern: "", sourceFolder: "",
  })),
});
const settle = () => new Promise((r) => setImmediate(r));
async function fixture(source, settings = fixtureSettings(), ready = true) {
  const document = { hidden: false };
  const items = new Map(), caches = new WeakMap(), moves = [], notices = [], commands = [], timers = new Map();
  const count = { reads: 0, scans: 0, timers: 0, creates: 0 };
  let clock = 0, index = 0, finishLayout;
  const vault = Object.assign(new Bus(), {
    getAbstractFileByPath: (rel) => items.get(rel) ?? null,
    createFolder: async (rel) => { count.creates++; items.set(rel, { path: rel, children: [] }); },
    getMarkdownFiles: () => { count.scans++; return [...items.values()].filter((x) => x.extension === "md"); },
  });
  const metadataCache = Object.assign(new Bus(), {
    getFileCache: (file) => { count.reads++; return caches.get(file) ?? null; },
  });
  const app = {
    vault, metadataCache, workspace: { onLayoutReady: (cb) => { finishLayout = cb; } },
    fileManager: { async renameFile(file, dest) {
      const src = file.path;
      if (items.has(dest) || items.get(src) !== file) throw new Error("collision");
      moves.push([src, dest]);
      items.delete(src);
      file.path = dest;
      file.parent = items.get(dest.slice(0, dest.lastIndexOf("/")));
      items.set(dest, file);
      vault.emit("rename", file, src);
    } },
  };
  class Plugin {
    constructor(app, manifest) { this.app = app; this.manifest = manifest; this.cleanup = []; }
    async loadData() { return settings; }
    async saveData() { throw Error("no settings writes in comparison"); }
    register(cb) { this.cleanup.push(cb); }
    registerEvent(ref) { this.register(() => ref.owner.offref(ref)); }
    addCommand(cmd) { commands.push(cmd); }
    addSettingTab() {}
    stop() { this.onunload(); for (const cb of this.cleanup.splice(0)) cb(); }
  }
  class Notice { constructor(message) { notices.push(message); } }
  const stub = { Plugin, Notice, PluginSettingTab: class {}, Setting: class {}, FuzzySuggestModal: class {}, Modal: class {}, Platform: {} };
  const module = { exports: {} };
  const timeout = (fn, delay) => { count.timers++; timers.set(++index, { fn, at: clock + delay }); return index; };
  vm.runInNewContext(source, { module, document, require: (id) => {
    if (id !== "obsidian") throw Error("unexpected dependency");
    return stub;
  }, setTimeout: timeout, clearTimeout: (id) => timers.delete(id), performance: { now: () => clock } }, { timeout: 3000 });
  const plugin = new module.exports(app, { version: "3.2.2" });
  await plugin.onload();
  if (ready) finishLayout();
  for (const rule of settings.rules) items.set(rule.targetFolder, { path: rule.targetFolder, children: [] });
  const add = (name, frontmatter, folder = "inbox") => {
    const file = { name, path: folder + "/" + name, basename: name.split(".")[0], parent: { path: folder }, extension: name.split(".").at(-1) };
    items.set(file.path, file);
    if (frontmatter !== undefined) caches.set(file, { frontmatter });
    return file;
  };
  function indexed(file, frontmatter) {
    caches.set(file, { frontmatter });
    metadataCache.emit("changed", file, "", caches.get(file));
  }
  async function tick(ms) {
    clock += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= clock && timers.delete(id)) timer.fn();
    await settle();
  }
  return { app, vault, metadataCache, moves, timers, plugin, notices, count, items, document, settings, commands, finishLayout, add, indexed, tick, caches };
}
module.exports = { fixture, fixtureSettings, settle };
