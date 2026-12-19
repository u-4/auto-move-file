const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const { fixture, fixtureSettings, settle } = require("./fixture.cjs");
const source = fs.readFileSync(require.resolve("../main.js"), "utf8");
const green = { tags: ["green"] };
const yellow = { tags: ["yellow"] };
const wait = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };

test("layout, unrelated metadata, non-note changes, and stop never start a bulk pass", async () => {
  const s = await fixture(source, undefined, false);
  const f = s.add("item.md", green);
  s.vault.emit("create", f);
  s.indexed(f, green);
  assert.equal(s.vault.count("create"), 0);
  s.finishLayout();
  s.indexed(f, green);
  const asset = s.add("asset.gif", yellow);
  for (const event of ["create", "modify", "rename"]) s.vault.emit(event, asset);
  assert.equal(s.timers.size, 0);
  assert.equal(s.moves.length, 0);
  assert.equal(s.count.scans, 0);
  assert.deepEqual(s.commands.map((c) => c.id), ["check-active-file", "check-all-files"]);
  s.plugin.stop();
  assert.equal(s.metadataCache.count("changed"), 0);
  assert.equal(s.vault.count("create"), 0);
  const late = await fixture(source, undefined, false);
  late.plugin.stop();
  late.finishLayout();
  assert.equal(late.vault.count("create"), 0);
});

test("a new external note moves once on first indexing, or immediately if already indexed", async () => {
  const s = await fixture(source);
  const a = s.add("one.md"), b = s.add("two.md", yellow);
  s.vault.emit("create", a);
  s.vault.emit("create", b);
  assert.equal(a.path, "inbox/one.md");
  assert.equal(b.path, "dest6/two.md");
  s.indexed(a, { tags: ["yellow", "green"] });
  s.indexed(a, yellow);
  assert.equal(a.path, "dest5/one.md");
  await settle();
  assert.equal(s.moves.length, 2);
});

test("hidden edits wait for the edited file's new properties, ignoring stale and unrelated values", async () => {
  const s = await fixture(source);
  s.document.hidden = true;
  const f = s.add("p.md", { tags: ["red"] });
  s.vault.emit("modify", f);
  s.indexed(s.add("different.md"), green);
  await s.tick(4000);
  assert.deepEqual(s.moves, []);
  s.indexed(f, yellow);
  await settle();
  assert.deepEqual(s.moves, [["inbox/p.md", "dest6/p.md"]]);
});

test("a visible edit observes the configured delay and never moves early during a burst", async () => {
  const s = await fixture(source);
  const f = s.add("entry.md", {});
  s.vault.emit("modify", f);
  s.indexed(f, green);
  await s.tick(1500);
  s.vault.emit("modify", f);
  s.indexed(f, yellow);
  assert.equal(s.timers.size, 1);
  await s.tick(499);
  assert.equal(s.moves.length, 0);
  await s.tick(1);
  assert.deepEqual(s.moves, [["inbox/entry.md", "dest6/entry.md"]]);
  await s.tick(3000);
  assert.equal(s.moves.length, 1);
});

test("metadata completed before a visible change is accepted when its file stamp agrees", async () => {
  const s = await fixture(source);
  const f = s.add("p.md", green);
  f.stat = { size: 170, mtime: 11 };
  s.metadataCache.fileCache = { [f.path]: { ...f.stat } };
  s.vault.emit("modify", f);
  await s.tick(2000);
  assert.equal(f.path, "dest5/p.md");
});

test("a rename cannot bypass an edit still waiting for fresh metadata", async () => {
  const s = await fixture(source);
  const f = s.add("p.md", { tags: ["red"] });
  f.stat = { size: 110, mtime: 2 };
  s.metadataCache.fileCache = { [f.path]: { size: 190, mtime: 1 } };
  s.vault.emit("modify", f);
  s.vault.emit("rename", f, "old.md");
  await s.tick(2000);
  assert.equal(s.moves.length, 0);
  s.metadataCache.fileCache[f.path] = { ...f.stat };
  s.indexed(f, yellow);
  assert.equal(f.path, "dest6/p.md");
});

