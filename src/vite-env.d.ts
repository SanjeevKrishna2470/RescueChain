/// <reference types="vite/client" />

import type { RescueBridge } from '../electron/preload';

declare global {
  interface Window {
    rescueBridge?: RescueBridge;
  }
}
