export type SpeedMode = 'quick' | 'standard';
export type SpeedTestPhase = 'latency' | 'download' | 'upload' | 'complete';

export interface SpeedModeConfig {
  readonly label: string;
  readonly downloadBytes: number;
  readonly uploadBytes: number;
  readonly maxDurationMs: number;
  readonly latencySamples: number;
  readonly latencyDurationMs: number;
  readonly downloadDurationMs: number;
  readonly uploadDurationMs: number;
  readonly maxDownloadRequestBytes: number;
  readonly maxUploadRequestBytes: number;
  readonly maxRequestsPerDirection: number;
  readonly requestTimeoutMs: number;
}

export interface SpeedTestMetrics {
  latencyMs: number | null;
  jitterMs: number | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
}

export interface SpeedTestProgress extends SpeedTestMetrics {
  phase: SpeedTestPhase;
  progress: number;
  downloadBytes: number;
  uploadBytes: number;
  elapsedMs: number;
}

export interface SpeedTestResult extends SpeedTestMetrics {
  id: string;
  startedAt: string;
  finishedAt: string;
  elapsedMs: number;
  server: 'Cloudflare';
  serverUrl: string;
  mode: SpeedMode;
  downloadBytes: number;
  uploadBytes: number;
  downloadRequestedBytes: number;
  uploadRequestedBytes: number;
  latencySamples: number[];
  status: 'complete' | 'partial';
  errors: string[];
}

export interface SpeedTestAbortError extends DOMException {
  readonly partialResult: SpeedTestResult;
}

export interface SpeedTestOptions {
  mode?: SpeedMode;
  signal?: AbortSignal;
  onProgress?: (progress: SpeedTestProgress) => void;
}

export const SPEED_MODES: Readonly<Record<SpeedMode, SpeedModeConfig>>;
export const SPEED_TEST_DOCS: Readonly<{ cloudflare: string; endpoints: string; upload: string }>;
export function runSpeedTest(options?: SpeedTestOptions): Promise<SpeedTestResult>;
