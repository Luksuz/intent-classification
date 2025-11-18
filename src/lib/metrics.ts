import { TimingMetrics, PercentileMetrics, StageMetrics, LatencyLog } from '@/types';
import fs from 'fs/promises';
import path from 'path';

// On Vercel/serverless, filesystem is read-only except /tmp
// Logs are handled by client-side localStorage, so server-side logging is optional
const isVercel = process.env.VERCEL === '1' || process.env.VERCEL_ENV;
const LOGS_DIR = isVercel
  ? path.join('/tmp', 'logs')
  : path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOGS_DIR, 'latency.jsonl');

// Ensure logs directory exists
export async function ensureLogsDir() {
  if (isVercel) {
    // On Vercel, /tmp already exists, but logs won't persist anyway
    return;
  }
  try {
    await fs.mkdir(LOGS_DIR, { recursive: true });
  } catch (error) {
    // Directory might already exist or we're on read-only filesystem
  }
}

export async function logLatency(log: LatencyLog) {
  // On Vercel, skip server-side logging since client uses localStorage
  // This is fine since all metrics are handled client-side
  if (isVercel) {
    return;
  }
  try {
    await ensureLogsDir();
    const line = JSON.stringify(log) + '\n';
    await fs.appendFile(LOG_FILE, line, 'utf-8');
  } catch (error) {
    // Silently fail - client-side localStorage handles persistence
  }
}

export async function loadLatencyLogs(): Promise<LatencyLog[]> {
  // On Vercel, return empty array - client uses localStorage
  if (isVercel) {
    return [];
  }
  try {
    await ensureLogsDir();
    const content = await fs.readFile(LOG_FILE, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    return lines.map((line) => JSON.parse(line));
  } catch (error) {
    return [];
  }
}

function calculatePercentiles(values: number[]): PercentileMetrics {
  if (values.length === 0) {
    return {
      p50: 0,
      p95: 0,
      p99: 0,
      min: 0,
      max: 0,
      mean: 0,
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const p99 = sorted[Math.floor(sorted.length * 0.99)];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mean = values.reduce((a, b) => a + b, 0) / values.length;

  return {
    p50,
    p95,
    p99,
    min,
    max,
    mean,
  };
}

export function calculateStageMetrics(logs: LatencyLog[]): StageMetrics {
  const ingestValues = logs.map((log) => log.timings.ingest);
  const nluValues = logs.map((log) => log.timings.nlu);
  const actionValues = logs.map((log) => log.timings.action);
  const ttsValues = logs.map((log) => log.timings.tts);
  const totalValues = logs.map((log) => log.timings.total);
  
  // Filter out undefined TTFB values
  const ttfbValues = logs
    .map((log) => log.timings.ttfb)
    .filter((ttfb): ttfb is number => ttfb !== undefined);

  const metrics: StageMetrics = {
    ingest: calculatePercentiles(ingestValues),
    nlu: calculatePercentiles(nluValues),
    action: calculatePercentiles(actionValues),
    tts: calculatePercentiles(ttsValues),
    total: calculatePercentiles(totalValues),
  };

  // Only include TTFB metrics if we have at least one value
  if (ttfbValues.length > 0) {
    metrics.ttfb = calculatePercentiles(ttfbValues);
  }

  return metrics;
}


