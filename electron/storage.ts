import fs from 'node:fs';
import path from 'node:path';
import { createDefaultState } from '../src/contracts/defaultState';
import type { PersistedAppState } from '../src/contracts/incidents';

const STATE_FILENAME = 'rescue-chain-state.json';

export { createDefaultState };

export class LocalStateStore {
  private readonly filePath: string;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.filePath = path.join(userDataDir, STATE_FILENAME);
  }

  load(): PersistedAppState {
    try {
      if (!fs.existsSync(this.filePath)) {
        const initial = createDefaultState();
        this.save(initial);
        return initial;
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedAppState;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.responders)) {
        const fallback = createDefaultState();
        this.save(fallback);
        return fallback;
      }
      return parsed;
    } catch {
      const fallback = createDefaultState();
      this.save(fallback);
      return fallback;
    }
  }

  save(state: PersistedAppState): void {
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  reset(): PersistedAppState {
    const fresh = createDefaultState();
    this.save(fresh);
    return fresh;
  }

  getFilePath(): string {
    return this.filePath;
  }
}
