import * as vscode from "vscode";
import { commandLink, escapeMarkdown } from "./clashPresentation";
import { formatResetDateTime } from "./core";
import { DEFAULT_GEMINI_REFRESH_SECONDS, readGeminiQuota, type GeminiQuotaResult, type GeminiQuotaWindow } from "./geminiQuota";

const SECTION = "agentStatus.gemini";
export const REFRESH_GEMINI_COMMAND = "agentStatus.refreshGeminiUsage";
const ERROR_TEXT: Record<Extract<GeminiQuotaResult, { ok: false }>["reason"], string> = {
  missing: "当前 VS Code 环境中找不到 Antigravity CLI（agy）。请安装 CLI，或设置 Gemini CLI 路径。",
  invalidPath: "Gemini CLI 路径需要指向 agy 的绝对路径。Windows 上请指定 agy.exe。",
  account: "请在当前 VS Code 环境的 Antigravity CLI 中用 Google 账号登录。",
  outdated: "请将 Antigravity CLI 更新到 1.5.22 或更高版本。",
  unavailable: "Antigravity CLI 未返回可用的 Gemini 额度。可以在当前环境运行 agy usage 检查。",
  failed: "无法读取 Gemini 额度。请在当前环境运行 agy usage 检查登录状态和连接。",
};

export class GeminiUsageMonitor implements vscode.Disposable {
  private readonly bar = vscode.window.createStatusBarItem("agentStatus.geminiUsage", vscode.StatusBarAlignment.Right, 85);
  private timer: NodeJS.Timeout | undefined;
  private request: AbortController | undefined;
  private result: GeminiQuotaResult | undefined;
  private updatedAt: Date | undefined;
  private disposed = false;

  public constructor() {
    this.bar.name = "Agent Center: Gemini quota";
    this.bar.command = REFRESH_GEMINI_COMMAND;
  }

  public reloadConfiguration(): void {
    this.stop();
    this.result = undefined;
    this.updatedAt = undefined;
    void this.refresh();
  }

  public async refresh(manual = false): Promise<void> {
    if (this.disposed || this.request || !vscode.workspace.isTrusted) return;
    const config = vscode.workspace.getConfiguration(SECTION);
    if (!config.get("enabled", true)) {
      if (manual) void vscode.window.showInformationMessage("Gemini 额度显示已关闭，可在 Agent Center 设置中开启。");
      return;
    }
    clearTimeout(this.timer);
    const request = this.request = new AbortController();
    const result = await readGeminiQuota(config.get("cliPath", "").trim(), request.signal)
      .catch((): GeminiQuotaResult => ({ ok: false, reason: "failed" }));
    if (this.request !== request) return;
    this.request = undefined;
    this.result = result;
    this.updatedAt = new Date();
    if (result.ok) this.renderQuota(result.windows);
    else {
      const message = ERROR_TEXT[result.reason];
      if (result.reason === "missing" || result.reason === "account") this.bar.hide();
      else {
        this.bar.text = "$(sparkle) Gemini ?";
        this.bar.color = new vscode.ThemeColor("editorWarning.foreground");
        this.bar.tooltip = message;
        this.bar.show();
      }
      if (manual) void vscode.window.showWarningMessage(message);
    }
    const seconds = config.get<number>("usageUpdateIntervalSeconds", DEFAULT_GEMINI_REFRESH_SECONDS);
    const delay = Number.isFinite(seconds) ? Math.min(86_400, Math.max(30, seconds)) : DEFAULT_GEMINI_REFRESH_SECONDS;
    this.timer = setTimeout(() => { void this.refresh(); }, delay * 1000);
    this.timer.unref();
  }

  public getDiagnostics(): Record<string, unknown> {
    return {
      enabled: vscode.workspace.getConfiguration(SECTION).get("enabled", true),
      updatedAt: this.updatedAt?.toISOString(),
      windows: this.result?.ok ? this.result.windows.length : undefined,
      unavailableReason: this.result?.ok === false ? this.result.reason : undefined,
    };
  }

  private renderQuota(windows: GeminiQuotaWindow[]): void {
    const window = windows.find(row => row.window === "5h") ?? windows.find(row => row.window === "weekly") ?? windows[0];
    const reset = resetLabel(window);
    this.bar.text = `$(sparkle) Gemini ${remainingLabel(window)} left${reset ? ` | ${reset}` : ""}`;
    this.bar.color = undefined;

    const tooltip = new vscode.MarkdownString("**Gemini 剩余额度 · Antigravity**\n\n");
    for (const row of windows) {
      const period = row.window === "5h" ? "5 小时" : row.window === "weekly" ? "每周" : row.window;
      const reset = resetLabel(row);
      tooltip.appendMarkdown(`- ${escapeMarkdown(row.group)} · ${escapeMarkdown(period)} · 剩余 ${remainingLabel(row)}${reset ? ` · ${reset} 重置` : ""}\n`);
    }
    tooltip.appendMarkdown("\n" + commandLink("立即刷新", REFRESH_GEMINI_COMMAND) + " · " + commandLink("设置", "agentStatus.openSettings"));
    tooltip.isTrusted = { enabledCommands: [REFRESH_GEMINI_COMMAND, "agentStatus.openSettings"] };
    this.bar.tooltip = tooltip;
    this.bar.show();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.request?.abort();
    this.request = undefined;
    this.bar.hide();
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
    this.bar.dispose();
  }
}

function resetLabel(window: GeminiQuotaWindow): string | undefined {
  return window.resetAt === undefined ? undefined : formatResetDateTime(0, new Date(window.resetAt));
}

function remainingLabel(window: GeminiQuotaWindow): string {
  if (window.remainingFraction === undefined) return window.remainingAmount?.toLocaleString() ?? "—";
  const percent = window.remainingFraction * 100;
  return percent > 0 && percent < 0.01 ? "<0.01%" : `${Number(percent.toFixed(2))}%`;
}
