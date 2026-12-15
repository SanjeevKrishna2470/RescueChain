import { contextBridge, ipcRenderer } from 'electron';
import type { PersistedAppState } from '../src/contracts/incidents';

export interface PiFetchRequest {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface PiFetchResponse {
  ok: boolean;
  status: number;
  latencyMs: number;
  data: unknown;
  error?: string;
}

export interface ExportReportRequest {
  suggestedFilename: string;
  content: string;
  filters: { name: string; extensions: string[] }[];
}

export interface ExportReportResult {
  saved: boolean;
  canceled?: boolean;
  filePath?: string;
  error?: string;
}

export interface AppRuntimeInfo {
  appName: string;
  version: string;
  userDataPath: string;
  stateFilePath: string;
  isElectron: boolean;
  offlineEnforced: boolean;
}

const rescueBridge = {
  loadState: (): Promise<PersistedAppState> => ipcRenderer.invoke('storage:loadState'),
  saveState: (state: PersistedAppState): Promise<boolean> =>
    ipcRenderer.invoke('storage:saveState', state),
  resetState: (): Promise<PersistedAppState> => ipcRenderer.invoke('storage:resetState'),
  piFetchJson: (req: PiFetchRequest): Promise<PiFetchResponse> =>
    ipcRenderer.invoke('pi:fetchJson', req),
  exportReportFile: (req: ExportReportRequest): Promise<ExportReportResult> =>
    ipcRenderer.invoke('report:exportFile', req),
  getAppInfo: (): Promise<AppRuntimeInfo> => ipcRenderer.invoke('app:getInfo'),
};

contextBridge.exposeInMainWorld('rescueBridge', rescueBridge);

export type RescueBridge = typeof rescueBridge;
