const fs = require("node:fs");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { fixture, fixtureSettings } = require("./fixture.cjs");
const source = fs.readFileSync(require.resolve("../main.js"), "utf8");
const red = { tags: ["red"] };

test("only selected notes and matching folders appear; no scan or write on preview", async () => {
  const s = await fixture(source);
  s.settings.scanFolder = "in";
  s.plugin.settings.scanFolder = "in";
  s.plugin.settings.watchFolder = "in/sub";
  s.plugin.settings.keywords = "work, receipt";
  s.items.delete("dest0");
  const files = ["in/sub", "in/sub/deeper", "in/other", "input"].map((d, i) => s.add("work-" + i + ".md", red, d));
  files.push(s.add("other.md", red, "in/sub"));
  const plan = s.plugin.planActions(files, true);
  assert.equal(plan.ready, 2);
  assert.equal(s.count.scans + s.count.creates + s.moves.length, 0);
  assert.deepEqual(Array.from(plan.rows, x => x.to), ["dest0/work-0.md", "dest0/work-1.md"]);
  s.add("later.md", red, "in/sub");
  await s.plugin.applyPlan(plan);
  await s.plugin.applyPlan(plan);
  assert.equal(s.moves.length, 2);
  assert.equal(s.count.creates, 1);
});

test("duplicate targets, same folder, existing files, traversal, and stale metadata are skipped", async () => {
  const s = await fixture(source);
  s.settings.rules[1].targetFolder = "../outside";
  s.add("taken.md", {}, "dest0");
  const files = [s.add("ABC.md", red), s.add("abc.md", red, "other"), s.add("taken.md", red),
    s.add("stay.md", red, "dest0"), s.add("blue.md", { tags: ["blue"] }), s.add("stale.md")];
  const plan = s.plugin.planActions(files, true);
  assert.equal(plan.ready, 0);
  assert.deepEqual(Array.from(plan.rows, x => x.reason), ["duplicate", "duplicate", "duplicate", "already", "invalid", "indexing"]);
  await s.plugin.applyPlan(plan);
  assert.equal(s.moves.length + s.count.creates, 0);
});

test("recheck identity, timestamps, destination, rules, metadata and unload after preview", async () => {
  for (const change of ["replace", "rename", "edit", "existing", "rule", "metadata", "disable", "pending"]) {
    const s = await fixture(source);
    const file = s.add("a.md", red);
    file.stat = { size: 1, mtime: 1 };
    const plan = s.plugin.planActions([file], false);
    assert.equal(plan.ready, 1);
    if (change === "replace") s.add("a.md", red);
    if (change === "rename") file.path = "inbox/b.md";
    if (change === "edit") file.stat.mtime++;
    if (change === "existing") s.add("a.md", {}, "dest0");
    if (change === "rule") s.settings.rules[0].targetFolder = "other";
    if (change === "metadata") s.indexed(file, { tags: ["blue"] });
    if (change === "disable") s.plugin.stop();
    if (change === "pending") s.vault.emit("modify", file);
    await s.plugin.applyPlan(plan);
    assert.equal(s.moves.length + s.count.creates, 0, change);
  }
});

test("copy rechecks after read and never overwrites", async () => {
  for (const conflict of [true, false]) {
    const s = await fixture(source);
    s.settings.rules[0].copyMode = true;
    const file = s.add("a.md", red);
    let copies = 0;
    s.vault.read = async () => {
      if (conflict) s.add("a.md", {}, "dest0");
      return "body";
    };
    s.vault.create = async (path, data) => {
      copies++;
      assert.equal(path, "dest0/a.md");
      assert.equal(data, "body");
    };
    const plan = s.plugin.planActions([file], true);
    assert.equal(plan.rows[0].kind, "copy");
    assert.equal(copies, 0);
    await s.plugin.applyPlan(plan);
    assert.equal(copies, conflict ? 0 : 1);
    assert.equal(s.moves.length, 0);
  }
});