test("late metadata and a newer update cannot send a note to an old destination", async () => {
  const s = await fixture(source);
  s.document.hidden = true;
  const f = s.add("p.md", {});
  f.stat = { size: 99, mtime: 3 };
  s.metadataCache.fileCache = { [f.path]: { size: 90, mtime: 2 } };
  s.vault.emit("modify", f);
  s.vault.emit("modify", f);
  s.indexed(f, { tags: ["red"] });
  assert.deepEqual(s.moves, []);
  s.metadataCache.fileCache[f.path] = { ...f.stat };
  s.indexed(f, green);
  assert.equal(f.path, "dest5/p.md");
});

test("same folder stays silent, duplicate destination remains untouched, and no match leaves the note alone", async () => {
  const s = await fixture(source);
  const taken = s.add("p.md", green, "dest5");
  const none = s.add("stay.md", {}, "dest1");
  for (const f of [taken, none]) s.vault.emit("create", f);
  assert.deepEqual(s.notices, []);
  const f = s.add("p.md", green);
  s.vault.emit("create", f);
  assert.equal(s.notices.length, 1);
  assert.equal(s.items.get("dest5/p.md"), taken);
  assert.equal(f.path, "inbox/p.md");
  assert.deepEqual(s.moves, []);
});

test("no move after deletion, replacement at the same path, disabling, or unloading", async () => {
  for (const how of ["delete", "replacement", "disable", "unload"]) {
    const s = await fixture(source);
    const file = s.add("a.md", {});
    s.vault.emit("modify", file);
    s.indexed(file, green);
    if (how === "delete") { s.vault.emit("delete", file); s.items.delete(file.path); }
    if (how === "replacement") s.add("a.md", green);
    if (how === "disable") s.plugin.settings.realTimeMonitoring = false;
    if (how === "unload") s.plugin.stop();
    await s.tick(3000);
    assert.deepEqual(s.moves, [], how);
    assert.equal(s.timers.size, 0);
  }
});

test("while a missing destination is created, a new edit invalidates the old move", async () => {
  const s = await fixture(source);
  const gate = wait();
  s.items.delete("dest0");
  s.vault.createFolder = async (path) => { await gate.promise; s.items.set(path, { path }); };
  const f = s.add("example.md", { tags: ["red"] });
  s.vault.emit("create", f);
  s.vault.emit("modify", f);
  gate.resolve();
  await settle();
  assert.equal(s.moves.length, 0);
  s.indexed(f, yellow);
  await s.tick(2000);
  assert.deepEqual(s.moves, [["inbox/example.md", "dest6/example.md"]]);
});

test("a change arriving while another move runs is reconsidered once with the latest tags", async () => {
  const s = await fixture(source);
  const f = s.add("p.md", green);
  const gate = wait();
  const move = s.app.fileManager.renameFile;
  let calls = 0;
  s.app.fileManager.renameFile = async (...args) => { calls++; await gate.promise; await move(...args); };
  s.vault.emit("create", f);
  s.document.hidden = true;
  s.vault.emit("modify", f);
  s.indexed(f, yellow);
  assert.equal(calls, 1);
  gate.resolve();
  await settle();
  assert.equal(f.path, "dest6/p.md");
  assert.equal(calls, 2);
});

test("the fast path declines other rule types and still supports a manual preview", async () => {
  const settings = fixtureSettings();
  settings.rules[0].matchMode = "fuzzy";
  const s = await fixture(source, settings);
  assert.equal(s.plugin.localMonitor.exact, false);
  const f = s.add("x.md", { tags: ["redder"] });
  s.vault.emit("create", f);
  assert.equal(s.moves.length, 0);
  s.vault.emit("modify", f);
  s.indexed(f, { tags: ["redder"] });
  await s.tick(2000);
  assert.equal(f.path, "dest0/x.md");
  const manual = s.add("y.md", green);
  const plan = s.plugin.planActions([manual], false);
  assert.equal(plan.rows[0].to, "dest5/y.md");
  assert.equal(manual.path, "inbox/y.md");
});

