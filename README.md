# Intent TTS Proof of Concept

A Proof of Concept (PoC) for a voice AI system that classifies user intent, executes mock actions, and generates speech responses with detailed latency tracking.

## Features

- **Intent Classification**: Uses OpenAI GPT models with structured outputs to extract intent and slots
- **Mock Actions**: Simulates smart home actions (lights, thermostat, locks, music, weather)
- **Text-to-Speech**: Generates audio responses using OpenAI TTS
- **Latency Tracking**: Comprehensive timing metrics for each stage (ingest, NLU, action, TTS, total)
- **Metrics Dashboard**: Real-time p50/p95 percentile calculations displayed in the UI
- **Logging**: All requests logged to JSONL file for analysis

## Tech Stack

- **Next.js 14** (App Router)
- **TypeScript**
- **OpenAI SDK** (for NLU/intent classification with structured outputs)
- **OpenAI API** (TTS-1 for speech generation)
- **React** (Client components)

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   ```
   Then edit `.env` and add your API keys:
   ```
   OPENAI_API_KEY=sk-your-openai-key-here
   OPENAI_MODEL=gpt-4o-mini  # Optional: defaults to gpt-4o-mini
   ```
   
   **Note**: 
   - `OPENAI_API_KEY` is required for both intent classification and TTS
   - Get your OpenAI API key from [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)

3. **Run the development server**:
   ```bash
   npm run dev
   ```

4. **Open your browser**:
   Navigate to [http://localhost:3000](http://localhost:3000)

## Usage

1. Enter transcribed text in the input field (or click a sample text)
2. Click "Process" to run the pipeline
3. View the intent classification, action result, and generated audio
4. Check latency timings for the current request
5. View aggregated metrics (p50/p95) in the metrics table below

## Supported Intents

- `turn_on_lights` - Turn on lights (supports device slot)
- `turn_off_lights` - Turn off lights (supports device slot)
- `set_thermostat` - Set thermostat temperature (supports temperature/temp slot)
- `lock_door` - Lock a door (supports door slot)
- `unlock_door` - Unlock a door (supports door slot)
- `play_music` - Play music (supports song/artist slots)
- `get_weather` - Get weather information (supports location slot)

## Latency Metrics

The system tracks latency at each stage:

- **Ingest**: Time to receive and parse the request
- **NLU**: Intent classification and slot extraction
- **Action**: Mock action execution
- **TTS**: Text-to-speech generation
- **Total**: End-to-end latency

Metrics are calculated as:
- **p50**: Median latency (50th percentile)
- **p95**: 95th percentile latency (captures outliers)
- **Mean**: Average latency
- **Min/Max**: Minimum and maximum observed latencies

## Logs

Latency logs are stored in `logs/latency.jsonl` (JSON Lines format). Each line contains:
- Timestamp
- Input text
- Intent detected
- Timing metrics for all stages

## API Endpoints

### POST `/api/process`
Process a text input and return intent, action result, audio, and timings.

**Request**:
```json
{
  "text": "Turn on the lights"
}
```

**Response**:
```json
{
  "audio": "base64-encoded-audio",
  "intent": {
    "intent": "turn_on_lights",
    "slots": {},
    "confidence": 0.95
  },
  "actionResult": "Turning on the lights... Lights are now on.",
  "timings": {
    "ingest": 0.001,
    "nlu": 0.450,
    "action": 0.0001,
    "tts": 0.520,
    "total": 0.971
  }
}
```

### GET `/api/metrics`
Get aggregated latency metrics from all logged requests.

**Response**:
```json
{
  "totalRequests": 10,
  "metrics": {
    "ingest": { "p50": 0.001, "p95": 0.002, ... },
    "nlu": { "p50": 0.450, "p95": 0.680, ... },
    ...
  },
  "recentLogs": [...]
}
```

## Project Structure

```
intent-tts/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── process/route.ts    # Main processing endpoint
│   │   │   └── metrics/route.ts    # Metrics endpoint
│   │   ├── page.tsx                # Main UI
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── lib/
│   │   ├── nlu.ts                  # Intent classification
│   │   ├── actions.ts              # Mock action handlers
│   │   ├── tts.ts                  # Text-to-speech
│   │   └── metrics.ts              # Metrics calculation
│   └── types/
│       └── index.ts                # TypeScript types
├── logs/                           # Generated latency logs
├── package.json
├── tsconfig.json
└── README.md
```

## Testing

Run multiple requests with different intents to build up metrics. The system will automatically calculate p50/p95 percentiles as you make requests.

Sample test cases:
- "Turn on the lights"
- "Set the thermostat to 72 degrees"
- "Lock the front door"
- "Play some music"
- "What is the weather today?"

## Notes

- This is a Proof of Concept - not production-ready
- Uses OpenAI API which requires an API key and incurs costs
- Audio is generated on-demand and returned as base64
- Logs are stored locally in JSONL format
- Metrics are calculated from all historical logs

## License

MIT

