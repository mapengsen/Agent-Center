import assert from "node:assert/strict";
import test from "node:test";
import * as fs from "node:fs/promises";
import * as vm from "node:vm";
import { createRequire } from "node:module";

async function setup() {
  const saved = new Map<string, unknown>();
  const globalConfig = new Map<string, unknown>();
  const workspaceConfig = new Map<string, unknown>();
  const folderConfig = new Map<string, unknown>();
  const commands: string[] = [];
  const writes: Array<{ target: string; key: string; value: unknown }> = [];
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let nextTimerId = 0;
  let enabled = true;
  let failConfigWrite = false;
  let inFlightGate: (() => void) | undefined;

  let windowStateListener: ((state: { focused: boolean }) => void) | undefined;
  let openDocListener: (() => void) | undefined;

  const bar = {
    visible: false,
    text: "",
    name: "",
    command: "",
    tooltip: undefined as { value: string; isTrusted?: { enabledCommands?: string[] } } | undefined,
    accessibilityInformation: undefined as { label: string } | undefined,
    show() { this.visible = true; },
    hide() { this.visible = false; },
    dispose() { this.visible = false; },
  };

  const api = {
    StatusBarAlignment: { Right: 2 },
    ConfigurationTarget: { Global: "global", Workspace: "workspace", WorkspaceFolder: "folder" },
    MarkdownString: class {
      public isTrusted: { enabledCommands?: string[] } | undefined;
      public constructor(public value: string) {}
    },
    commands: {
      executeCommand: (name: string) => {
        commands.push(name);
        if (inFlightGate && name === "notifications.hideToasts") {
          const release = inFlightGate;
          return new Promise<void>(resolve => {
            inFlightGate = () => { release(); resolve(); };
          });
        }
        return Promise.resolve();
      },
    },
    window: {
      state: { focused: true },
      createStatusBarItem: () => bar,
      onDidChangeWindowState: (listener: (state: { focused: boolean }) => void) => {
        windowStateListener = listener;
        return { dispose: () => { windowStateListener = undefined; } };
      },
      onDidChangeActiveTextEditor: () => ({ dispose: () => {} }),
      onDidOpenTerminal: () => ({ dispose: () => {} }),
    },
    workspace: {
      isTrusted: true,
      onDidOpenTextDocument: (listener: () => void) => {
        openDocListener = listener;
        return { dispose: () => { openDocListener = undefined; } };
      },
      onDidSaveTextDocument: () => ({ dispose: () => {} }),
      getConfiguration: (section: string) => {
        assert.equal(section, "agentStatus.notifications");
        return {
          get: (key: string, fallback?: unknown) => {
            if (key === "enabled") return enabled;
            if (key === "muted") {
              return folderConfig.get("muted") ?? workspaceConfig.get("muted") ?? globalConfig.get("muted") ?? fallback;
            }
            return fallback;
          },
          inspect: (key: string) => ({
            globalValue: globalConfig.get(key),
            workspaceValue: workspaceConfig.get(key),
            workspaceFolderValue: folderConfig.get(key),
          }),
          update: async (key: string, value: unknown, target: string) => {
            writes.push({ target, key, value });
            if (failConfigWrite) throw new Error("settings file locked");
            const store = target === "folder" ? folderConfig : target === "workspace" ? workspaceConfig : globalConfig;
            if (value === undefined) store.delete(key);
            else store.set(key, value);
          },
        };
      },
    },
  };

  const entry = require.resolve("../notificationControl");
  const nativeRequire = createRequire(entry);
  const module = { exports: {} as typeof import("../notificationControl") };
  vm.runInNewContext(await fs.readFile(entry, "utf8"), {
    module,
    exports: module.exports,
    require: (name: string) => name === "vscode" ? api : nativeRequire(name),
    setTimeout: (callback: () => void, delay: number) => {
      const id = ++nextTimerId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout: (id: number) => { timers.delete(id); },
  });

  const memento = {
    get: (key: string, fallback?: unknown) => saved.has(key) ? saved.get(key) : fallback,
    update: async (key: string, value: unknown) => {
      if (value === undefined) saved.delete(key);
      else saved.set(key, value);
    },
    keys: () => [...saved.keys()],
  } as import("vscode").Memento;

  const create = () => new module.exports.NotificationController(memento);
  const flush = () => new Promise<void>(resolve => setImmediate(resolve));

  return {
    create,
    flush,
    bar,
    saved,
    globalConfig,
    workspaceConfig,
    folderConfig,
    commands,
    writes,
    timers,
    api,
    setEnabled: (value: boolean) => { enabled = value; },
    setFailConfigWrite: (value: boolean) => { failConfigWrite = value; },
    holdNextSweep: () => {
      let resolved = false;
      inFlightGate = () => { resolved = true; };
      return () => {
        const fn = inFlightGate;
        inFlightGate = undefined;
        if (!resolved && fn) fn();
      };
    },
    fireWindowFocus: (focused: boolean) => {
      api.window.state.focused = focused;
      windowStateListener?.({ focused });
    },
    fireOpenDoc: () => { openDocListener?.(); },
  };
}

test("notifications default to enabled with zero background timers, remember closing across restarts, and can be re-enabled", async () => {
  const h = await setup();
  const first = h.create();
  first.start();
  await h.flush();

  assert.equal(h.bar.visible, true);
  assert.equal(h.bar.text, "$(bell) 通知");
  assert.equal(first.isMuted(), false);
  assert.deepEqual(h.commands, []);
  assert.equal(h.timers.size, 0);
  assert.match(h.bar.tooltip!.value, /通知弹窗：开启/);

  // Click once -> mute all notifications & persist choice
  await first.toggle();
  await h.flush();
  assert.equal(first.isMuted(), true);
  assert.equal(h.bar.text, "$(bell-slash) 通知已关");
  assert.equal(h.globalConfig.get("muted"), true);
  assert.equal(h.saved.get("notifications.muted"), true);
  assert.deepEqual(h.commands, ["notifications.hideToasts"]);
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].delay, 250);
  assert.match(h.bar.tooltip!.value, /通知弹窗：已关闭/);

  first.dispose();
  assert.equal(h.timers.size, 0);

  // Reopen / new session -> remembers muted = true by default and hides toasts immediately
  const reopened = h.create();
  reopened.start();
  await h.flush();
  assert.equal(reopened.isMuted(), true);
  assert.equal(h.bar.text, "$(bell-slash) 通知已关");
  assert.deepEqual(h.commands, ["notifications.hideToasts", "notifications.hideToasts"]);
  assert.equal(h.timers.size, 1);

  // Click again -> restore notifications & stop background timers immediately
  await reopened.toggle();
  await h.flush();
  assert.equal(reopened.isMuted(), false);
  assert.equal(h.bar.text, "$(bell) 通知");
  assert.equal(h.globalConfig.get("muted"), false);
  assert.equal(h.saved.get("notifications.muted"), false);
  assert.equal(h.timers.size, 0);
  reopened.dispose();
});

