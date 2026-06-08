const { createBabyParser } = require('../apps/baby/parser.js');
const { 
  parseHermesJsonObject, 
  normalizeHermesCLIOutput,
  buildTitleFromText,
  normalizeStringArray,
  normalizeNullableNumber,
  normalizeObjectArray,
  extractMlValue,
  extractNullableDecimal,
  extractCountValue,
  extractKeywordMatches,
  extractFirstKeywordMatch,
} = require('../lib/shared');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const deps = {
  config: { hermes: { babyRecordAiEnabled: true, enabled: true } },
  runHermesPrompt: async (prompt) => {
    const { stdout, stderr } = await execFileAsync('hermes', [
      '-p', 'baby-tracker-test',
      'chat', '-q', prompt, '-Q', 
      '-m', 'qwen/qwen3.5-9b'
    ], { timeout: 30000 });
    const out = normalizeHermesCLIOutput([stdout, stderr].join('\n'));
    // console.log('[LLM OUT]', out);
    return out;
  },
  parseHermesJsonObject,
  buildTitleFromText,
  normalizeStringArray,
  normalizeNullableNumber,
  normalizeObjectArray,
  extractMlValue,
  extractNullableDecimal,
  extractCountValue,
  extractKeywordMatches,
  extractFirstKeywordMatch,
};

const parser = createBabyParser(deps);

async function run() {
  const input = "早上 11:30 喂了180ml 奶，发现他拉了一次偏稀发绿，没别的事";
  console.log('测试输入:', input);
  console.log('--- 开始纯解析流 (Bypass Router) ---');
  const start = Date.now();
  const res = await parser.parseBabyRecordContent(input);
  const end = Date.now();
  
  console.log(`耗时: ${end - start}ms`);
  console.log('--- 提取出的 payload ---');
  console.log(JSON.stringify({
    feeding: res.payload.feeding,
    poop: res.payload.poop,
    summary: res.payload.summary
  }, null, 2));
}

run().catch(console.error);
