import * as vscode from "vscode";
import { commandLink } from "./clashPresentation";

export const TOGGLE_NOTIFICATIONS_COMMAND = "agentStatus.toggleNotifications";
export const CLEAR_NOTIFICATIONS_COMMAND = "agentStatus.clearAllNotifications";

const STATE_KEY = "notifications.muted";
const FOCUSED_SWEEP_MS = 250;
const UNFOCUSED_SWEEP_MS = 1000;
const QUEUED_SWEEP_MS = 16;

export class NotificationController implements vscode.Disposable {
  private readonly bar = vscode.window.createStatusBarItem("agentStatus.notifications", vscode.StatusBarAlignment.Right, 68);
  private readonly subscriptions: vscode.Disposable[] = [];
  private timer: NodeJS.Timeout | undefined;
  private inFlight: Promise<void> | undefined;
  private queued = false;
  private toggling = false;
  private disposed = false;
  private generation = 0;
  private focused: boolean;
  private fallbackMuted: boolean | undefined;

  public constructor(private readonly state: vscode.Memento) {
    this.focused = vscode.window.state?.focused ?? true;
    this.bar.name = "Agent Center · 通知开关";
    this.bar.command = TOGGLE_NOTIFICATIONS_COMMAND;

    if (typeof vscode.window.onDidChangeWindowState === "function") {
      this.subscriptions.push(vscode.window.onDidChangeWindowState(windowState => {
        this.focused = windowState.focused;
        if (!this.isSuppressing()) return;
        if (this.focused) void this.triggerImmediateSweep();
        else this.scheduleNext(UNFOCUSED_SWEEP_MS);
      }));
    }
    const onActivity = () => {
      if (this.isSuppressing()) void this.triggerImmediateSweep();
    };
    if (typeof vscode.window.onDidChangeActiveTextEditor === "function") {
      this.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(onActivity));
    }
    if (typeof vscode.workspace.onDidOpenTextDocument === "function") {
      this.subscriptions.push(vscode.workspace.onDidOpenTextDocument(onActivity));
    }
    if (typeof vscode.workspace.onDidSaveTextDocument === "function") {
      this.subscriptions.push(vscode.workspace.onDidSaveTextDocument(onActivity));
    }
    if (typeof vscode.window.onDidOpenTerminal === "function") {
      this.subscriptions.push(vscode.window.onDidOpenTerminal(onActivity));
    }
  }

  public start(): void {
    if (this.disposed) return;
    this.sync();
  }

  public reloadConfiguration(): void {
    if (this.disposed) return;
    const configured = this.readConfiguredMuted();
    if (typeof configured === "boolean") {
      this.fallbackMuted = undefined;
      if (this.state.get<boolean>(STATE_KEY) !== configured) {
        void this.state.update(STATE_KEY, configured);
      }
    }
    this.sync();
  }

  public async toggle(): Promise<void> {
    if (this.toggling || this.disposed) return;
    this.toggling = true;
    try {
      const next = !this.isMuted();
      await this.persistMuted(next);
      this.sync();
    } finally {
      this.toggling = false;
    }
  }

  public async clearAll(): Promise<void> {
    if (this.disposed) return;
    await Promise.resolve(vscode.commands.executeCommand("notifications.hideToasts")).catch(() => undefined);
    await Promise.resolve(vscode.commands.executeCommand("notifications.clearAll")).catch(() => undefined);
  }

  public isEnabled(): boolean {
    return vscode.workspace.getConfiguration("agentStatus.notifications").get<boolean>("enabled", true);
  }

  public isMuted(): boolean {
    if (this.fallbackMuted !== undefined) return this.fallbackMuted;
    const configured = this.readConfiguredMuted();
    if (typeof configured === "boolean") return configured;
    return this.state.get<boolean>(STATE_KEY, false);
  }

  public getDiagnostics(): Record<string, unknown> {
    return {
      enabled: this.isEnabled(),
      muted: this.isMuted(),
      suppressing: this.isSuppressing(),
      focused: this.focused,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.stopSuppression();
    for (const item of this.subscriptions) item.dispose();
    this.subscriptions.length = 0;
    this.bar.dispose();
  }

  private readConfiguredMuted(): boolean | undefined {
    const config = vscode.workspace.getConfiguration("agentStatus.notifications");
    const inspected = typeof config.inspect === "function" ? config.inspect<boolean>("muted") : undefined;
    if (inspected) {
      const value = vscode.workspace.isTrusted
        ? (inspected.workspaceFolderValue ?? inspected.workspaceValue ?? inspected.globalValue)
        : inspected.globalValue;
      if (typeof value === "boolean") return value;
      return undefined;
    }
    const direct = config.get<boolean | undefined>("muted");
    return typeof direct === "boolean" ? direct : undefined;
  }

  private async persistMuted(next: boolean): Promise<void> {
    await this.state.update(STATE_KEY, next);
    const config = vscode.workspace.getConfiguration("agentStatus.notifications");
    if (typeof config.update !== "function") {
      this.fallbackMuted = next;
      return;
    }
    try {
      const inspected = typeof config.inspect === "function" ? config.inspect<boolean>("muted") : undefined;
      if (vscode.workspace.isTrusted && inspected) {
        if (inspected.workspaceFolderValue !== undefined) {
          await config.update("muted", undefined, vscode.ConfigurationTarget.WorkspaceFolder);
        }
        if (inspected.workspaceValue !== undefined) {
          await config.update("muted", undefined, vscode.ConfigurationTarget.Workspace);
        }
      }
      await config.update("muted", next, vscode.ConfigurationTarget.Global);
      this.fallbackMuted = undefined;
    } catch {
      this.fallbackMuted = next;
    }
  }

  private isSuppressing(): boolean {
    return !this.disposed && this.isEnabled() && this.isMuted();
  }

  private sync(): void {
    if (this.disposed) return;
    if (!this.isEnabled()) {
      this.stopSuppression();
      this.bar.hide();
      return;
    }
    const muted = this.isMuted();
    this.render(muted);
    if (muted) {
      void this.triggerImmediateSweep();
    } else {
      this.stopSuppression();
    }
  }

  private stopSuppression(): void {
    this.generation++;
    this.queued = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private scheduleNext(delayMs: number): void {
    if (!this.isSuppressing()) return;
    if (this.timer) clearTimeout(this.timer);
    const generation = this.generation;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (generation === this.generation && this.isSuppressing()) {
        void this.sweep();
      }
    }, delayMs);
  }

  private triggerImmediateSweep(): Promise<void> {
    if (!this.isSuppressing()) return Promise.resolve();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    return this.sweep();
  }

  private sweep(): Promise<void> {
    if (!this.isSuppressing()) return Promise.resolve();
    if (this.inFlight) {
      this.queued = true;
      return this.inFlight;
    }
    const generation = this.generation;
    this.queued = false;
    this.inFlight = Promise.resolve(vscode.commands.executeCommand("notifications.hideToasts"))
      .then(() => undefined, () => undefined)
      .finally(() => {
        this.inFlight = undefined;
        if (generation !== this.generation || !this.isSuppressing()) return;
        const nextDelay = this.queued
          ? QUEUED_SWEEP_MS
          : (this.focused ? FOCUSED_SWEEP_MS : UNFOCUSED_SWEEP_MS);
        this.queued = false;
        this.scheduleNext(nextDelay);
      });
    return this.inFlight;
  }

  private render(muted: boolean): void {
    this.bar.text = muted ? "$(bell-slash) 通知已关" : "$(bell) 通知";
    this.bar.accessibilityInformation = {
      label: muted ? "通知弹窗已关闭，点击开启通知" : "通知弹窗已开启，点击关闭所有通知",
    };
    const lines = muted
      ? [
        "**通知弹窗：已关闭**",
        "已自动隐藏所有 VS Code 通知弹窗（含错误、警告与提示），重启或新开窗口后默认保持关闭。",
        "点击状态栏按钮或下方链接可恢复显示通知弹窗。",
        [
          commandLink("开启通知", TOGGLE_NOTIFICATIONS_COMMAND),
          commandLink("查看通知列表", "notifications.showList"),
          commandLink("清空通知", CLEAR_NOTIFICATIONS_COMMAND),
          commandLink("设置", "agentStatus.openSettings"),
        ].join(" · "),
      ]
      : [
        "**通知弹窗：开启**",
        "当前正常显示 VS Code 通知弹窗（默认开启）。",
        "点击状态栏按钮或下方链接关闭所有通知弹窗（含报错弹窗），并自动记住你的选择。",
        [
          commandLink("关闭所有通知", TOGGLE_NOTIFICATIONS_COMMAND),
          commandLink("查看通知列表", "notifications.showList"),
          commandLink("清空通知", CLEAR_NOTIFICATIONS_COMMAND),
          commandLink("设置", "agentStatus.openSettings"),
        ].join(" · "),
      ];
    const tip = new vscode.MarkdownString(lines.join("\n\n"));
    tip.isTrusted = {
      enabledCommands: [
        TOGGLE_NOTIFICATIONS_COMMAND,
        CLEAR_NOTIFICATIONS_COMMAND,
        "notifications.showList",
        "agentStatus.openSettings",
      ],
    };
    this.bar.tooltip = tip;
    this.bar.show();
  }
}