test("a burst has one shared listener, no retained registrations and at most one timer per note", async () => {
  const m = await load(source);
  assert.equal(m.assetCallbacks, 1);
  assert.equal(m.peak, 1);
  assert.equal(m.left, 1);
  assert.equal(m.retained, 0);
  assert.equal(m.pending, 5);
  assert.equal(m.reads, 200);
});

test("a rename between a hidden write and indexing cannot leave the decision on a suspended timer", async () => {
  const s = await fixture(source);
  s.document.hidden = true;
  const f = s.add("entry.md", green);
  s.vault.emit("modify", f);
  s.vault.emit("rename", f, "earlier.md");
  s.indexed(f, yellow);
  await settle();
  assert.equal(f.path, "dest6/entry.md");
  assert.equal(s.moves.length, 1);
});

test("an external creation that is updated before its first metadata read still moves at indexing", async () => {
  const s = await fixture(source);
  const f = s.add("new.md");
  s.vault.emit("create", f);
  s.vault.emit("modify", f);
  s.indexed(f, green);
  await settle();
  assert.equal(f.path, "dest5/new.md");
  assert.equal(s.timers.size, 0);
});

test("unloading while a directory is being prepared stops the move", async () => {
  const s = await fixture(source);
  const gate = wait();
  s.items.delete("dest0");
  s.vault.createFolder = async (path) => { await gate.promise; s.items.set(path, { path }); };
  s.vault.emit("create", s.add("n.md", { tags: ["red"] }));
  s.plugin.stop();
  gate.resolve();
  await settle();
  assert.deepEqual(s.moves, []);
});

test("a folder spelling with slashes does not re-move a note that is already there", async () => {
  const settings = fixtureSettings();
  settings.rules[0].targetFolder = "/dest0/";
  const s = await fixture(source, settings);
  s.vault.emit("create", s.add("example.md", { tags: ["red"] }, "dest0"));
  await settle();
  assert.equal(s.moves.length, 0);
  assert.equal(s.notices.length, 0);
});

test("a conflicting tag, invalid scalar or a new filename rule preserves previous behavior", async () => {
  const settings = fixtureSettings();
  settings.rules.push({ ...settings.rules[0], watchMode: "filename", filenamePattern: "unrelated" });
  const s = await fixture(source, settings);
  const f = s.add("a.md", green);
  s.vault.emit("modify", f);
  await s.tick(2000);
  assert.equal(f.path, "inbox/a.md");
  s.vault.emit("rename", f, "before.md");
  await s.tick(2000);
  assert.equal(f.path, "dest5/a.md");
});

test("a move rejected by the app never produces a success notice or a second attempt", async () => {
  const s = await fixture(source);
  let tries = 0;
  s.app.fileManager.renameFile = async () => { tries++; throw Error("test refusal"); };
  const f = s.add("kept.md", green);
  s.vault.emit("create", f);
  await s.tick(5000);
  assert.equal(tries, 1);
  assert.equal(f.path, "inbox/kept.md");
  assert.equal(s.notices.length, 1);
  assert.match(s.notices[0], /test refusal/u);
});

