import { NextResponse } from 'next/server';
import { loadLatencyLogs, calculateStageMetrics } from '@/lib/metrics';

export async function GET() {
  try {
    const logs = await loadLatencyLogs();
    const metrics = calculateStageMetrics(logs);

    return NextResponse.json({
      totalRequests: logs.length,
      metrics,
      recentLogs: logs.slice(-10), // Last 10 requests
    });
  } catch (error) {
    console.error('Error loading metrics:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}


