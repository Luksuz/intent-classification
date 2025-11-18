import fs from 'fs/promises';
import path from 'path';

// On Vercel/serverless, filesystem is read-only except /tmp
// Use /tmp for serverless, or data/ for local development
const isVercel = process.env.VERCEL === '1' || process.env.VERCEL_ENV;
const INTENTS_FILE = isVercel
  ? path.join('/tmp', 'intents.json')
  : path.join(process.cwd(), 'data', 'intents.json');

export interface IntentConfig {
  name: string;
  description: string;
  examples: string[];
}

const DEFAULT_INTENTS: IntentConfig[] = [
  {
    name: 'turn_on_lights',
    description: 'Turn on lights',
    examples: ['Turn on the lights', 'Turn on bedroom lights', 'Lights on'],
  },
  {
    name: 'turn_off_lights',
    description: 'Turn off lights',
    examples: ['Turn off the lights', 'Turn off bedroom lights', 'Lights off'],
  },
  {
    name: 'set_thermostat',
    description: 'Set thermostat temperature',
    examples: ['Set thermostat to 72', 'Set temperature to 68 degrees'],
  },
  {
    name: 'lock_door',
    description: 'Lock a door',
    examples: ['Lock the front door', 'Lock all doors'],
  },
  {
    name: 'unlock_door',
    description: 'Unlock a door',
    examples: ['Unlock the front door', 'Unlock all doors'],
  },
  {
    name: 'play_music',
    description: 'Play music',
    examples: ['Play some music', 'Play jazz music', 'Play a song'],
  },
  {
    name: 'get_weather',
    description: 'Get weather information',
    examples: ['What is the weather?', 'Weather forecast', 'How is the weather today?'],
  },
];

async function ensureDataDir() {
  if (isVercel) {
    // On Vercel, /tmp already exists, no need to create
    return;
  }
  const dataDir = path.dirname(INTENTS_FILE);
  try {
    await fs.mkdir(dataDir, { recursive: true });
  } catch (error) {
    // Directory might already exist or we're on read-only filesystem
  }
}

export async function getIntents(): Promise<IntentConfig[]> {
  try {
    await ensureDataDir();
    const content = await fs.readFile(INTENTS_FILE, 'utf-8');
    const intents = JSON.parse(content);
    // Always ensure invalid_intent exists
    const hasInvalidIntent = intents.some((i: IntentConfig) => i.name === 'invalid_intent');
    if (!hasInvalidIntent) {
      intents.push({
        name: 'invalid_intent',
        description: 'Invalid or unrecognized intent',
        examples: [],
      });
    }
    return intents;
  } catch (error) {
    // File doesn't exist or can't be read, return defaults
    const intents = [...DEFAULT_INTENTS, {
      name: 'invalid_intent',
      description: 'Invalid or unrecognized intent',
      examples: [],
    }];
    // Only try to save if not on Vercel (where writes might fail)
    if (!isVercel) {
      try {
        await saveIntents(intents);
      } catch (saveError) {
        // Ignore save errors, just return defaults
      }
    }
    return intents;
  }
}

export async function saveIntents(intents: IntentConfig[]): Promise<void> {
  // On Vercel/serverless, writes are ephemeral (in /tmp) and won't persist
  // This is fine since the client uses localStorage for persistence
  try {
    await ensureDataDir();
    // Always ensure invalid_intent exists
    const hasInvalidIntent = intents.some((i) => i.name === 'invalid_intent');
    if (!hasInvalidIntent) {
      intents.push({
        name: 'invalid_intent',
        description: 'Invalid or unrecognized intent',
        examples: [],
      });
    }
    await fs.writeFile(INTENTS_FILE, JSON.stringify(intents, null, 2), 'utf-8');
  } catch (error) {
    // On serverless, file writes might fail - that's okay, client uses localStorage
    // Log but don't throw - the client will handle persistence
    if (!isVercel) {
      throw error; // Only throw on non-serverless if there's a real error
    }
  }
}

export async function addIntent(intent: IntentConfig): Promise<void> {
  const intents = await getIntents();
  // Don't allow adding invalid_intent manually
  if (intent.name === 'invalid_intent') {
    throw new Error('invalid_intent is reserved and cannot be added manually');
  }
  // Check if intent already exists
  const exists = intents.some((i) => i.name === intent.name);
  if (exists) {
    throw new Error(`Intent "${intent.name}" already exists`);
  }
  intents.push(intent);
  await saveIntents(intents);
}

export async function updateIntent(name: string, intent: IntentConfig): Promise<void> {
  const intents = await getIntents();
  // Don't allow modifying invalid_intent
  if (name === 'invalid_intent' || intent.name === 'invalid_intent') {
    throw new Error('invalid_intent is reserved and cannot be modified');
  }
  const index = intents.findIndex((i) => i.name === name);
  if (index === -1) {
    throw new Error(`Intent "${name}" not found`);
  }
  intents[index] = intent;
  await saveIntents(intents);
}

export async function deleteIntent(name: string): Promise<void> {
  if (name === 'invalid_intent') {
    throw new Error('invalid_intent is reserved and cannot be deleted');
  }
  const intents = await getIntents();
  const filtered = intents.filter((i) => i.name !== name);
  await saveIntents(filtered);
}