test("moving a folder requires a single-note preview; disallow root and recursive moves", async () => {
  const s = await fixture(source);
  const rule = s.settings.rules[0];
  rule.archiveFolder = true;
  const file = s.add("a.md", red);
  s.items.set("inbox", { name: "inbox", path: "inbox", children: [file] });
  const bulk = s.plugin.planActions([file], true);
  assert.equal(bulk.rows[0].reason, "singleFolder");
  await s.plugin.applyPlan(bulk);
  assert.equal(s.moves.length, 0);
  rule.targetFolder = "inbox/nested";
  assert.equal(s.plugin.planActions([file], false).ready, 0);
  rule.targetFolder = "dest0";
  rule.sourceFolder = "/";
  assert.equal(s.plugin.planActions([file], false).ready, 0);
  rule.sourceFolder = "";
  const single = s.plugin.planActions([file], false);
  assert.equal(single.rows[0].to, "dest0/inbox");
  await s.plugin.applyPlan(single);
  assert.deepEqual(s.moves, [["inbox", "dest0/inbox"]]);
});

test("a failed action does not hide later successes or run a file twice", async () => {
  const s = await fixture(source, fixtureSettings());
  const move = s.app.fileManager.renameFile;
  s.app.fileManager.renameFile = async (file, to) => {
    if (file.name === "first.md") throw Error("refused");
    await move(file, to);
  };
  const plan = s.plugin.planActions([s.add("first.md", red), s.add("second.md", red)], true);
  await Promise.all([s.plugin.applyPlan(plan), s.plugin.applyPlan(plan)]);
  assert.deepEqual(s.moves, [["inbox/second.md", "dest0/second.md"]]);
  assert.match(s.notices.at(-1), /Completed: 1. Skipped: 0. Failed: 1/);
});

test("manual previews omit excluded notes even before metadata is indexed", async () => {
  const settings = fixtureSettings();
  settings.ignoreFolders = ["Excluded/", ""];
  const s = await fixture(source, settings);
  const excluded = s.add("a.md", red, "Excluded/nested");
  const unindexed = s.add("b.md", undefined, "Excluded");
  const ordinary = s.add("c.md", red, "ExcludedMore");
  assert.equal(s.plugin.planActions([excluded], false).ready, 0);
  const plan = s.plugin.planActions([excluded, unindexed, ordinary], true);
  assert.deepEqual(Array.from(plan.rows, row => row.path), [ordinary.path]);
  assert.equal(plan.ready, 1);
  await s.plugin.applyPlan(plan);
  assert.deepEqual(s.moves, [["ExcludedMore/c.md", "dest0/c.md"]]);
});

test("folder rules cannot move excluded folders or their ancestors from another note", async () => {
  for (const automatic of [false, true]) {
    for (const from of ["Records", "Records/Hidden", "Records/Hidden/nested", "Records/HiddenMore"]) {
      const settings = fixtureSettings();
      settings.ignoreFolders = ["Records/Hidden/"];
      const s = await fixture(source, settings);
      const file = s.add("a.md", red);
      const rule = s.settings.rules[0];
      rule.archiveFolder = true;
      const name = from.split('/').at(-1);
      s.items.set(from, { name, path: from, children: [] });
      rule.sourceFolder = from;
      const included = from === "Records/HiddenMore";
      if (automatic) {
        s.vault.emit("rename", file, "old.md");
        await s.tick(2000);
      } else {
        const plan = s.plugin.planActions([file], false);
        assert.equal(plan.ready, included ? 1 : 0);
        await s.plugin.applyPlan(plan);
      }
      assert.deepEqual(s.moves, included ? [[from, `dest0/${name}`]] : []);
    }
  }
});

test("a new exclusion invalidates a manual preview", async () => {
  const s = await fixture(source);
  const file = s.add("a.md", red);
  const plan = s.plugin.planActions([file], false);
  assert.equal(plan.ready, 1);
  s.plugin.settings.ignoreFolders = ["inbox"];
  await s.plugin.applyPlan(plan);
  assert.deepEqual(s.moves, []);
  assert.equal(file.path, "inbox/a.md");
});
