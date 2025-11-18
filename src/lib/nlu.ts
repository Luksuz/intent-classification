import OpenAI from 'openai';
import { IntentResult } from '@/types';
import { getIntents } from './intents';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

function createIntentSchema(availableIntents: string[]) {
  return {
    type: 'object',
    properties: {
      intent: {
        type: 'string',
        enum: availableIntents,
        description: `The detected intent. Must be one of: ${availableIntents.join(', ')}`,
      },
      response: {
        type: 'string',
        description: 'A natural language response sentence confirming the action based on the classified intent. For example, if intent is "turn_on_lights", response could be "Turning on the lights... Lights are now on."',
      },
    },
    required: ['intent', 'response'],
    additionalProperties: false,
  } as const;
}

export async function classifyIntent(text: string): Promise<IntentResult> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not set');
  }

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  
  // Get available intents (always includes invalid_intent)
  const intentConfigs = await getIntents();
  const intentNames = intentConfigs.map((i) => i.name);
  
  // Build intent descriptions for the prompt, including examples
  const intentDescriptions = intentConfigs
    .map((i) => {
      const examplesText = i.examples && i.examples.length > 0
        ? ` (examples: ${i.examples.join(', ')})`
        : '';
      return `- ${i.name}: ${i.description}${examplesText}`;
    })
    .join('\n');

  const INTENT_SCHEMA = createIntentSchema(intentNames);

  const completion = await openai.beta.chat.completions.parse({
    model,
    messages: [
      {
        role: 'system',
        content: `You are an NLU system that classifies user intent from commands and generates appropriate response sentences.

Available intents:
${intentDescriptions}

When classifying intents:
- Match user input to intents based on semantic similarity, not exact word matching
- Consider variations, synonyms, and related phrases (e.g., "call wife" should match "call my wife" intent)
- Use the examples provided for each intent as guidance for what variations are acceptable
- If the user's input is semantically similar to an intent (even with different wording), classify it as that intent
- Only use "invalid_intent" if the input truly doesn't match any available intent

If the user's input doesn't match any of the available intents, use "invalid_intent" with a response like "I'm sorry, I don't understand that command. Please try again with a different phrase."

For each classified intent, generate a natural, conversational response sentence that confirms the action. For example:
- turn_on_lights → "Turning on the lights... Lights are now on."
- set_thermostat → "Setting thermostat to 72 degrees Fahrenheit. Temperature adjusted."
- call_my_wife → "Calling your wife... Connecting now."
- invalid_intent → "I'm sorry, I don't understand that command. Please try again."

The response should be a complete sentence suitable for text-to-speech playback.`,
      },
      {
        role: 'user',
        content: text,
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'intent_result',
        strict: true,
        schema: INTENT_SCHEMA,
      },
    },
  });

  const parsed = completion.choices[0].message.parsed;
  if (!parsed) {
    throw new Error('Failed to parse intent from OpenAI response');
  }

  const result = parsed as unknown as IntentResult;
  if (!result.intent || !result.response) {
    throw new Error('Invalid intent structure in OpenAI response - missing intent or response');
  }

  // Validate that the returned intent is in our list
  if (!intentNames.includes(result.intent)) {
    // If AI returns an invalid intent, default to invalid_intent
    return {
      intent: 'invalid_intent',
      response: result.response || "I'm sorry, I don't understand that command. Please try again with a different phrase.",
      confidence: result.confidence,
    };
  }

  return {
    intent: result.intent,
    response: result.response,
    confidence: result.confidence,
  };
}

