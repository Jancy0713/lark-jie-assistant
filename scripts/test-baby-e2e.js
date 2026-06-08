#!/usr/bin/env node

/**
 * 🍼 宝宝记录 端到端测试系统
 *
 * 绕过飞书层，直接模拟文本消息，调用真实 AI (Hermes + GLM-4) 完成：
 *   Router → Parser → 入库 → 日聚合
 *
 * 用法：
 *   node scripts/test-baby-e2e.js              # 单轮测试
 *   node scripts/test-baby-e2e.js --rounds 3   # 多轮偏移测试
 *   node scripts/test-baby-e2e.js --only routing   # 只跑某个分类
 *   node scripts/test-baby-e2e.js --case 1         # 只跑第N个用例
 *   node scripts/test-baby-e2e.js --no-ai          # 跳过需要AI的用例
 */

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs');
const { TEST_CASES } = require('./test-baby-cases');

const execFileAsync = promisify(execFile);

// ─── 终端颜色 ───
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgGreen: '\x1b[42m',
  bgRed: '\x1b[41m',
  bgYellow: '\x1b[43m',
};

const PASS = `${C.bgGreen}${C.white} PASS ${C.reset}`;
const FAIL = `${C.bgRed}${C.white} FAIL ${C.reset}`;
const SKIP = `${C.bgYellow}${C.white} SKIP ${C.reset}`;
const WARN = `${C.yellow}⚠${C.reset}`;

// ─── 加载环境变量 ───
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

// ─── 解析命令行参数 ───
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { rounds: 1, only: null, caseIndex: null, noAI: false, verbose: false };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--rounds' && args[i + 1]) {
      opts.rounds = Math.max(1, Number(args[i + 1]) || 1);
      i++;
    } else if (args[i] === '--only' && args[i + 1]) {
      opts.only = args[i + 1];
      i++;
    } else if (args[i] === '--case' && args[i + 1]) {
      opts.caseIndex = Number(args[i + 1]) - 1;
      i++;
    } else if (args[i] === '--no-ai') {
      opts.noAI = true;
    } else if (args[i] === '--verbose' || args[i] === '-v') {
      opts.verbose = true;
    }
  }

  return opts;
}

