'use client';

import { useState, useEffect } from 'react';
import { ProcessResponse, StageMetrics, RequestResult, TimingMetrics, PercentileMetrics } from '@/types';

interface IntentConfig {
  name: string;
  description: string;
  examples: string[];
}

// LocalStorage keys
const STORAGE_KEYS = {
  RESULTS: 'intent-tts-results',
  INTENTS: 'intent-tts-intents',
  METRICS: 'intent-tts-metrics',
};

// LocalStorage utilities
const storage = {
  getResults: (): RequestResult[] => {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.RESULTS);
    return data ? JSON.parse(data) : [];
  },
  saveResult: (result: RequestResult) => {
    if (typeof window === 'undefined') return;
    const results = storage.getResults();
    results.unshift(result); // Add to beginning
    // Keep only last 1000 results
    const limited = results.slice(0, 1000);
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(limited));
  },
  getIntents: (): IntentConfig[] => {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem(STORAGE_KEYS.INTENTS);
    return data ? JSON.parse(data) : [];
  },
  saveIntents: (intents: IntentConfig[]) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.INTENTS, JSON.stringify(intents));
  },
};

// Calculate metrics from results
function calculateMetricsFromResults(results: RequestResult[]): StageMetrics | null {
  if (results.length === 0) return null;

  const calculatePercentiles = (values: number[]): PercentileMetrics => {
    if (values.length === 0) {
      return { p50: 0, p95: 0, p99: 0, min: 0, max: 0, mean: 0 };
    }
    const sorted = [...values].sort((a, b) => a - b);
    return {
      p50: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)],
      min: sorted[0],
      max: sorted[sorted.length - 1],
      mean: values.reduce((a, b) => a + b, 0) / values.length,
    };
  };

  const ingestValues = results.map((r) => r.timings.ingest);
  const nluValues = results.map((r) => r.timings.nlu);
  const actionValues = results.map((r) => r.timings.action);
  const ttsValues = results.map((r) => r.timings.tts);
  const totalValues = results.map((r) => r.timings.total);
  const ttfbValues = results
    .map((r) => r.timings.ttfb)
    .filter((ttfb): ttfb is number => ttfb !== undefined);

  const metrics: StageMetrics = {
    ingest: calculatePercentiles(ingestValues),
    nlu: calculatePercentiles(nluValues),
    action: calculatePercentiles(actionValues),
    tts: calculatePercentiles(ttsValues),
    total: calculatePercentiles(totalValues),
  };

  if (ttfbValues.length > 0) {
    metrics.ttfb = calculatePercentiles(ttfbValues);
  }

  return metrics;
}

const SAMPLE_TEXTS = [
  'Turn on the lights',
  'Set the thermostat to 72 degrees',
  'Lock the front door',
  'Play some music',
  'What is the weather today?',
  'Turn off the bedroom lights',
  'Unlock the back door',
  'Set temperature to 68',
];

