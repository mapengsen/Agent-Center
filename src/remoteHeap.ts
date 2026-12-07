import * as fs from "node:fs/promises";
import * as path from "node:path";
import { getHeapStatistics } from "node:v8";
import * as vscode from "vscode";
import { SYSTEM_ENVIRONMENT_FILE, heapOptionMiB, parseHeapLimitMiB, readHeapEnvironment, saveHeapEnvironment } from "./remoteHeapConfig";

export const REMOTE_HEAP_COMMAND = "agentStatus.configureRemoteHeap";

function describeError(error: unknown): string {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === "EACCES" || code === "EPERM" || code === "EROFS") {
    return "需要有权限写入服务器的 /etc/environment 并在 /etc 创建备份和临时文件。";
  }
  if (code === "EBUSY" || code === "EXDEV") return "无法原子替换 /etc/environment。若它是挂载文件，请由服务器管理员修改挂载源。";
  if (code === "ENOENT") return "远程服务器上未找到 /etc/environment。";
  if (code === "ELOOP") return "请让管理员检查 /etc/environment 的符号链接目标。";
  return !code && error instanceof Error ? error.message : "读取或保存远程堆设置失败。";
}

async function currentServer(): Promise<{ limitMiB?: number; inspectSupported: boolean } | undefined> {
  try {
    const args = (await fs.readFile(`/proc/${process.ppid}/cmdline`, "utf8")).split("\0");
    const entry = args.findIndex(arg => path.isAbsolute(arg) && path.basename(arg) === "server-main.js");
    if (entry < 1) return;
    const bin = path.resolve(path.dirname(args[entry]), "..", "bin");
    const launchers = await Promise.all(["code-server", "code-server-insiders"].map(name =>
      fs.readFile(path.join(bin, name), "utf8").catch(() => "")));
    const inspectSupported = launchers.some(launcher =>
      /^\s*"[^"\r\n]*\/node"[ \t]+\$\{INSPECT:-\}[ \t]+"[^"\r\n]*\/server-main\.js"/m.test(launcher));
    return { limitMiB: heapOptionMiB(args.slice(1, entry)), inspectSupported };
  } catch {
    return;
  }
}

export class RemoteHeapSettings {
  private busy = false;

  public async open(): Promise<void> {
    if (vscode.env.remoteName !== "ssh-remote" || process.platform !== "linux") {
      void vscode.window.showInformationMessage("请在连接 Linux 主机的 Remote SSH 窗口中打开此设置。");
      return;
    }
    if (this.busy) return;
    this.busy = true;
    try {
      const [environment, server] = await Promise.all([
        readHeapEnvironment().then(value => ({ value, error: undefined }), error => ({ value: undefined, error: describeError(error) })),
        currentServer(),
      ]);
      const hostLimit = heapOptionMiB(process.execArgv);
      const heap = Math.round(getHeapStatistics().heap_size_limit / 1024 ** 2);
      const savedLimit = environment.value?.limitMiB;
      const state = savedLimit === undefined ? undefined
        : hostLimit === savedLimit && server?.limitMiB === savedLimit && heap >= savedLimit
          ? "已生效" : "待生效 · 已保存值与运行状态不一致";
      const summary = [
        `扩展宿主实测 V8 堆上限 ${heap} MiB`,
        `扩展宿主参数 ${hostLimit === undefined ? "无" : `${hostLimit} MiB`}`,
        `Server 参数 ${!server ? "无法读取" : server.limitMiB === undefined ? "无" : `${server.limitMiB} MiB`}`,
        `/etc/environment ${environment.error ?? (savedLimit === undefined ? "无堆上限配置" : `${savedLimit} MiB · ${state}`)}`,
      ];

      type Item = vscode.QuickPickItem & { action: "show" | "set" | "restore" };
      const items: Item[] = [{ label: "$(info) 查看运行状态", description: state,
        detail: `扩展宿主实测 ${heap} MiB · ${savedLimit === undefined ? "系统文件未设置堆上限" : `已保存 ${savedLimit} MiB`}`, action: "show" }];
      if (environment.value && server?.inspectSupported) {
        items.push({ label: "$(edit) 设置堆内存上限", detail: "修改远程服务器的 /etc/environment", action: "set" });
      }
      if (environment.value?.managed) items.push({ label: "$(discard) 恢复原 INSPECT 配置", action: "restore" });
      const selection = await vscode.window.showQuickPick(items, { title: "Agent Center · 远程 VS Code 堆内存" });
      if (!selection) return;
      if (selection.action === "show") {
        if (environment.error) summary.push("读取设置时遇到问题，请检查远程系统文件。");
        if (!server?.inspectSupported) summary.push("当前 Server 安装的启动脚本未确认支持通过 INSPECT 传参。");
        void vscode.window.showInformationMessage("远程 VS Code 堆内存", { modal: true, detail: summary.join("\n") });
        return;
      }
      if (!vscode.workspace.isTrusted) {
        void vscode.window.showWarningMessage("请在受信任的远程工作区修改服务器堆内存配置。");
        return;
      }
      const restore = selection.action === "restore";
      let limit: number | null = null;
      if (!restore) {
        const input = await vscode.window.showInputBox({ title: "远程扩展宿主堆上限（MiB）", value: String(savedLimit ?? hostLimit ?? 16384),
          prompt: "输入正整数。例如 16384 为 16 GiB。", validateInput: value =>
            parseHeapLimitMiB(value.trim()) === undefined ? "请输入有效的正整数 MiB 值。" : undefined });
        if (input === undefined) return;
        limit = parseHeapLimitMiB(input.trim()) ?? null;
        if (limit === null) return;
      }
      const action = restore ? "恢复配置" : "保存设置";
      const confirmed = await vscode.window.showWarningMessage(
        restore ? "恢复 Agent Center 首次修改前的 INSPECT 配置？" : `为远程服务器保存 ${limit} MiB 的堆上限？`,
        { modal: true, detail: "会备份并修改服务器的 /etc/environment。通过 SSH 重新启动 VS Code Server 后，再打开本命令验证。" }, action);
      if (confirmed !== action || !vscode.workspace.isTrusted) return;
      const backup = await saveHeapEnvironment(SYSTEM_ENVIRONMENT_FILE, limit);
      if (!backup) {
        void vscode.window.showInformationMessage("系统文件已是所选配置。");
        return;
      }
      void vscode.window.showInformationMessage(restore ? "已恢复原 INSPECT 配置" : `已保存 ${limit} MiB 的堆上限`,
        { modal: true, detail: `备份位于 ${backup}\n通过 SSH 重新启动远程 VS Code Server 后，即可在此菜单验证。` });
    } catch (error) {
      void vscode.window.showErrorMessage(describeError(error));
    } finally {
      this.busy = false;
    }
  }
}
