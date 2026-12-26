import * as vscode from "vscode";
import { ClaudeUsageMonitor } from "./claudeUsage";
import { CodexUsageMonitor } from "./codexUsage";
import { GeminiUsageMonitor, REFRESH_GEMINI_COMMAND } from "./geminiUsage";
import { CodexImageLinkMonitor } from "./codexImageLinks";
import { ClashStatusMonitor } from "./clashStatus";
import { CLASH_INSTALL_COMMAND } from "./clashInstall";
import { NetworkStatusMonitor } from "./networkStatus";
import { FileWatcherStatusMonitor } from "./fileWatcherStatus";
import { GitScanSettings, TOGGLE_GIT_SCAN } from "./gitScan";
import { CLEAR_NOTIFICATIONS_COMMAND, NotificationController, TOGGLE_NOTIFICATIONS_COMMAND } from "./notificationControl";
import { CodexProviderSwitcher } from "./codexProvider";
import { GpuStatusMonitor } from "./gpuStatus";
import { WorkspaceGpuServers } from "./gpuServerCatalog";
import { SavedGpuHostKeys, SshGpuReader, SshGpuProbe } from "./gpuSsh";
import { REMOTE_HEAP_COMMAND, RemoteHeapSettings } from "./remoteHeap";

export function activate(context: vscode.ExtensionContext): void {
  const codexUsage = new CodexUsageMonitor();
  const claudeUsage = new ClaudeUsageMonitor();
  const geminiUsage = new GeminiUsageMonitor();
  const codexImageLinks = new CodexImageLinkMonitor(context);
  const clashStatus = new ClashStatusMonitor(() => networkStatus.refreshAfterProxyChange());
  const networkStatus = new NetworkStatusMonitor((status) => clashStatus.setNetworkStatus(status));
  const fileWatcher = new FileWatcherStatusMonitor(context);
  const gitScan = new GitScanSettings(context.workspaceState);
  const notifications = new NotificationController(context.globalState);
  const diagnostics = vscode.window.createOutputChannel("Agent Center");
  const codexProvider = new CodexProviderSwitcher(context);
  const gpuHostKeys = new SavedGpuHostKeys(context.globalState);
  const gpu = new GpuStatusMonitor(undefined, new WorkspaceGpuServers(), new SshGpuReader(gpuHostKeys), new SshGpuProbe(gpuHostKeys));
  const remoteHeap = new RemoteHeapSettings();

  context.subscriptions.push(
    codexUsage,
    claudeUsage,
    geminiUsage,
    codexImageLinks,
    clashStatus,
    networkStatus,
    fileWatcher,
    gitScan,
    notifications,
    diagnostics,
    codexProvider,
    gpu,
    vscode.commands.registerCommand(TOGGLE_GIT_SCAN, () => gitScan.toggle()),
    vscode.commands.registerCommand(TOGGLE_NOTIFICATIONS_COMMAND, () => notifications.toggle()),
    vscode.commands.registerCommand(CLEAR_NOTIFICATIONS_COMMAND, () => notifications.clearAll()),
    vscode.workspace.onDidChangeWorkspaceFolders(event => { void gitScan.start(event.added); }),
    vscode.commands.registerCommand(REMOTE_HEAP_COMMAND, () => remoteHeap.open()),
    vscode.commands.registerCommand("agentStatus.showGpuMonitor", () => gpu.show()),
    vscode.commands.registerCommand("agentStatus.pauseGpuMonitor", () => gpu.pause()),
    vscode.commands.registerCommand("agentStatus.refreshGpuMonitor", () => gpu.refresh()),
    vscode.commands.registerCommand("agentStatus.selectGpuServer", (id: unknown) => gpu.selectServer(id)),
    vscode.commands.registerCommand("agentStatus.reloadGpuServers", () => gpu.reloadServers()),
    vscode.commands.registerCommand("agentStatus.switchCodexProvider", () => codexProvider.choose()),
    vscode.commands.registerCommand("agentStatus.refreshCodexUsage", () => codexUsage.refresh("manual")),
    vscode.commands.registerCommand("agentStatus.restartCodexImageLinks", () => codexImageLinks.restart()),
    vscode.commands.registerCommand("agentStatus.refreshClash", () => clashStatus.refresh("manual")),
    vscode.commands.registerCommand("agentStatus.testAllClashNodes", () => clashStatus.testAllNodes()),
    vscode.commands.registerCommand("agentStatus.testAndSelectBestClashNode", () => clashStatus.testAllNodes(true)),
    vscode.commands.registerCommand("agentStatus.cancelClashNodeTests", () => clashStatus.cancelNodeTests()),
    vscode.commands.registerCommand("agentStatus.startClash", () => clashStatus.manageControl("start")),
    vscode.commands.registerCommand("agentStatus.stopClash", () => clashStatus.manageControl("stop")),
    vscode.commands.registerCommand("agentStatus.updateClashSubscription", () => clashStatus.manageControl("update")),
    vscode.commands.registerCommand("agentStatus.useSubscriptionDns", () => clashStatus.manageControl("subscription-dns")),
    vscode.commands.registerCommand("agentStatus.restoreClashDns", () => clashStatus.manageControl("restore-dns")),
    vscode.commands.registerCommand("agentStatus.refreshNetwork", () => networkStatus.refresh("manual")),
    vscode.commands.registerCommand("agentStatus.chooseClashNode", (selection?: unknown) => clashStatus.chooseNode(selection)),
    vscode.commands.registerCommand("agentStatus.addClashSubscription", () => clashStatus.manageSubscriptions("add")),
    vscode.commands.registerCommand("agentStatus.chooseClashSubscription", () => clashStatus.manageSubscriptions("choose")),
    vscode.commands.registerCommand("agentStatus.removeClashSubscription", () => clashStatus.manageSubscriptions("remove")),
    vscode.commands.registerCommand(CLASH_INSTALL_COMMAND, () => clashStatus.installClash()),
    vscode.commands.registerCommand(
      "agentStatus.chooseCodexUsageDisplayMode",
      () => codexUsage.chooseDisplayMode(),
    ),
    vscode.commands.registerCommand("agentStatus.refreshClaudeUsage", () => claudeUsage.refresh("manual")),
    vscode.commands.registerCommand(REFRESH_GEMINI_COMMAND, () => geminiUsage.refresh(true)),
    vscode.commands.registerCommand(
      "agentStatus.chooseClaudeUsageDisplayMode",
      () => claudeUsage.chooseDisplayMode(),
    ),
    vscode.commands.registerCommand("agentStatus.openSettings", () =>
      vscode.commands.executeCommand("workbench.action.openSettings", "@ext:pengsen.codex-claude-agent-status"),
    ),
    vscode.commands.registerCommand("agentStatus.showDiagnostics", () => {
      diagnostics.clear();
      diagnostics.appendLine("Agent Center diagnostics");
      diagnostics.appendLine(JSON.stringify({
        extensionHost: vscode.env.remoteName ?? "local",
        codex: codexUsage.getDiagnostics(),
        codexProvider: codexProvider.getDiagnostics(),
        claude: claudeUsage.getDiagnostics(),
        gemini: geminiUsage.getDiagnostics(),
        clash: clashStatus.getDiagnostics(),
        network: networkStatus.getDiagnostics(),
        networkSpeed: gpu.getNetworkDiagnostics(),
        notifications: notifications.getDiagnostics(),
        fileWatcher: fileWatcher.getDiagnostics(),
        codexImageLinks: codexImageLinks.getDiagnostics(),
        gpu: gpu.getDiagnostics(),
      }, null, 2));
      diagnostics.show(true);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("agentStatus.gemini")) geminiUsage.reloadConfiguration();
      if (event.affectsConfiguration("agentStatus.gpu")) gpu.reloadConfiguration();
      if (event.affectsConfiguration("agentStatus.networkSpeed")) gpu.reloadNetworkConfiguration();
      if (event.affectsConfiguration("agentStatus.fileWatcher.enabled")) fileWatcher.scheduleStartupCheck();
      if (event.affectsConfiguration("agentStatus.gitScan.enabled")) void gitScan.start();
      if (event.affectsConfiguration("agentStatus.notifications")) notifications.reloadConfiguration();
      if (event.affectsConfiguration("agentStatus.codexProvider")) void codexProvider.refresh();
      if (event.affectsConfiguration("agentStatus.codexImageLinks") ||
          event.affectsConfiguration("codexImageOpener.enabled")) {
        void codexImageLinks.restart();
      }
      if (event.affectsConfiguration("agentStatus.clash")) clashStatus.reloadConfiguration();
      if (event.affectsConfiguration("agentStatus.network") || event.affectsConfiguration("http")) {
        networkStatus.reloadConfiguration();
      }
      const codexChanged = event.affectsConfiguration("agentStatus.codex") ||
        event.affectsConfiguration("codexTaskCompanion.codex.credentialsPath") ||
        event.affectsConfiguration("codexTaskCompanion.codex.usageUpdateIntervalSeconds") ||
        event.affectsConfiguration("codexTaskCompanion.codex.usageDisplayMode") ||
        event.affectsConfiguration("codexTaskCompanion.codex.proxyUrl");
      if (codexChanged) {
        codexUsage.reloadConfiguration();
        if (event.affectsConfiguration("agentStatus.codex.enabled") ||
            event.affectsConfiguration("agentStatus.codex.credentialsPath") ||
            event.affectsConfiguration("agentStatus.codex.proxyUrl") ||
            event.affectsConfiguration("codexTaskCompanion.codex.credentialsPath") ||
            event.affectsConfiguration("codexTaskCompanion.codex.proxyUrl")) {
          void codexUsage.refresh();
        }
      }

      const claudeChanged = event.affectsConfiguration("agentStatus.claude") ||
        event.affectsConfiguration("codexTaskCompanion.claude.credentialsPath") ||
        event.affectsConfiguration("codexTaskCompanion.claude.usageUpdateIntervalSeconds") ||
        event.affectsConfiguration("codexTaskCompanion.claude.usageDisplayMode") ||
        event.affectsConfiguration("codexTaskCompanion.claude.proxyUrl");
      if (claudeChanged) {
        claudeUsage.reloadConfiguration();
        if (event.affectsConfiguration("agentStatus.claude.enabled") ||
            event.affectsConfiguration("agentStatus.claude.credentialsPath") ||
            event.affectsConfiguration("agentStatus.claude.proxyUrl") ||
            event.affectsConfiguration("codexTaskCompanion.claude.credentialsPath") ||
            event.affectsConfiguration("codexTaskCompanion.claude.proxyUrl")) {
          void claudeUsage.refresh();
        }
      }
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      void gitScan.start();
      notifications.reloadConfiguration();
      geminiUsage.reloadConfiguration();
      void codexImageLinks.restart();
      clashStatus.reloadConfiguration();
      networkStatus.reloadConfiguration();
      fileWatcher.scheduleStartupCheck();
      gpu.reloadConfiguration();
    }),
    vscode.extensions.onDidChange(() => { void codexImageLinks.restart(); }),
  );

  void gitScan.start();
  notifications.start();
  codexUsage.start();
  codexProvider.start();
  claudeUsage.start();
  geminiUsage.reloadConfiguration();
  void codexImageLinks.restart();
  clashStatus.start();
  networkStatus.start();
  fileWatcher.scheduleStartupCheck();
  gpu.start();
}

export function deactivate(): void {
  // VS Code disposes all extension-context subscriptions.
}