test("removing the last routing tag leaves the note in its current folder unless another rule matches", async () => {
  {
    for (const hidden of [false, true]) {
      const sim = await fixture(source);
      sim.document.hidden = hidden;
      for (const start of [0, 1]) {
        for (const next of [null, 5, 6]) {
          const initial = sim.settings.rules[start];
          const target = next === null ? null : sim.settings.rules[next];
          const original = sim.moves.length;
          const file = sim.add("n" + start + "-" + next + ".md", { tags: [initial.triggerValue] }, initial.targetFolder);
          sim.vault.emit("modify", file);
          sim.indexed(file, { tags: target ? [target.triggerValue] : [] });
          await sim.tick(2200);
          assert.equal(sim.moves.length - original, target ? 1 : 0);
          assert.equal(file.parent.path, (target ?? initial).targetFolder);
        }
      }
      sim.plugin.stop();
    }
  }
});

async function load(source) {
  const sim = await fixture(source);
  sim.document.hidden = true;
  const files = Array.from({ length: 200 }, (_, i) => sim.add("doc" + i + ".md", {}));
  const asset = sim.add("image.webp");
  const actionsBefore = sim.plugin.cleanup.length;
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) sim.vault.emit("modify", asset);
  const assetCallbacks = sim.metadataCache.count("changed");
  for (let i = 0; i < 4; i++) for (const f of files) sim.vault.emit("modify", f);
  const peak = sim.metadataCache.count("changed");
  for (const f of files) sim.indexed(f, { tags: ["neutral"] });
  await settle();
  const ms = Math.round((performance.now() - t0) * 100) / 100;
  const retained = sim.plugin.cleanup.length - actionsBefore, left = sim.metadataCache.count("changed");
  const reads = sim.count.reads;
  sim.document.hidden = false;
  for (let i = 0; i < 500; i++) sim.vault.emit("modify", files[i % 5]);
  const pending = sim.timers.size;
  await sim.tick(2000);
  sim.plugin.stop();
  return { ms, assetCallbacks, peak, left, retained, reads, pending, moved: sim.moves.length };
}

test("concurrent destinations share folder creation without dropping either note", async () => {
  const s = await fixture(source);
  s.items.delete("dest0");
  let creates = 0;
  s.vault.createFolder = async dir => {
    creates++;
    await settle();
    if (s.items.has(dir)) throw Error("folder exists");
    s.items.set(dir, { path: dir, children: [] });
  };
  for (const name of ["item.md", "item2.md"]) s.vault.emit("create", s.add(name, { tags: ["red"] }));
  await settle();
  await settle();
  assert.equal(creates, 1);
  assert.equal(s.moves.length, 2);
  assert.equal(s.plugin.preparing.size, 0);
});

test("case variants of an existing destination block previews and automatic moves", async () => {
  const s = await fixture(source);
  s.add("ABC.md", {}, "dest0");
  s.vault.getAbstractFileByPathInsensitive = path =>
    [...s.items.values()].find(f => f.path.toLowerCase() === path.toLowerCase());
  const file = s.add("abc.md", { tags: ["red"] });
  assert.equal(s.plugin.planActions([file], true).ready, 0);
  s.vault.emit("create", file);
  await settle();
  assert.equal(s.moves.length, 0);
});

test("switching to manual mode discards pending work without disabling previews", async () => {
  const s = await fixture(source);
  const file = s.add("file.md", green);
  s.vault.emit("modify", file);
  s.plugin.settings.realTimeMonitoring = false;
  s.plugin.localMonitor.clearPending();
  assert.equal(s.timers.size, 0);
  assert.equal(s.plugin.planActions([file], false).ready, 1);
  await s.tick(3000);
  assert.equal(s.moves.length, 0);
});

test("a directory may appear in the vault before its creation promise settles", async () => {
  const s = await fixture(source);
  const gate = wait();
  s.items.delete("dest0");
  s.vault.createFolder = async dir => {
    s.items.set(dir, { path: dir, children: [] });
    await gate.promise;
  };
  for (const name of ["one.md", "two.md"]) s.vault.emit("create", s.add(name, { tags: ["red"] }));
  assert.equal(s.moves.length, 0);
  gate.resolve();
  await settle();
  assert.equal(s.moves.length, 2);
  assert.equal(s.plugin.preparing.size, 0);
});

