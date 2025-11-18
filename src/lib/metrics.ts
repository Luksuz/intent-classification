import { TimingMetrics, PercentileMetrics, StageMetrics, LatencyLog } from '@/types';
import fs from 'fs/promises';
import path from 'path';

const LOGS_DIR = path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOGS_DIR, 'latency.jsonl');

// Ensure logs directory exists
export async function ensureLogsDir() {
  try {
    await fs.mkdir(LOGS_DIR, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }
}

export async function logLatency(log: LatencyLog) {
  await ensureLogsDir();
  const line = JSON.stringify(log) + '\n';
  await fs.appendFile(LOG_FILE, line, 'utf-8');
}

export async function loadLatencyLogs(): Promise<LatencyLog[]> {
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


