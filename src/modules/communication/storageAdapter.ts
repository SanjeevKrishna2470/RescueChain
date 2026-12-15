import { createDefaultState } from '@/contracts/defaultState';
import type { PersistedAppState } from '@/contracts/incidents';

const FALLBACK_KEY = 'rescue-chain-offline-state-v1';

export async function loadPersistedState(): Promise<PersistedAppState> {
  if (typeof window !== 'undefined' && window.rescueBridge) {
    return window.rescueBridge.loadState();
  }
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (raw) {
      return JSON.parse(raw) as PersistedAppState;
    }
  } catch {
    // Ignore parse error and fall back to defaults
  }
  return createDefaultState();
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  if (typeof window !== 'undefined' && window.rescueBridge) {
    await window.rescueBridge.saveState(state);
    return;
  }
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in non-Electron fallback
  }
}

export async function resetPersistedState(): Promise<PersistedAppState> {
  if (typeof window !== 'undefined' && window.rescueBridge) {
    return window.rescueBridge.resetState();
  }
  const fresh = createDefaultState();
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore
  }
  return fresh;
}

export async function exportReportFile(
  suggestedFilename: string,
  content: string,
  filters: { name: string; extensions: string[] }[],
): Promise<{ saved: boolean; canceled?: boolean; filePath?: string; error?: string }> {
  if (typeof window !== 'undefined' && window.rescueBridge) {
    return window.rescueBridge.exportReportFile({ suggestedFilename, content, filters });
  }
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedFilename;
  a.click();
  URL.revokeObjectURL(url);
  return { saved: true, filePath: suggestedFilename };
}
