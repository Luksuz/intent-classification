export interface IntentResult {
  intent: string;
  response: string; // Response sentence based on the classified intent
  confidence?: number;
}

export interface TimingMetrics {
  ingest: number;
  nlu: number;
  action: number;
  tts: number;
  ttfb?: number; // Time to first byte (for streaming)
  total: number;
}

export interface ProcessResponse {
  audio: string; // base64 encoded audio (not used for streaming)
  intent: IntentResult;
  actionResult: string; // Response sentence from intent classification
  timings: TimingMetrics;
}

export interface LatencyLog {
  timestamp: string;
  text: string;
  timings: TimingMetrics;
  intent: string;
}

export interface PercentileMetrics {
  p50: number;
  p95: number;
  p99?: number;
  min: number;
  max: number;
  mean: number;
}

export interface StageMetrics {
  ingest: PercentileMetrics;
  nlu: PercentileMetrics;
  action: PercentileMetrics;
  tts: PercentileMetrics;
  ttfb?: PercentileMetrics; // Time to first byte metrics (optional)
  total: PercentileMetrics;
}

export interface RequestResult {
  id: string;
  timestamp: string;
  text: string;
  intent: string;
  response: string;
  timings: TimingMetrics;
  audioUrl?: string;
}


