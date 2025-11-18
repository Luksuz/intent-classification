import { NextRequest, NextResponse } from 'next/server';
import { classifyIntent } from '@/lib/nlu';
import { generateSpeechStream } from '@/lib/tts';
import { logLatency } from '@/lib/metrics';
import { TimingMetrics } from '@/types';

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const timings: Partial<TimingMetrics> = {};

  try {
    const { text } = await request.json();

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    // Ingest timing (very small, but tracked for completeness)
    timings.ingest = (Date.now() - startTime) / 1000;

    // NLU Stage - classifies intent and generates response sentence
    const nluStart = Date.now();
    const intentResult = await classifyIntent(text);
    timings.nlu = (Date.now() - nluStart) / 1000;

    // Action stage is now part of NLU (no separate action step)
    timings.action = 0;

    // TTS Stage with streaming - use the response from intent classification
    const ttsStart = Date.now();
    let ttfb: number | undefined;

    const audioStream = await generateSpeechStream(
      intentResult.response,
      'coral',
      (firstByteTime) => {
        ttfb = firstByteTime;
        timings.ttfb = ttfb;
      }
    );

    // Track total TTS time (including streaming)
    timings.tts = (Date.now() - ttsStart) / 1000;
    timings.total = (Date.now() - startTime) / 1000;

    // Create a response with streaming audio
    const responseHeaders = new Headers();
    responseHeaders.set('Content-Type', 'audio/wav');
    responseHeaders.set('X-Intent', intentResult.intent);
    responseHeaders.set('X-Action-Result', intentResult.response);
    responseHeaders.set('X-Timings', JSON.stringify(timings as TimingMetrics));

    // Log latency asynchronously (don't block response)
    const finalTimings = { ...timings, ttfb } as TimingMetrics;
    logLatency({
      timestamp: new Date().toISOString(),
      text,
      timings: finalTimings,
      intent: intentResult.intent,
    }).catch(console.error);

    return new Response(audioStream, {
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('Error processing request:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}


