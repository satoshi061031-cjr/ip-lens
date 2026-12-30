export type ServiceCategory = 'ai' | 'video' | 'dev' | 'social' | 'search' | 'mainland';

export interface Service {
  readonly id: string;
  readonly name: string;
  readonly english?: string;
  readonly domain: string;
  readonly url: string;
  readonly probeUrl: string;
  readonly category: ServiceCategory;
  readonly color: string;
  readonly initials: string;
  readonly description: string;
}

export interface DiagnosticSample {
  status: 'responded' | 'timeout' | 'error';
  latency: number | null;
  landing?: 'visitor' | 'public' | 'hidden';
  responseType: ResponseType | null;
  httpStatus: number | null;
  error: string | null;
}

export interface DiagnosticResult {
  id: string;
  status: 'reachable' | 'uncertain' | 'timeout' | 'error';
  latency: number | null;
  jitter: number | null;
  samples: DiagnosticSample[];
  successful: number;
  total: number;
  acceptance: 'unverified' | 'restricted';
  evidence: string;
  measuredAt: string;
}

export interface DiagnosticProgress {
  completed: number;
  total: number;
  serviceId: string | null;
}

export interface DiagnosticOptions {
  services?: readonly Service[];
  signal?: AbortSignal;
  onResult?: (result: DiagnosticResult) => void;
  onProgress?: (progress: DiagnosticProgress) => void;
  samples?: number;
  timeout?: number;
  concurrency?: number;
}

export const SERVICES: readonly Service[];
export function runDiagnostics(options?: DiagnosticOptions): Promise<DiagnosticResult[]>;
export function validateIP(input: unknown): boolean;
export function formatLatency(value: unknown): string;
