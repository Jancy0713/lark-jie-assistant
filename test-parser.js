const { parseHermesJsonObject } = require('./lib/shared');

const cases = [
  {
    name: 'Normal JSON',
    input: '{"intent": "record", "reason": "test"}',
    expectedIntent: 'record'
  },
  {
    name: 'JSON with leading/trailing text',
    input: 'Thinking... \n{"intent": "record", "reason": "test"} \nDone.',
    expectedIntent: 'record'
  },
  {
    name: 'JSON inside markdown block',
    input: '```json\n{"intent": "record", "reason": "test"}\n```',
    expectedIntent: 'record'
  },
  {
    name: 'Multiple JSON blocks (pick last)',
    input: '{"thought": "intermediate"} \nFinal: {"intent": "record"}',
    expectedIntent: 'record'
  },
  {
    name: 'Noisy UI boxes (Hermes style)',
    input: '╭─ ⚕ Hermes ───────────────────────────────────────────────────────────────────╮\nThinking...\n╰──────────────────────────────────────────────────────────────────────────────╯\n{"intent": "record"}',
    expectedIntent: 'record'
  }
];

console.log('Testing parseHermesJsonObject robustness...\n');

cases.forEach(c => {
  const result = parseHermesJsonObject(c.input);
  const success = result && result.intent === c.expectedIntent;
  console.log(`[${success ? 'PASS' : 'FAIL'}] ${c.name}`);
  if (!success) {
    console.log(`  Input: ${c.input}`);
    console.log(`  Result: ${JSON.stringify(result)}`);
  }
});
