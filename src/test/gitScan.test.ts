import assert from "node:assert/strict";
import test from "node:test";
import * as fs from "node:fs/promises";
import * as vm from "node:vm";
import { createRequire } from "node:module";

const depth = "repositoryScanMaxDepth";
const ignored = "repositoryScanIgnoredFolders";
const folders = ["node_modules", "outputs", "data", "analysis_results"];
const uri = (fsPath: string, scheme = "file") => ({ scheme, fsPath, toString: () => scheme + ":" + fsPath });

async function setup() {
  const roots = ["a", "b"].map(name => ({ uri: uri("/" + name), name }));
  const local = new Map(roots.map(root => [root.uri.fsPath, new Map<string, unknown>()]));
  const shared = new Map<string, unknown>();
  const saved = new Map<string, unknown>();
  const writes: string[] = [];
  const bar = { visible: false, text: "", command: "", hide() { this.visible = false; }, show() { this.visible = true; }, dispose() {} };
  const options = { enabled: true, selected: 0, fail: "" };
  const workspace = {
    workspaceFile: undefined as ReturnType<typeof uri> | undefined, workspaceFolders: [roots[0]], isTrusted: true,
    textDocuments: [] as { uri: ReturnType<typeof uri>; isDirty: boolean }[],
    getConfiguration: (section: string, resource?: ReturnType<typeof uri>) => {
      if (section === "agentStatus.gitScan") return { get: () => options.enabled };
      assert.equal(section, "git");
      const values = local.get(resource!.fsPath)!;
      return {
        inspect: (name: string) => workspace.workspaceFile
          ? { workspaceValue: shared.get(name), workspaceFolderValue: values.get(name) }
          : { workspaceValue: values.get(name) },
        update: async (name: string, value: unknown, target: string) => {
          writes.push(target + ":" + name);
          if (options.fail === name) throw new Error("read only");
          if (value === undefined) values.delete(name);
          else values.set(name, structuredClone(value));
        },
      };
    },
  };
  const api = {
    workspace, env: { remoteName: "" }, StatusBarAlignment: { Right: 2 },
    ConfigurationTarget: { Workspace: "workspace", WorkspaceFolder: "folder" },
    Uri: { joinPath: (root: ReturnType<typeof uri>, ...parts: string[]) => uri([root.fsPath, ...parts].join("/"), root.scheme) },
    MarkdownString: class { appendText() { return this; } appendMarkdown() { return this; } },
    window: {
      createStatusBarItem: () => bar, showInformationMessage() {}, showWarningMessage() {},
      showQuickPick: async (items: unknown[]) => items[options.selected],
    },
  };
  const entry = require.resolve("../gitScan");
  const nativeRequire = createRequire(entry);
  const exports = {} as typeof import("../gitScan");
  vm.runInNewContext(await fs.readFile(entry, "utf8"), { exports, require: (name: string) => name === "vscode" ? api : nativeRequire(name) });
  const create = () => new exports.GitScanSettings({
    get: (key: string, fallback?: unknown) => saved.get(key) ?? fallback,
    update: async (key: string, value: unknown) => { if (value === undefined) saved.delete(key); else saved.set(key, value); },
    keys: () => [...saved.keys()],
  } as import("vscode").Memento);
  return { monitor: create(), create, bar, roots, shared, options, writes, workspace, env: api.env,
    a: local.get("/a")!, b: local.get("/b")! };
}

test("Git scan populates just the two defaults once, remembers removal after restart and reapplies on click", async () => {
  const { monitor, a, create, bar, writes } = await setup();
  a.set("other", true);
  await monitor.start();
  await monitor.start();
  assert.equal(bar.command, "agentStatus.toggleGitScan");
  assert.equal(bar.visible, true);
  assert.deepEqual(writes, ["workspace:" + depth, "workspace:" + ignored]);
  assert.equal(a.get(depth), 3);
  assert.deepEqual(a.get(ignored), folders);
  await monitor.toggle();
  assert.deepEqual([...a], [["other", true]]);
  monitor.dispose();
  const reopened = create();
  await reopened.start();
  assert.deepEqual([...a], [["other", true]]);
  await reopened.toggle();
  assert.equal(a.get(depth), 3);
  assert.deepEqual(a.get(ignored), folders);
});

test("Git scan keeps custom values, including edits made after the defaults were applied", async () => {
  const { a, monitor, writes } = await setup();
  a.set(depth, 8);
  await monitor.start();
  a.set(ignored, [...folders, "assets"]);
  await monitor.toggle();
  await monitor.toggle();
  assert.deepEqual(writes, ["workspace:" + ignored]);
  assert.equal(a.get(depth), 8);
  assert.deepEqual(a.get(ignored), [...folders, "assets"]);
});

test("Git scan removes existing matching settings and respects single-root workspace files and shared values", async () => {
  const { monitor, a, b, workspace, roots, options, writes, shared } = await setup();
  workspace.workspaceFile = uri("/projects.code-workspace");
  a.set(ignored, folders);
  shared.set(depth, 6);
  await monitor.start();
  assert.equal(writes.length, 0);
  workspace.workspaceFolders.push(roots[1]);
  await monitor.start([roots[1]] as unknown as import("vscode").WorkspaceFolder[]);
  assert.deepEqual(writes, ["folder:" + ignored]);
  options.selected = -1;
  await monitor.toggle();
  assert.equal(writes.length, 1);
  options.selected = 0;
  await monitor.toggle();
  await monitor.start();
  assert.equal(a.size, 0);
  assert.deepEqual(b.get(ignored), folders);
  assert.equal(shared.get(depth), 6);
  assert.deepEqual(writes, ["folder:" + ignored, "folder:" + ignored]);
});

test("Git scan checks trust, enablement and remote disk folders before writing", async () => {
  const { monitor, roots, env, workspace, options, writes, bar } = await setup();
  workspace.isTrusted = false;
  await monitor.start();
  await monitor.toggle();
  workspace.isTrusted = true;
  options.enabled = false;
  await monitor.start();
  options.enabled = true;
  roots[0].uri = uri("/a", "virtual");
  await monitor.start();
  roots[0].uri = uri("/a", "vscode-remote");
  await monitor.start();
  assert.equal(writes.length, 0);
  assert.equal(bar.visible, false);
  env.remoteName = "ssh-remote";
  await monitor.start();
  assert.equal(writes.length, 2);
  assert.equal(bar.visible, true);
});

test("Git scan skips unsaved settings and retries failed removal in the original direction", async () => {
  const { monitor, workspace, options, writes, bar, a } = await setup();
  workspace.textDocuments.push({ uri: uri("/a/.vscode/settings.json"), isDirty: true });
  await monitor.start();
  assert.equal(writes.length, 0);
  assert.match(bar.text, /warning/);
  workspace.textDocuments[0].isDirty = false;
  await monitor.toggle();
  assert.equal(a.size, 2);
  options.fail = ignored;
  await monitor.toggle();
  assert.match(bar.text, /warning/);
  assert.equal(a.size, 1);
  options.fail = "";
  await monitor.toggle();
  await monitor.start();
  assert.equal(a.size, 0);
  assert.doesNotMatch(bar.text, /warning/);
});