export default function Home() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<ProcessResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<StageMetrics | null>(null);
  const [intents, setIntents] = useState<IntentConfig[]>([]);
  const [results, setResults] = useState<RequestResult[]>([]);
  const [showIntentForm, setShowIntentForm] = useState(false);
  const [editingIntent, setEditingIntent] = useState<IntentConfig | null>(null);
  const [intentForm, setIntentForm] = useState<IntentConfig>({
    name: '',
    description: '',
    examples: [],
  });
  const [intentExample, setIntentExample] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    setLoading(true);
    setError(null);
    setResponse(null);
    setAudioUrl(null);

    try {
      const res = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      if (!res.ok) {
        // Try to parse error as JSON, fallback to text
        try {
          const data = await res.json();
          throw new Error(data.error || 'Failed to process request');
        } catch {
          throw new Error('Failed to process request');
        }
      }

      // Extract metadata from headers
      const intentHeader = res.headers.get('X-Intent');
      const actionResultHeader = res.headers.get('X-Action-Result');
      const timingsHeader = res.headers.get('X-Timings');

      if (!intentHeader || !actionResultHeader || !timingsHeader) {
        throw new Error('Missing response headers');
      }

      const timings = JSON.parse(timingsHeader);
      const intent = { intent: intentHeader, response: actionResultHeader };

      // Create response object
      const data: ProcessResponse = {
        audio: '', // Not used for streaming
        intent,
        actionResult: actionResultHeader,
        timings,
      };
      setResponse(data);

      // Handle streaming audio
      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('Failed to get stream reader');
      }

      const chunks: Uint8Array[] = [];
      const streamStart = Date.now();
      let firstByteReceived = false;

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        // Track TTFB on first chunk
        if (!firstByteReceived && value) {
          firstByteReceived = true;
          const ttfb = (Date.now() - streamStart) / 1000;
          // Update timings with client-side TTFB if not already set
          if (!data.timings.ttfb) {
            data.timings.ttfb = ttfb;
          }
          setResponse({ ...data });
        }

        chunks.push(value);
      }

      // Create audio blob from streamed chunks
      const audioBlob = new Blob(chunks as BlobPart[], { type: 'audio/wav' });
      const url = URL.createObjectURL(audioBlob);
      setAudioUrl(url);

      // Save result to localStorage
      const result: RequestResult = {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        text,
        intent: intentHeader,
        response: actionResultHeader,
        timings: data.timings,
        audioUrl: url,
      };
      storage.saveResult(result);
      
      // Update local results and metrics
      const updatedResults = [result, ...results];
      setResults(updatedResults);
      
      // Recalculate metrics from all results (including the new one)
      const allResults = storage.getResults();
      const calculatedMetrics = calculateMetricsFromResults(allResults);
      if (calculatedMetrics) {
        setMetrics(calculatedMetrics);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const loadMetrics = () => {
    // Always calculate metrics from localStorage results
    const localResults = storage.getResults();
    if (localResults.length > 0) {
      const calculatedMetrics = calculateMetricsFromResults(localResults);
      if (calculatedMetrics) {
        setMetrics(calculatedMetrics);
      }
    } else {
      setMetrics(null);
    }
  };

  const formatMs = (seconds: number) => {
    return `${(seconds * 1000).toFixed(0)}ms`;
  };

  const loadIntents = async () => {
    try {
      const res = await fetch('/api/intents');
      if (res.ok) {
        const data = await res.json();
        setIntents(data.intents);
        storage.saveIntents(data.intents);
      }
    } catch (err) {
      console.error('Failed to load intents:', err);
      // Fallback to localStorage
      const localIntents = storage.getIntents();
      if (localIntents.length > 0) {
        setIntents(localIntents);
      }
    }
  };

  const handleAddIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intentForm.name.trim() || !intentForm.description.trim()) {
      setError('Intent name and description are required');
      return;
    }

    try {
      const res = await fetch('/api/intents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(intentForm),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to add intent');
      }

      const data = await res.json();
      setIntents(data.intents);
      storage.saveIntents(data.intents);
      setIntentForm({ name: '', description: '', examples: [] });
      setIntentExample('');
      setShowIntentForm(false);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add intent');
    }
  };

  const handleUpdateIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIntent || !intentForm.name.trim() || !intentForm.description.trim()) {
      setError('Intent name and description are required');
      return;
    }

    try {
      const res = await fetch('/api/intents', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editingIntent.name, intent: intentForm }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update intent');
      }

      const data = await res.json();
      setIntents(data.intents);
      storage.saveIntents(data.intents);
      setEditingIntent(null);
      setIntentForm({ name: '', description: '', examples: [] });
      setIntentExample('');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update intent');
    }
  };

  const handleDeleteIntent = async (name: string) => {
    if (!confirm(`Are you sure you want to delete intent "${name}"?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/intents?name=${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete intent');
      }

      const data = await res.json();
      setIntents(data.intents);
      storage.saveIntents(data.intents);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete intent');
    }
  };

  const startEditIntent = (intent: IntentConfig) => {
    setEditingIntent(intent);
    setIntentForm({ ...intent });
    setIntentExample('');
    setShowIntentForm(true);
  };

  const cancelEdit = () => {
    setEditingIntent(null);
    setIntentForm({ name: '', description: '', examples: [] });
    setIntentExample('');
    setShowIntentForm(false);
  };

  const addExample = () => {
    if (intentExample.trim()) {
      setIntentForm({
        ...intentForm,
        examples: [...intentForm.examples, intentExample.trim()],
      });
      setIntentExample('');
    }
  };

  const removeExample = (index: number) => {
    setIntentForm({
      ...intentForm,
      examples: intentForm.examples.filter((_, i) => i !== index),
    });
  };

  useEffect(() => {
    // Load from localStorage first
    const localResults = storage.getResults();
    const localIntents = storage.getIntents();
    
    if (localResults.length > 0) {
      setResults(localResults);
    }
    
    if (localIntents.length > 0) {
      setIntents(localIntents);
    }
    
    // Calculate metrics from localStorage
    loadMetrics();
    
    // Then load from server (for intents)
    loadIntents();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">
          Voice AI Intent Classification PoC
        </h1>
        <p className="text-gray-600 mb-8">
          Enter transcribed text to classify intent, execute action, and generate speech
        </p>

        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <form onSubmit={handleSubmit} className="mb-4">
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Enter transcribed text (e.g., 'Turn on the lights')"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !text.trim()}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Processing...' : 'Process'}
              </button>
            </div>

            <div className="text-sm text-gray-600 mb-2">Sample texts:</div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_TEXTS.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setText(sample)}
                  className="px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
                  disabled={loading}
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          {response && (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-50 rounded-lg">
                <div className="font-semibold text-indigo-900 mb-2">Intent Result:</div>
                <div className="text-sm">
                  <div><strong>Intent:</strong> {response.intent.intent}</div>
                  {response.intent.confidence && (
                    <div className="mt-1">
                      <strong>Confidence:</strong> {(response.intent.confidence * 100).toFixed(1)}%
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 bg-green-50 rounded-lg">
                <div className="font-semibold text-green-900 mb-2">Action Result:</div>
                <div className="text-sm text-green-800">{response.actionResult}</div>
              </div>

              {audioUrl && (
                <div className="p-4 bg-purple-50 rounded-lg">
                  <div className="font-semibold text-purple-900 mb-2">Audio Response:</div>
                  <audio controls src={audioUrl} className="w-full" />
                </div>
              )}

              <div className="p-4 bg-yellow-50 rounded-lg">
                <div className="font-semibold text-yellow-900 mb-2">Latency Timings:</div>
                <div className="text-sm space-y-1">
                  <div>Ingest: {formatMs(response.timings.ingest)}</div>
                  <div>NLU: {formatMs(response.timings.nlu)}</div>
                  <div>Action: {formatMs(response.timings.action)}</div>
                  <div>TTS: {formatMs(response.timings.tts)}</div>
                  {response.timings.ttfb && (
                    <div className="text-indigo-700">
                      TTFB (Time to First Byte): {formatMs(response.timings.ttfb)}
                    </div>
                  )}
                  <div className="font-semibold pt-1 border-t border-yellow-200">
                    Total: {formatMs(response.timings.total)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-gray-900">
              Latency Metrics (p50/p95) - {results.length} {results.length === 1 ? 'request' : 'requests'}
            </h2>
            <button
              onClick={loadMetrics}
              className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md"
            >
              Refresh
            </button>
          </div>

          {metrics ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2">Stage</th>
                    <th className="text-right p-2">p50</th>
                    <th className="text-right p-2">p95</th>
                    <th className="text-right p-2">Mean</th>
                    <th className="text-right p-2">Min</th>
                    <th className="text-right p-2">Max</th>
                  </tr>
                </thead>
                <tbody>
                  {(['ingest', 'nlu', 'action', 'tts', ...(metrics.ttfb ? ['ttfb' as const] : []), 'total'] as const).map((stage) => {
                    const stageMetrics = metrics[stage];
                    if (!stageMetrics) return null;
                    return (
                      <tr key={stage} className="border-b hover:bg-gray-50">
                        <td className="p-2 font-medium capitalize">{stage === 'ttfb' ? 'TTFB' : stage}</td>
                        <td className="text-right p-2">{formatMs(stageMetrics.p50)}</td>
                        <td className="text-right p-2">{formatMs(stageMetrics.p95)}</td>
                        <td className="text-right p-2">{formatMs(stageMetrics.mean)}</td>
                        <td className="text-right p-2">{formatMs(stageMetrics.min)}</td>
                        <td className="text-right p-2">{formatMs(stageMetrics.max)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              No metrics yet. Process some requests to see latency statistics.
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-gray-900">Request History</h2>
            <div className="flex gap-2">
              <span className="text-sm text-gray-600">
                {results.length} {results.length === 1 ? 'request' : 'requests'}
              </span>
              <button
                onClick={() => {
                  if (confirm('Clear all request history?')) {
                    localStorage.removeItem(STORAGE_KEYS.RESULTS);
                    setResults([]);
                    setMetrics(null);
                  }
                }}
                className="px-4 py-2 text-sm bg-red-100 text-red-700 rounded-md hover:bg-red-200"
              >
                Clear
              </button>
            </div>
          </div>

          {results.length > 0 ? (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {results.map((result) => (
                <div
                  key={result.id}
                  className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-gray-900">{result.intent}</span>
                        <span className="text-xs text-gray-500">
                          {new Date(result.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 mb-1">
                        <strong>Input:</strong> {result.text}
                      </p>
                      <p className="text-sm text-gray-600 mb-2">
                        <strong>Response:</strong> {result.response}
                      </p>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded">
                          NLU: {formatMs(result.timings.nlu)}
                        </span>
                        <span className="px-2 py-1 bg-green-100 text-green-800 rounded">
                          TTS: {formatMs(result.timings.tts)}
                        </span>
                        {result.timings.ttfb && (
                          <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded">
                            TTFB: {formatMs(result.timings.ttfb)}
                          </span>
                        )}
                        <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded font-semibold">
                          Total: {formatMs(result.timings.total)}
                        </span>
                      </div>
                    </div>
                    {result.audioUrl && (
                      <div className="ml-4">
                        <audio controls src={result.audioUrl} className="h-8" />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              No requests yet. Process some text to see history.
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-gray-900">Manage Intents</h2>
            <div className="flex gap-2">
              <button
                onClick={loadIntents}
                className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                Refresh
              </button>
              {!showIntentForm && (
                <button
                  onClick={() => {
                    setShowIntentForm(true);
                    setEditingIntent(null);
                    setIntentForm({ name: '', description: '', examples: [] });
                  }}
                  className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                >
                  Add Intent
                </button>
              )}
            </div>
          </div>

          {showIntentForm && (
            <div className="mb-6 p-4 bg-gray-50 rounded-lg">
              <h3 className="font-semibold mb-3">
                {editingIntent ? 'Edit Intent' : 'Add New Intent'}
              </h3>
              <form onSubmit={editingIntent ? handleUpdateIntent : handleAddIntent}>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Intent Name</label>
                    <input
                      type="text"
                      value={intentForm.name}
                      onChange={(e) =>
                        setIntentForm({ ...intentForm, name: e.target.value })
                      }
                      placeholder="e.g., turn_on_lights"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md"
                      disabled={!!editingIntent}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Use snake_case (e.g., turn_on_lights)
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Description</label>
                    <input
                      type="text"
                      value={intentForm.description}
                      onChange={(e) =>
                        setIntentForm({ ...intentForm, description: e.target.value })
                      }
                      placeholder="e.g., Turn on lights"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Examples</label>
                    <div className="flex gap-2 mb-2">
                      <input
                        type="text"
                        value={intentExample}
                        onChange={(e) => setIntentExample(e.target.value)}
                        onKeyPress={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addExample();
                          }
                        }}
                        placeholder="Add example phrase"
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={addExample}
                        className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-md"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {intentForm.examples.map((example, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-100 text-indigo-800 rounded-md text-sm"
                        >
                          {example}
                          <button
                            type="button"
                            onClick={() => removeExample(idx)}
                            className="text-indigo-600 hover:text-indigo-800"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                    >
                      {editingIntent ? 'Update Intent' : 'Add Intent'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-md"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          <div className="space-y-2">
            {intents.map((intent) => (
              <div
                key={intent.name}
                className="flex items-start justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-gray-900">{intent.name}</span>
                    {intent.name === 'invalid_intent' && (
                      <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-600 rounded">
                        Reserved
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{intent.description}</p>
                  {intent.examples.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {intent.examples.map((example, idx) => (
                        <span
                          key={idx}
                          className="text-xs px-2 py-0.5 bg-blue-100 text-blue-800 rounded"
                        >
                          {example}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {intent.name !== 'invalid_intent' && (
                  <div className="flex gap-2 ml-4">
                    <button
                      onClick={() => startEditIntent(intent)}
                      className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteIntent(intent.name)}
                      className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