test("excluded folders do not move notes on create, modify or rename", async () => {
  const settings = fixtureSettings();
  settings.ignoreFolders = ["/Excluded/", "Records/Hidden", "", "  ", "/"];
  const properties = [
    ["tags", "family"], ["tags", "Projects"], ["tags", "shared"],
    ["status", "completed"], ["status", "archived"],
  ];
  properties.forEach(([watchProperty, triggerValue], i) => {
    Object.assign(settings.rules[i], { watchProperty, triggerValue });
  });
  const s = await fixture(source, settings);
  const included = ["inbox", "ExcludedMore", "Records/HiddenMore"];
  const excluded = ["Excluded", "Excluded/project", "Records/Hidden"];
  for (const event of ["create", "modify", "rename"]) {
    for (const [i, [property, value]] of properties.entries()) {
      const fields = { [property]: property === "tags" ? [value] : value };
      for (const [j, folder] of [...included, ...excluded].entries()) {
        const note = s.add(`${event}-${i}-${j}.md`, fields, folder);
        s.vault.emit(event, note, "previous.md");
        s.indexed(note, fields);
        await s.tick(2000);
        assert.equal(note.path, `${included.includes(folder) ? settings.rules[i].targetFolder : folder}/${note.name}`);
      }
    }
  }
  assert.equal(s.moves.length, 3 * properties.length * included.length);
});

test("a queued or indexing note renamed into an excluded folder stays there", async () => {
  for (const event of ["create", "modify"]) {
    const settings = fixtureSettings();
    settings.ignoreFolders = ["Excluded/"];
    const s = await fixture(source, settings);
    const file = s.add("item.md");
    s.vault.emit(event, file);
    s.items.delete(file.path);
    file.path = "Excluded/item.md";
    file.parent.path = "Excluded";
    s.items.set(file.path, file);
    s.vault.emit("rename", file, "inbox/item.md");
    s.indexed(file, green);
    await s.tick(2000);
    assert.equal(file.path, "Excluded/item.md");
    assert.deepEqual(s.moves, []);
  }
});

test("automatic checks respect newly excluded folders after destination preparation starts", async () => {
  for (const matchMode of ["exact", "fuzzy"]) {
    const settings = fixtureSettings();
    settings.rules[0].matchMode = matchMode;
    const s = await fixture(source, settings);
    const gate = wait();
    s.items.delete("dest0");
    s.vault.createFolder = async path => { await gate.promise; s.items.set(path, { path, children: [] }); };
    const file = s.add("item.md", { tags: ["red"] });
    s.vault.emit("modify", file);
    s.indexed(file, { tags: ["red"] });
    await s.tick(2000);
    assert.equal(s.plugin.preparing.size, 1);
    s.plugin.settings.ignoreFolders = ["inbox"];
    gate.resolve();
    await settle();
    assert.equal(file.path, "inbox/item.md");
    assert.deepEqual(s.moves, []);
  }
});

test("fallback property and filename rules cannot move notes out of excluded folders", async () => {
  const settings = fixtureSettings();
  settings.ignoreFolders = ["Excluded"];
  settings.rules[0].matchMode = "fuzzy";
  settings.rules[1].watchMode = "filename";
  settings.rules[1].filenamePattern = "named";
  const s = await fixture(source, settings);
  for (const folder of ["Excluded", "ExcludedMore"]) {
    const property = s.add("property.md", { tags: ["redder"] }, folder);
    const named = s.add("named.md", {}, folder);
    s.vault.emit("rename", property, "old.md");
    s.vault.emit("rename", named, "old-name.md");
    await s.tick(2000);
    assert.equal(property.path, `${folder === "Excluded" ? folder : "dest0"}/property.md`);
    assert.equal(named.path, `${folder === "Excluded" ? folder : "dest1"}/named.md`);
  }
  assert.equal(s.moves.length, 2);
});
