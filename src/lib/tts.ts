import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generateSpeechStream(
  text: string,
  voice: string = 'coral',
  onFirstByte?: (ttfb: number) => void
): Promise<ReadableStream<Uint8Array>> {
  const streamStart = Date.now();
  let firstByteReceived = false;

  const response = await openai.audio.speech.create({
    model: 'gpt-4o-mini-tts',
    voice: voice as 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer' | 'coral',
    input: text,
    response_format: 'wav',
  });

  // In Node.js, response.body is a Node.js Readable stream
  // Convert it to a Web ReadableStream
  const nodeStream = response.body;
  if (!nodeStream) {
    throw new Error('Response body is null');
  }

  // Convert Node.js stream to Web ReadableStream
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        // Handle Node.js stream
        if ('on' in nodeStream && typeof nodeStream.on === 'function') {
          // Node.js Readable stream
          nodeStream.on('data', (chunk: Buffer | Uint8Array) => {
            // Track TTFB on first chunk
            if (!firstByteReceived && chunk) {
              firstByteReceived = true;
              const ttfb = (Date.now() - streamStart) / 1000;
              if (onFirstByte) {
                onFirstByte(ttfb);
              }
            }

            const uint8Array = chunk instanceof Buffer ? new Uint8Array(chunk) : chunk;
            controller.enqueue(uint8Array);
          });

          nodeStream.on('end', () => {
            controller.close();
          });

          nodeStream.on('error', (error: Error) => {
            controller.error(error);
          });
        } else if ('getReader' in nodeStream && typeof nodeStream.getReader === 'function') {
          // Web ReadableStream
          const reader = nodeStream.getReader();
          while (true) {
            const { done, value } = await reader.read();
            
            if (done) {
              controller.close();
              break;
            }

            // Track TTFB on first chunk
            if (!firstByteReceived && value) {
              firstByteReceived = true;
              const ttfb = (Date.now() - streamStart) / 1000;
              if (onFirstByte) {
                onFirstByte(ttfb);
              }
            }

            controller.enqueue(value);
          }
        } else {
          throw new Error('Unsupported stream type');
        }
      } catch (error) {
        controller.error(error);
      }
    },
  });

  return stream;
}

// Keep non-streaming version for backward compatibility
export async function generateSpeech(text: string, voice: string = 'alloy'): Promise<Buffer> {
  const response = await openai.audio.speech.create({
    model: 'tts-1',
    voice: voice as 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer',
    input: text,
  });

  const buffer = Buffer.from(await response.arrayBuffer());
  return buffer;
}

