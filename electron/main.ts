import { app, BrowserWindow, dialog, ipcMain, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PersistedAppState } from '../src/contracts/incidents';
import type { ExportReportRequest, PiFetchRequest, PiFetchResponse } from './preload';
import { LocalStateStore } from './storage';

const DEV_SERVER_URL = 'http://localhost:5173';
let mainWindow: BrowserWindow | null = null;
let store: LocalStateStore | null = null;

function isAllowedLocalOrLanUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith('file://') || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
    return true;
  }
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'devtools:') return true;
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol)) return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (host.endsWith('.local')) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
    const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
    if (m172) {
      const second = Number(m172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function configureOfflineNetworkGuard(): void {
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const allowed = isAllowedLocalOrLanUrl(details.url);
    callback({ cancel: !allowed });
  });
}

function createWindow(): void {
  const preloadPath = path.join(__dirname, 'preload.cjs');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#0b0f14',
    title: 'Rescue-Chain Command',
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(DEV_SERVER_URL) && !targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });

  const isDev = !app.isPackaged && Boolean(process.env.VITE_DEV_SERVER_URL || process.argv.includes('--dev'));
  if (isDev) {
    void mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    if (fs.existsSync(indexPath)) {
      void mainWindow.loadFile(indexPath);
    } else {
      void mainWindow.loadURL(DEV_SERVER_URL);
    }
  }
}

function registerIpcHandlers(): void {
  if (!store) {
    store = new LocalStateStore(app.getPath('userData'));
  }
  const activeStore = store;

  ipcMain.handle('storage:loadState', () => activeStore.load());

  ipcMain.handle('storage:saveState', (_event, nextState: PersistedAppState) => {
    activeStore.save(nextState);
    return true;
  });

  ipcMain.handle('storage:resetState', () => activeStore.reset());

  ipcMain.handle('app:getInfo', () => ({
    appName: app.getName(),
    version: app.getVersion(),
    userDataPath: app.getPath('userData'),
    stateFilePath: activeStore.getFilePath(),
    isElectron: true,
    offlineEnforced: true,
  }));

  ipcMain.handle('pi:fetchJson', async (_event, req: PiFetchRequest): Promise<PiFetchResponse> => {
    if (!isAllowedLocalOrLanUrl(req.url)) {
      return {
        ok: false,
        status: 0,
        latencyMs: 0,
        data: null,
        error: 'Blocked non-LAN URL. Rescue-Chain only connects to localhost or local network addresses.',
      };
    }

    const started = Date.now();
    const controller = new AbortController();
    const timeoutMs = req.timeoutMs ?? 2500;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(req.url, {
        method: req.method ?? 'GET',
        headers: req.headers,
        signal: controller.signal,
      });
      const latencyMs = Date.now() - started;
      const text = await response.text();
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = text;
      }
      return {
        ok: response.ok,
        status: response.status,
        latencyMs,
        data,
        error: response.ok ? undefined : `HTTP ${response.status}`,
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        status: 0,
        latencyMs,
        data: null,
        error: msg.includes('abort') ? `Request timed out after ${timeoutMs}ms` : msg,
      };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('report:exportFile', async (_event, req: ExportReportRequest) => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const defaultDir = app.getPath('documents');
    const dialogOpts = {
      title: 'Export Offline Incident Report',
      defaultPath: path.join(defaultDir, req.suggestedFilename),
      filters: req.filters,
    };
    const result = win
      ? await dialog.showSaveDialog(win, dialogOpts)
      : await dialog.showSaveDialog(dialogOpts);

    if (result.canceled || !result.filePath) {
      return { saved: false, canceled: true };
    }

    fs.writeFileSync(result.filePath, req.content, 'utf-8');
    return { saved: true, filePath: result.filePath };
  });
}

app.whenReady().then(() => {
  configureOfflineNetworkGuard();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
