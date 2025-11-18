# Test Cases

Use these test cases to validate the intent classification and measure latency:

## Basic Intents

1. **Turn on lights**
   - Input: "Turn on the lights"
   - Expected Intent: `turn_on_lights`
   - Expected Slots: `{}`

2. **Turn off lights with device**
   - Input: "Turn off the bedroom lights"
   - Expected Intent: `turn_off_lights`
   - Expected Slots: `{"device": "bedroom"}`

3. **Set thermostat**
   - Input: "Set the thermostat to 72 degrees"
   - Expected Intent: `set_thermostat`
   - Expected Slots: `{"temperature": "72"}`

4. **Lock door**
   - Input: "Lock the front door"
   - Expected Intent: `lock_door`
   - Expected Slots: `{"door": "front door"}`

5. **Unlock door**
   - Input: "Unlock the back door"
   - Expected Intent: `unlock_door`
   - Expected Slots: `{"door": "back door"}`

6. **Play music**
   - Input: "Play some music"
   - Expected Intent: `play_music`
   - Expected Slots: `{}`

7. **Get weather**
   - Input: "What is the weather today?"
   - Expected Intent: `get_weather`
   - Expected Slots: `{}`

## Variant Phrases

8. "Set temperature to 68"
9. "Turn on lights in the living room"
10. "Lock all doors"
11. "Play jazz music"
12. "What's the weather in New York?"

## Testing Latency

Run each test case multiple times to build up metrics:
- Process each test case 5-10 times
- Check p50/p95 metrics in the dashboard
- Verify that p95 is reasonable (< 2 seconds total is good for PoC)

## Expected Latency Ranges

Based on OpenAI API performance:
- **NLU**: 200-800ms (p50: ~400ms, p95: ~800ms)
- **Action**: < 1ms (mock, very fast)
- **TTS**: 300-1000ms (p50: ~500ms, p95: ~1000ms)
- **Total**: 500-1800ms (p50: ~900ms, p95: ~1800ms)

Note: Actual latencies depend on API load and network conditions.