test("window focus adjusts sweep cadence, coalesces in-flight activity sweeps, and clearAll clears notification list", async () => {
  const h = await setup();
  const controller = h.create();
  controller.start();
  await controller.toggle();
  await h.flush();
  assert.equal([...h.timers.values()][0].delay, 250);

  // Unfocusing slows down background sweep to 1000 ms; refocusing sweeps immediately and restores 250 ms
  h.fireWindowFocus(false);
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].delay, 1000);

  const beforeFocusCount = h.commands.length;
  h.fireWindowFocus(true);
  await h.flush();
  assert.equal(h.commands.length, beforeFocusCount + 1);
  assert.equal([...h.timers.values()][0].delay, 250);

  // Coalesce concurrent triggers while a hideToasts RPC is in-flight
  const release = h.holdNextSweep();
  h.fireOpenDoc();
  h.fireOpenDoc();
  h.fireOpenDoc();
  assert.equal(h.commands.length, beforeFocusCount + 2);
  release();
  await h.flush();
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].delay, 16);

  // Clear all command invokes both hideToasts and clearAll
  await controller.clearAll();
  assert.deepEqual(h.commands.slice(-2), ["notifications.hideToasts", "notifications.clearAll"]);
  controller.dispose();
});

test("clears workspace overrides on toggle, falls back to globalState if settings write fails, and respects enabled=false", async () => {
  const h = await setup();
  h.workspaceConfig.set("muted", false);
  h.folderConfig.set("muted", false);
  const controller = h.create();
  controller.start();
  assert.equal(controller.isMuted(), false);

  await controller.toggle();
  await h.flush();
  assert.equal(controller.isMuted(), true);
  assert.equal(h.workspaceConfig.has("muted"), false);
  assert.equal(h.folderConfig.has("muted"), false);
  assert.equal(h.globalConfig.get("muted"), true);

  // Even if settings.json fails to write, Memento remembers the choice across sessions
  h.setFailConfigWrite(true);
  await controller.toggle();
  await h.flush();
  assert.equal(controller.isMuted(), false);
  assert.equal(h.saved.get("notifications.muted"), false);
  assert.equal(h.timers.size, 0);

  // Disabling the status bar feature hides the button and stops suppression
  await controller.toggle();
  await h.flush();
  assert.equal(controller.isMuted(), true);
  assert.equal(h.timers.size, 1);
  h.setEnabled(false);
  controller.reloadConfiguration();
  assert.equal(h.bar.visible, false);
  assert.equal(h.timers.size, 0);
  controller.dispose();
});