// ─── 创建测试 Harness ───
function createTestHarness() {
  // 加载环境变量
  const projectRoot = path.resolve(__dirname, '..');
  loadEnvFile(path.join(projectRoot, '.env.local'));
  loadEnvFile(path.join(projectRoot, 'apps', 'baby', '.env.local'));

  // 确保必要的环境变量
  process.env.BOT_MODE = 'baby';
  process.env.FEISHU_APP_ID = process.env.FEISHU_APP_ID || 'test-app-id';
  process.env.FEISHU_APP_SECRET = process.env.FEISHU_APP_SECRET || 'test-secret';

  // 加载真实模块
  const {
    buildTitleFromText,
    createRecordId,
    getCurrentTimeParts,
    parseHermesJsonObject,
    normalizeStringArray,
    normalizeNullableNumber,
    normalizeObjectArray,
    mergeUniqueStrings,
    mergeObjectEntries,
    extractMlValue,
    extractNullableDecimal,
    extractCountValue,
    extractKeywordMatches,
    extractFirstKeywordMatch,
    normalizeHermesCLIOutput,
    shiftDateKey,
  } = require('../lib/shared');

  const {
    appendBabyEvent,
    listBabyEvents,
    updateBabyEvents,
    listBabyDailyRecords,
    upsertBabyDailyRecord,
    getBabyProfile,
    upsertBabyProfile,
    clearBabyDataByChatId,
  } = require('../lib/storage');

  const config = {
    bot: { mode: 'baby' },
    hermes: {
      profile: process.env.HERMES_PROFILE || '',
      model: process.env.HERMES_MODEL || '',
      provider: process.env.HERMES_PROVIDER || '',
      timeoutMs: Number(process.env.HERMES_TIMEOUT_MS || 30000),
      enabled: !/^false$/i.test(String(process.env.HERMES_ENABLED || 'true')),
      babyRecordAiEnabled: !/^false$/i.test(
        String(process.env.BABY_RECORD_AI_ENABLED || 'false')
      ),
    },
    assistant: {
      timezone: process.env.ASSISTANT_TIMEZONE || 'Asia/Shanghai',
    },
  };

  // 追踪使用量
  const usageStats = {
    apiCalls: 0,
    totalTimeMs: 0,
    totalInputChars: 0,
    totalOutputChars: 0,
  };

  // 真实的 Hermes CLI 调用
  async function runHermesPrompt(prompt) {
    const args = [];
    if (config.hermes.profile) {
      args.push('-p', config.hermes.profile);
    }
    args.push('chat', '-q', prompt, '-Q');
    if (config.hermes.model) {
      args.push('-m', config.hermes.model);
    }
    if (config.hermes.provider && config.hermes.provider !== 'custom') {
      args.push('--provider', config.hermes.provider);
    }

    usageStats.apiCalls++;
    const startTime = Date.now();

    const { stdout, stderr } = await execFileAsync('hermes', args, {
      timeout: config.hermes.timeoutMs,
      maxBuffer: 1024 * 1024,
    });

    const elapsed = Date.now() - startTime;
    usageStats.totalTimeMs += elapsed;
    usageStats.totalInputChars += prompt.length;

    const mergedOutput = [stdout, stderr].filter(Boolean).join('\n').trim();
    if (mergedOutput) {
      console.log(`  [Hermes] raw output: ${mergedOutput.slice(0, 200).replace(/\n/g, ' ')}${mergedOutput.length > 200 ? '...' : ''}`);
    } else {
      throw new Error('Hermes CLI returned empty output');
    }
    const finalOut = normalizeHermesCLIOutput(mergedOutput);
    usageStats.totalOutputChars += finalOut.length;

    return finalOut;
  }

  // 创建一个 "坏掉的" runHermesPrompt 用于容灾测试
  async function brokenHermesPrompt() {
    throw new Error('[Test] Simulated Hermes failure');
  }

  // 创建 Service
  const { createBabyService } = require('../apps/baby/service');
  const { createBabyModule } = require('../apps/baby/module');

  function buildServiceAndModule(hermesPromptFn) {
    const babyService = createBabyService({
      config,
      runHermesPrompt: hermesPromptFn,
      parseHermesJsonObject,
      buildTitleFromText,
      createRecordId,
      getCurrentTimeParts,
      normalizeStringArray,
      normalizeNullableNumber,
      normalizeObjectArray,
      mergeUniqueStrings,
      mergeObjectEntries,
      extractMlValue,
      extractNullableDecimal,
      extractCountValue,
      extractKeywordMatches,
      extractFirstKeywordMatch,
      shiftDateKey,
      appendBabyEvent,
      listBabyEvents,
      updateBabyEvents,
      listBabyDailyRecords,
      upsertBabyDailyRecord,
      getBabyProfile,
      upsertBabyProfile,
    });

    const babyModule = createBabyModule({
      config,
      getCurrentTimeParts,
      getBabySystemStatusReply: babyService.getBabySystemStatusReply,
      hasBabyProfile: babyService.hasBabyProfile,
      routeBabyMessage: babyService.routeBabyMessage,
      executeBabyTool: babyService.executeBabyTool,
    });

    return { babyService, babyModule };
  }

  return {
    config,
    buildServiceAndModule,
    runHermesPrompt,
    brokenHermesPrompt,
    getCurrentTimeParts,
    getBabyProfile,
    upsertBabyProfile,
    listBabyEvents,
    listBabyDailyRecords,
    clearBabyDataByChatId,
    usageStats,
  };
}

