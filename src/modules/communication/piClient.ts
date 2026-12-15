import type { IndoorPosition } from '@/contracts/positioning';
import type {
  BackendConnectionState,
  PiConnectionConfig,
  TelemetryPacket,
} from '@/contracts/telemetry';

export interface PiPollResult {
  connection: BackendConnectionState;
  telemetryPackets: TelemetryPacket[];
  positions: IndoorPosition[];
}

interface PiHttpResponse {
  ok: boolean;
  status: number;
  latencyMs: number;
  data: unknown;
  error?: string;
}

async function fetchJsonLocal(
  url: string,
  apiToken: string,
  timeoutMs: number,
): Promise<PiHttpResponse> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (apiToken.trim()) {
    headers.Authorization = `Bearer ${apiToken.trim()}`;
  }

  if (typeof window !== 'undefined' && window.rescueBridge) {
    return window.rescueBridge.piFetchJson({
      url,
      method: 'GET',
      headers,
      timeoutMs,
    });
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', headers, signal: controller.signal });
    const latencyMs = Date.now() - started;
    const data = await res.json().catch(() => null);
    return {
      ok: res.ok,
      status: res.status,
      latencyMs,
      data,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - started,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

export class RaspberryPiClient {
  private ws: WebSocket | null = null;
  private wsConnected = false;

  async probeHealth(config: PiConnectionConfig): Promise<BackendConnectionState> {
    const base = normalizeBaseUrl(config.baseUrl);
    if (!base) {
      return {
        mode: 'raspberry_pi',
        status: 'offline',
        lastSuccessfulSyncAt: null,
        latencyMs: null,
        errorMessage: 'Raspberry Pi base URL is not configured.',
      };
    }

    const res = await fetchJsonLocal(
      `${base}/api/v1/health`,
      config.apiToken,
      config.requestTimeoutMs,
    );

    if (!res.ok) {
      return {
        mode: 'raspberry_pi',
        status: 'offline',
        lastSuccessfulSyncAt: null,
        latencyMs: res.latencyMs,
        errorMessage: res.error ?? 'Raspberry Pi backend unreachable.',
      };
    }

    const payload = res.data as { version?: string } | null;
    return {
      mode: 'raspberry_pi',
      status: 'connected',
      lastSuccessfulSyncAt: new Date().toISOString(),
      latencyMs: res.latencyMs,
      errorMessage: null,
      piVersion: payload?.version,
    };
  }

  async pollLatest(
    config: PiConnectionConfig,
    previousSyncAt: string | null,
  ): Promise<PiPollResult> {
    const base = normalizeBaseUrl(config.baseUrl);
    if (!base) {
      return {
        connection: {
          mode: 'raspberry_pi',
          status: 'offline',
          lastSuccessfulSyncAt: previousSyncAt,
          latencyMs: null,
          errorMessage: 'Raspberry Pi URL is empty.',
        },
        telemetryPackets: [],
        positions: [],
      };
    }

    const telemetryRes = await fetchJsonLocal(
      `${base}/api/v1/telemetry/latest`,
      config.apiToken,
      config.requestTimeoutMs,
    );

    if (!telemetryRes.ok) {
      return {
        connection: {
          mode: 'raspberry_pi',
          status: 'offline',
          lastSuccessfulSyncAt: previousSyncAt,
          latencyMs: telemetryRes.latencyMs,
          errorMessage:
            telemetryRes.error ??
            `Cannot reach Raspberry Pi at ${base}. Operating on cached local data.`,
        },
        telemetryPackets: [],
        positions: [],
      };
    }

    const posRes = await fetchJsonLocal(
      `${base}/api/v1/positions/latest`,
      config.apiToken,
      config.requestTimeoutMs,
    );

    const telemetryBody = telemetryRes.data as { packets?: TelemetryPacket[] } | TelemetryPacket[] | null;
    const packets = Array.isArray(telemetryBody)
      ? telemetryBody
      : Array.isArray(telemetryBody?.packets)
        ? telemetryBody.packets
        : [];

    const posBody = posRes.data as { positions?: IndoorPosition[] } | IndoorPosition[] | null;
    const positions = posRes.ok
      ? Array.isArray(posBody)
        ? posBody
        : Array.isArray(posBody?.positions)
          ? posBody.positions
          : []
      : [];

    const degraded = !posRes.ok && posRes.status !== 404;

    return {
      connection: {
        mode: 'raspberry_pi',
        status: degraded ? 'degraded' : 'connected',
        lastSuccessfulSyncAt: new Date().toISOString(),
        latencyMs: telemetryRes.latencyMs,
        errorMessage: degraded
          ? `Telemetry connected, but positioning endpoint returned ${posRes.error ?? 'an error'}.`
          : null,
      },
      telemetryPackets: packets,
      positions,
    };
  }

  connectWebSocket(
    config: PiConnectionConfig,
    onPacket: (packet: TelemetryPacket) => void,
    onPosition: (position: IndoorPosition) => void,
    onStatusChange: (connected: boolean, error?: string) => void,
  ): void {
    this.disconnectWebSocket();
    if (!config.useWebSocket) return;

    try {
      const base = normalizeBaseUrl(config.baseUrl);
      const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
      const tokenQuery = config.apiToken.trim()
        ? `?token=${encodeURIComponent(config.apiToken.trim())}`
        : '';
      const ws = new WebSocket(`${wsBase}/ws/v1/stream${tokenQuery}`);
      this.ws = ws;

      ws.onopen = () => {
        this.wsConnected = true;
        onStatusChange(true);
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            payload?: unknown;
          };
          if (msg.type === 'telemetry' && msg.payload) {
            onPacket(msg.payload as TelemetryPacket);
          } else if (msg.type === 'position' && msg.payload) {
            onPosition(msg.payload as IndoorPosition);
          }
        } catch {
          // Ignore malformed frame
        }
      };
      ws.onerror = () => {
        this.wsConnected = false;
        onStatusChange(false, 'WebSocket stream unavailable; using LAN HTTP polling.');
      };
      ws.onclose = () => {
        this.wsConnected = false;
      };
    } catch (err) {
      onStatusChange(false, err instanceof Error ? err.message : String(err));
    }
  }

  disconnectWebSocket(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.wsConnected = false;
  }

  isWebSocketConnected(): boolean {
    return this.wsConnected;
  }
}
