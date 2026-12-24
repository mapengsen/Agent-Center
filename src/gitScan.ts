import * as vscode from "vscode";

export const TOGGLE_GIT_SCAN = "agentStatus.toggleGitScan";
const defaults = {
  repositoryScanMaxDepth: 3,
  repositoryScanIgnoredFolders: ["node_modules", "outputs", "data", "analysis_results"],
};

function folderKey(folder: vscode.WorkspaceFolder): string {
  return "gitScan.removed:" + folder.uri.toString();
}

function eligibleFolders(): readonly vscode.WorkspaceFolder[] {
  if (!vscode.workspace.isTrusted || !vscode.workspace.getConfiguration("agentStatus.gitScan").get("enabled", true)) return [];
  return (vscode.workspace.workspaceFolders ?? []).filter(({ uri }) =>
    uri.scheme === "file" || (uri.scheme === "vscode-remote" && vscode.env.remoteName));
}

export class GitScanSettings implements vscode.Disposable {
  private readonly bar = vscode.window.createStatusBarItem("agentStatus.gitScan", vscode.StatusBarAlignment.Right, 94);
  private readonly errors = new Map<string, { remove: boolean; reason: string }>();
  private pending = Promise.resolve();
  private choosing = false;
  private disposed = false;

  public constructor(private readonly state: vscode.Memento) {
    this.bar.name = "Agent Center · Git 仓库扫描";
    this.bar.command = TOGGLE_GIT_SCAN;
  }

  private removed(folder: vscode.WorkspaceFolder): boolean {
    return this.state.get(folderKey(folder), false);
  }

  public start(added?: readonly vscode.WorkspaceFolder[]): Promise<void> {
    this.pending = this.pending.then(async () => {
      for (const folder of eligibleFolders()) {
        if (this.disposed) return;
        if (added && !added.some(item => folderKey(item) === folderKey(folder))) continue;
        if (!this.removed(folder)) await this.change(folder, false, false);
      }
      this.render();
    });
    return this.pending;
  }

  public async toggle(): Promise<void> {
    if (this.choosing || this.disposed) return;
    this.choosing = true;
    try {
      await this.pending;
      const folders = eligibleFolders();
      if (!folders.length) {
        void vscode.window.showInformationMessage("请打开受信任的工作区并启用 Agent Center 的 Git 扫描功能。");
        return;
      }
      const folder = folders.length === 1 ? folders[0] : (await vscode.window.showQuickPick(
        folders.map(folder => ({ label: folder.name, description: this.action(folder), detail: folder.uri.fsPath, folder })),
        { title: "Agent Center · 选择要修改 Git 扫描配置的文件夹" },
      ))?.folder;
      if (!folder) return;
      this.pending = this.pending.then(async () => {
        const remove = this.errors.get(folderKey(folder))?.remove ?? !this.removed(folder);
        await this.change(folder, remove, true);
        this.render();
      });
      await this.pending;
    } finally {
      this.choosing = false;
    }
  }

  private async change(folder: vscode.WorkspaceFolder, remove: boolean, manual: boolean): Promise<void> {
    const id = folderKey(folder);
    const settings = vscode.Uri.joinPath(folder.uri, ".vscode", "settings.json");
    const target = vscode.workspace.workspaceFile ? vscode.ConfigurationTarget.WorkspaceFolder : vscode.ConfigurationTarget.Workspace;
    let custom = false;
    try {
      for (const [name, value] of Object.entries(defaults)) {
        if (this.disposed || !eligibleFolders().some(item => folderKey(item) === id)) return;
        const config = vscode.workspace.getConfiguration("git", folder.uri);
        const entry = config.inspect(name);
        // A .code-workspace can contain just one folder. Never edit its shared settings.
        const local = target === vscode.ConfigurationTarget.WorkspaceFolder ? entry?.workspaceFolderValue : entry?.workspaceValue;
        const inherited = local === undefined && entry?.workspaceValue !== undefined;
        if (inherited || (local !== undefined && JSON.stringify(local) !== JSON.stringify(value))) {
          custom = true;
          continue;
        }
        if (remove ? local === undefined : local !== undefined) continue;
        if (vscode.workspace.textDocuments.some(doc => doc.isDirty && doc.uri.toString() === settings.toString())) {
          throw new Error("请先保存 .vscode/settings.json 中的修改。");
        }
        await config.update(name, remove ? undefined : value, target);
      }
      if (manual) {
        await this.state.update(id, remove ? true : undefined);
        const message = remove ? "已移除 Git 扫描默认配置，此文件夹不再自动添加。" : "已启用 Git 扫描默认配置。";
        void vscode.window.showInformationMessage(folder.name + " · " + message + (custom ? "已保留自定义或共享设置。" : ""));
      }
      this.errors.delete(id);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "请检查 .vscode/settings.json 的格式和写入权限。";
      this.errors.set(id, { remove, reason });
      if (manual) void vscode.window.showWarningMessage("更新 Git 扫描配置失败。" + reason);
    }
  }

  private action(folder: vscode.WorkspaceFolder): string {
    const failure = this.errors.get(folderKey(folder));
    if (failure) return failure.remove ? "重试移除默认配置" : "重试添加默认配置";
    return this.removed(folder) ? "重新添加默认配置" : "移除默认配置并停止自动添加";
  }

  private render(): void {
    if (this.disposed) return;
    const folders = eligibleFolders();
    if (!folders.length) {
      this.bar.hide();
      return;
    }
    const failed = folders.some(folder => this.errors.has(folderKey(folder)));
    const icon = failed ? "warning" : folders.every(folder => this.removed(folder)) ? "add" : "repo";
    this.bar.text = "$(" + icon + ") Git 扫描";
    const tip = new vscode.MarkdownString("**Git 仓库扫描配置**\n\n");
    tip.appendText("默认深度 3，跳过 " + defaults.repositoryScanIgnoredFolders.join("、") + "。保留自定义值。");
    tip.appendMarkdown("\n\n").appendText(folders.length === 1 ? "点击" + this.action(folders[0]) + "。" : "点击选择要添加或移除配置的文件夹。");
    for (const folder of folders) {
      const error = this.errors.get(folderKey(folder));
      if (error) tip.appendMarkdown("\n\n").appendText(folder.name + " · " + error.reason);
    }
    this.bar.tooltip = tip;
    this.bar.show();
  }

  public dispose(): void {
    this.disposed = true;
    this.bar.dispose();
  }
}