// ─── 确保测试用宝宝档案存在 ───
function ensureTestProfile(harness) {
  const testChatId = 'test-e2e-chat';
  const existing = harness.getBabyProfile(testChatId);
  if (!existing) {
    harness.upsertBabyProfile(testChatId, {
      name: '测试宝宝',
      birth_date: '2025-11-01',
      gender: '女',
      gestational_age: '39+2',
      birth_weight_kg: 3.2,
      birth_height_cm: 50,
      allergy_notes: '暂无',
      medical_notes: '测试用档案',
      chat_id: testChatId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    console.log(`  ${C.green}✓${C.reset} 初始化测试宝宝档案 (chat_id: ${testChatId})`);
  } else {
    console.log(`  ${C.green}✓${C.reset} 测试宝宝档案已存在`);
  }
  return testChatId;
}

// ─── 从嵌套对象中按路径取值 ───
function getNestedValue(obj, path) {
  const keys = path.split('.');
  let current = obj;
  for (const key of keys) {
    if (current === null || current === undefined) return undefined;
    current = current[key];
  }
  return current;
}

// ─── 执行单个测试用例 ───
async function runSingleCase({ testCase, index, total, harness, testChatId, opts }) {
  const { name, category, input, expect: exp } = testCase;
  const caseLabel = `${C.cyan}[${index + 1}/${total}]${C.reset} ${C.bold}${name}${C.reset}`;

  console.log(`\n${caseLabel}`);
  console.log(`  ${C.dim}分类: ${category}${C.reset}`);
  console.log(`  ${C.dim}输入: "${input.length > 60 ? input.slice(0, 60) + '...' : input}"${C.reset}`);

  // 跳过需要 AI 但指定了 --no-ai 的用例
  if (opts.noAI && !exp.skipAI && category !== 'deterministic') {
    console.log(`  ${SKIP} 跳过 (--no-ai 模式)`);
    return { status: 'skip', name, category };
  }

  const errors = [];
  let reply = null;
  let eventsBefore = [];
  let eventsAfter = [];

  try {
    // 容灾测试：使用坏掉的 Hermes
    const isResilienceTest = category === 'resilience';
    const hermesPromptFn = isResilienceTest
      ? harness.brokenHermesPrompt
      : harness.runHermesPrompt;
    const { babyModule } = harness.buildServiceAndModule(hermesPromptFn);

    // 记录入库前的 events 数量
    eventsBefore = harness.listBabyEvents({ chatId: testChatId });

    const fakeMessage = {
      chat_id: testChatId,
      message_id: `test-msg-${Date.now()}-${index}`,
      chat_type: 'p2p',
    };

    // 执行
    const startTime = Date.now();
    reply = await babyModule.tryHandleCommand({ text: input, message: fakeMessage });
    const elapsed = Date.now() - startTime;
    console.log(`  ${C.dim}耗时: ${elapsed}ms${C.reset}`);

    if (reply === null) {
      // null 表示交给通用对话 (chat 意图)
      if (exp.intent === 'chat') {
        console.log(`  ${C.green}✓${C.reset} 返回 null → 交给通用对话 (符合 chat 意图)`);
      } else if (exp.skipAI) {
        errors.push(`期望确定性回复，但返回了 null`);
      } else {
        errors.push(`返回 null (交给通用对话)，但期望意图为 ${exp.intent}`);
      }
    } else {
      if (opts.verbose) {
        console.log(`  ${C.dim}回复: "${reply.length > 120 ? reply.slice(0, 120) + '...' : reply}"${C.reset}`);
      } else {
        const shortReply = reply.split('\n')[0];
        console.log(`  ${C.dim}回复: "${shortReply.length > 80 ? shortReply.slice(0, 80) + '...' : shortReply}"${C.reset}`);
      }
    }

    // ── 验证回复关键词 ──
    if (exp.replyContains && reply !== null) {
      for (const keyword of exp.replyContains) {
        if (reply.includes(keyword)) {
          console.log(`  ${C.green}✓${C.reset} 回复包含 "${keyword}"`);
        } else {
          errors.push(`回复不包含 "${keyword}"`);
        }
      }
    }

    if (exp.replyNotContains && reply !== null) {
      for (const keyword of exp.replyNotContains) {
        if (!reply.includes(keyword)) {
          console.log(`  ${C.green}✓${C.reset} 回复不包含 "${keyword}" (符合预期)`);
        } else {
          errors.push(`回复不应包含 "${keyword}"`);
        }
      }
    }

    // ── 验证入库结果 ──
    eventsAfter = harness.listBabyEvents({ chatId: testChatId });
    const newEvents = eventsAfter.slice(eventsBefore.length);

    if (exp.parseStatus) {
      if (newEvents.length === 0) {
        errors.push(`期望 parse_status=${exp.parseStatus}，但没有新 event 入库`);
      } else {
        const lastEvent = newEvents[newEvents.length - 1];
        if (lastEvent.parse_status === exp.parseStatus) {
          console.log(`  ${C.green}✓${C.reset} parse_status=${lastEvent.parse_status}`);
        } else {
          errors.push(`parse_status 期望 ${exp.parseStatus}，实际 ${lastEvent.parse_status}`);
        }
      }
    }

    // ── 验证 parsed 字段 ──
    if (exp.parsed && newEvents.length > 0) {
      const lastEvent = newEvents[newEvents.length - 1];
      const parsed = lastEvent.parsed || {};

      for (const [fieldPath, expectedValue] of Object.entries(exp.parsed)) {
        const actualValue = getNestedValue(parsed, fieldPath);

        if (expectedValue === actualValue) {
          console.log(`  ${C.green}✓${C.reset} ${fieldPath} = ${JSON.stringify(actualValue)}`);
        } else if (
          typeof expectedValue === 'number' &&
          typeof actualValue === 'number' &&
          Math.abs(expectedValue - actualValue) < 0.1
        ) {
          console.log(`  ${C.green}✓${C.reset} ${fieldPath} ≈ ${actualValue} (期望 ${expectedValue})`);
        } else if (
          typeof expectedValue === 'boolean' &&
          actualValue === expectedValue
        ) {
          console.log(`  ${C.green}✓${C.reset} ${fieldPath} = ${actualValue}`);
        } else if (
          typeof expectedValue === 'string' &&
          typeof actualValue === 'string' &&
          actualValue.includes(expectedValue)
        ) {
          console.log(`  ${C.green}✓${C.reset} ${fieldPath} 包含 "${expectedValue}" (实际 "${actualValue}")`);
        } else {
          errors.push(`${fieldPath}: 期望 ${JSON.stringify(expectedValue)}, 实际 ${JSON.stringify(actualValue)}`);
        }
      }
    }

    // ── 验证 noToolCall (chat 意图不应产生 tool_call) ──
    if (exp.noToolCall && newEvents.length > eventsBefore.length) {
      // chat 意图不应发生入库
      errors.push(`chat 意图不应产生入库事件，但多了 ${newEvents.length} 个 event`);
    }

  } catch (err) {
    errors.push(`执行异常: ${err.message}`);
    if (opts.verbose) {
      console.error(`  ${C.red}${err.stack}${C.reset}`);
    }
  }

  // 提取实际的 parsed（用来打入报告）
  let actualParsed = null;
  if (eventsAfter.length > eventsBefore.length) {
    const newEventsForReport = eventsAfter.slice(eventsBefore.length);
    actualParsed = newEventsForReport[newEventsForReport.length - 1]?.parsed;
  }

  // 输出结果
  if (errors.length === 0) {
    console.log(`  ${PASS}`);
    return { status: 'pass', name, category, input, reply, parsed: actualParsed, expect: exp };
  } else {
    for (const err of errors) {
      console.log(`  ${C.red}✗ ${err}${C.reset}`);
    }
    console.log(`  ${FAIL}`);
    return { status: 'fail', name, category, input, reply, errors, parsed: actualParsed, expect: exp };
  }
}

// ─── 打印结果汇总 ───
function printSummary(results) {
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const skipped = results.filter((r) => r.status === 'skip').length;
  const total = results.length;

  console.log(`\n${C.bold}═══════════ 结果汇总 ═══════════${C.reset}`);
  console.log(`  ${C.green}通过: ${passed}/${total}${C.reset}`);
  if (failed > 0) {
    console.log(`  ${C.red}失败: ${failed}/${total}${C.reset}`);
  }
  if (skipped > 0) {
    console.log(`  ${C.yellow}跳过: ${skipped}/${total}${C.reset}`);
  }

  const failedCases = results.filter((r) => r.status === 'fail');
  if (failedCases.length > 0) {
    console.log(`\n  ${C.red}${C.bold}失败用例：${C.reset}`);
    for (const fc of failedCases) {
      console.log(`  ${C.red}✗ ${fc.name}${C.reset}`);
      for (const err of fc.errors) {
        console.log(`    ${C.dim}→ ${err}${C.reset}`);
      }
    }
  }

  return { passed, failed, skipped, total };
}

// ─── 多轮偏移分析 ───
function printDriftAnalysis(allRoundsResults) {
  const rounds = allRoundsResults.length;
  if (rounds <= 1) return;

  console.log(`\n${C.bold}═══════════ 多轮偏移分析 (${rounds}轮) ═══════════${C.reset}`);

  // 收集每个用例在各轮中的结果
  const caseCount = allRoundsResults[0].length;
  for (let i = 0; i < caseCount; i++) {
    const caseName = allRoundsResults[0][i].name;
    const statuses = allRoundsResults.map((round) => round[i]?.status || 'unknown');
    const passCount = statuses.filter((s) => s === 'pass').length;

    if (passCount === rounds) {
      console.log(`  ${C.green}✓${C.reset} [${i + 1}] ${caseName}: ${passCount}/${rounds} 一致`);
    } else if (passCount === 0) {
      console.log(`  ${C.red}✗${C.reset} [${i + 1}] ${caseName}: 全部失败`);
    } else {
      console.log(`  ${WARN} [${i + 1}] ${caseName}: ${passCount}/${rounds} 通过 ${C.yellow}(存在偏移)${C.reset}`);
      // 打印每轮具体结果
      for (let r = 0; r < rounds; r++) {
        const result = allRoundsResults[r][i];
        const mark = result.status === 'pass' ? `${C.green}✓${C.reset}` : `${C.red}✗${C.reset}`;
        const detail = result.errors ? ` → ${result.errors[0]}` : '';
        console.log(`    第${r + 1}轮: ${mark}${C.dim}${detail}${C.reset}`);
      }
    }
  }
}

// ─── 主函数 ───
async function main() {
  const opts = parseArgs();

  console.log(`\n${C.bold}${C.cyan}╭──────────────────────────────────────────────╮${C.reset}`);
  console.log(`${C.bold}${C.cyan}│       🍼 宝宝记录 端到端测试系统              │${C.reset}`);
  console.log(`${C.bold}${C.cyan}╰──────────────────────────────────────────────╯${C.reset}\n`);

  // 初始化
  console.log(`${C.bold}准备测试环境...${C.reset}`);
  const harness = createTestHarness();

  console.log(`  ${C.green}✓${C.reset} 环境变量已加载`);
  console.log(`  ${C.dim}Hermes profile: ${harness.config.hermes.profile || '(default)'}${C.reset}`);
  console.log(`  ${C.dim}Hermes model: ${harness.config.hermes.model || '(default)'}${C.reset}`);
  console.log(`  ${C.dim}Hermes enabled: ${harness.config.hermes.enabled ? 'yes' : 'no'}${C.reset}`);
  console.log(`  ${C.dim}Baby AI enabled: ${harness.config.hermes.babyRecordAiEnabled ? 'yes' : 'no'}${C.reset}`);

  if (!opts.noAI) {
    console.log(`  ${C.yellow}🔄 正在执行大模型预检 (Pre-flight check)...${C.reset}`);
    try {
      await harness.runHermesPrompt('ping');
      console.log(`  ${C.green}✓${C.reset} 大模型服务通信正常`);
    } catch (err) {
      const output = String(err.stdout || '') + String(err.stderr || '') + String(err.message || '');
      if (output.includes('429')) {
        console.log(`\n${C.red}${C.bold}❌ 大模型预检拦截：余额不足或被限流 (HTTP 429)。请修复账号后再跑测试！${C.reset}\n`);
      } else {
        console.log(`\n${C.red}${C.bold}❌ 大模型预检拦截：通信异常！${C.reset}\n${output.trim()}\n`);
      }
      process.exit(1);
    }
  }

  const testChatId = ensureTestProfile(harness);

  // 清除当前测试用户的历史数据以保持测试隔离
  console.log(`  ${C.yellow}🧹 清理测试用户历史数据 (chat_id: ${testChatId})...${C.reset}`);
  harness.clearBabyDataByChatId(testChatId);

  // 筛选用例
  let cases = [...TEST_CASES];
  if (opts.only) {
    cases = cases.filter((c) => c.category === opts.only);
    console.log(`  ${C.yellow}仅运行分类: ${opts.only} (${cases.length} 个用例)${C.reset}`);
  }
  if (opts.caseIndex !== null && opts.caseIndex >= 0 && opts.caseIndex < cases.length) {
    cases = [cases[opts.caseIndex]];
    console.log(`  ${C.yellow}仅运行第 ${opts.caseIndex + 1} 个用例${C.reset}`);
  }

  if (cases.length === 0) {
    console.log(`\n${C.red}没有匹配的测试用例${C.reset}`);
    process.exit(1);
  }

  console.log(`\n  ${C.bold}共 ${cases.length} 个用例，${opts.rounds} 轮测试${C.reset}`);

  // 执行
  const allRoundsResults = [];

  for (let round = 0; round < opts.rounds; round++) {
    if (opts.rounds > 1) {
      console.log(`\n${C.bold}${C.magenta}═══════════ 第 ${round + 1} 轮 / 共 ${opts.rounds} 轮 ═══════════${C.reset}`);
    }

    const roundResults = [];
    for (let i = 0; i < cases.length; i++) {
      const result = await runSingleCase({
        testCase: cases[i],
        index: i,
        total: cases.length,
        harness,
        testChatId,
        opts,
      });
      roundResults.push(result);
    }

    const summary = printSummary(roundResults);
    allRoundsResults.push(roundResults);

    // 如果不是最后一轮，等一下再跑
    if (round < opts.rounds - 1) {
      console.log(`\n${C.dim}等待 2 秒后开始下一轮...${C.reset}`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  // 多轮偏移分析
  printDriftAnalysis(allRoundsResults);

  // 最终摘要
  const lastRound = allRoundsResults[allRoundsResults.length - 1];
  const failCount = lastRound.filter((r) => r.status === 'fail').length;

  const usage = harness.usageStats;
  const estimatedTokens = Math.ceil((usage.totalInputChars + usage.totalOutputChars) * 0.8);
  
  console.log(`\n${C.bold}═══════════ Usage & Status 统计 ═══════════${C.reset}`);
  console.log(`  ${C.cyan}总调用次数:${C.reset} ${usage.apiCalls} 次`);
  console.log(`  ${C.cyan}总计耗时:${C.reset} ${(usage.totalTimeMs / 1000).toFixed(1)} 秒`);
  console.log(`  ${C.cyan}系统入流 (Input):${C.reset} ~${usage.totalInputChars} 字符`);
  console.log(`  ${C.cyan}系统出流 (Output):${C.reset} ~${usage.totalOutputChars} 字符`);
  console.log(`  ${C.yellow}约消耗 Token:${C.reset} 估算约 ${estimatedTokens} 个`);
  console.log(`  ${C.dim}*(注: Token数按 1字符≈0.8 Token 的中文均值粗略推算)*${C.reset}\n`);

  // 最终生成 Markdown 文档测试报告
  const reportPath = path.resolve(process.cwd(), 'e2e_test_report.md');
  let mdContent = `# 宝宝记录助手 端到端测试报告\n\n`;
  mdContent += `> 生成时间：${new Date().toLocaleString('zh-CN')}\n> 运行轮数：${opts.rounds}\n> ${failCount > 0 ? '❌ 测试未全部通过' : '✅ 全部测试通过'}\n\n`;
  
  for (const round of allRoundsResults) {
    for (const res of round) {
       mdContent += `### [${res.status.toUpperCase()}] ${res.name}\n\n`;
       mdContent += `- **输入**：\`${res.input}\`\n`;
       if (res.status === 'fail' && res.errors) {
         mdContent += `- **错误**：${res.errors.join('; ')}\n`;
       }
       if (res.expect?.parsed || res.parsed) {
          mdContent += `- **实际提取库数据 (Parsed)**：\n\`\`\`json\n${JSON.stringify(res.parsed || {}, null, 2)}\n\`\`\`\n`;
       }
       mdContent += `- **AI 返回**：\n> ${String(res.reply).split('\\n').join('\\n> ')}\n\n`;
       mdContent += `---\n`;
    }
  }

  fs.writeFileSync(reportPath, mdContent, 'utf-8');
  console.log(`  ${C.magenta}📄 完整测试报告已生成至：${reportPath}${C.reset}`);


  if (failCount > 0) {
    console.log(`${C.red}${C.bold}测试未全部通过 (${failCount} 个失败)${C.reset}\n`);
    process.exit(1);
  } else {
    console.log(`${C.green}${C.bold}✅ 全部测试通过！${C.reset}\n`);
  }
}

main().catch((err) => {
  console.error(`\n${C.red}测试系统异常: ${err.message}${C.reset}`);
  if (err.stack) {
    console.error(`${C.dim}${err.stack}${C.reset}`);
  }
  process.exit(1);
});
