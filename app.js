const lark = require('@larksuiteoapi/node-sdk');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createAssistantModule } = require('./apps/assistant/module');
const { createAssistantService } = require('./apps/assistant/service');
const { createBabyModule } = require('./apps/baby/module');
const { createBabyService } = require('./apps/baby/service');
const { createHealthModule } = require('./apps/health/module');
const { createHealthService } = require('./apps/health/service');
const {
  appendRawMessage,
  appendItem,
  appendBabyEvent,
  appendHealthEvent,
  listItems,
  listBabyEvents,
  listBabyDailyRecords,
  listHealthEvents,
  updateItems,
  updateBabyEvents,
  upsertBabyDailyRecord,
  getBabyProfile,
  upsertBabyProfile,
  readHealthProfile,
  writeHealthProfile,
  writeHealthTables,
  readState,
  writeState,
} = require('./lib/storage');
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
  normalizeReplyText,
  shiftDateKey,
} = require('./lib/shared');

const execFileAsync = promisify(execFile);
const processedEventIds = new Map();
const EVENT_DEDUP_TTL_MS = 5 * 60 * 1000;
const STALE_MESSAGE_WINDOW_MS = 10 * 60 * 1000;
const BOT_MODE = normalizeBotMode(process.env.BOT_MODE || '');

let assistantService = null;
let babyService = null;
let healthService = null;
let currentBotModule = null;

const config = {
  bot: {
    mode: BOT_MODE,
  },
  feishu: {
    appId: process.env.FEISHU_APP_ID,
    appSecret: process.env.FEISHU_APP_SECRET,
    domain: process.env.FEISHU_DOMAIN || lark.Domain.Feishu,
    loggerLevel:
      lark.LoggerLevel[process.env.FEISHU_LOG_LEVEL] || lark.LoggerLevel.info,
  },
  hermes: {
    profile: process.env.HERMES_PROFILE || '',
    model: process.env.HERMES_MODEL || '',
    provider: process.env.HERMES_PROVIDER || '',
    timeoutMs: Number(process.env.HERMES_TIMEOUT_MS || 20000),
    enabled: !/^false$/i.test(String(process.env.HERMES_ENABLED || 'true')),
    babyRecordAiEnabled: !/^false$/i.test(
      String(process.env.BABY_RECORD_AI_ENABLED || 'false')
    ),
  },
  assistant: {
    timezone: process.env.ASSISTANT_TIMEZONE || 'Asia/Shanghai',
    dailyReportHour: Number(process.env.DAILY_REPORT_HOUR || 9),
    dailyReportMinute: Number(process.env.DAILY_REPORT_MINUTE || 0),
  },
};

assertRequiredConfig(config);

const client = new lark.Client({
  appId: config.feishu.appId,
  appSecret: config.feishu.appSecret,
  domain: config.feishu.domain,
  loggerLevel: config.feishu.loggerLevel,
});

const wsClient = new lark.WSClient({
  appId: config.feishu.appId,
  appSecret: config.feishu.appSecret,
  domain: config.feishu.domain,
  loggerLevel: config.feishu.loggerLevel,
});

const eventDispatcher = new lark.EventDispatcher({}).register({
  'im.message.receive_v1': async (event) => {
    const { sender, message } = event;
    const eventId = event.event_id || message.message_id;

    if (isDuplicateEvent(eventId)) {
      console.log('[Feishu] skip duplicate event:', {
        event_id: event.event_id,
        message_id: message.message_id,
      });
      return;
    }

    if (isStaleMessage(message)) {
      console.log('[Feishu] skip stale message event:', {
        event_id: event.event_id,
        message_id: message.message_id,
        create_time: message.create_time,
      });
      return;
    }

    console.log('[Feishu] received message event:', {
      event_id: event.event_id,
      message_id: message.message_id,
      chat_id: message.chat_id,
      chat_type: message.chat_type,
      message_type: message.message_type,
      sender_type: sender.sender_type,
    });

    if (message.message_type !== 'text') {
      console.log('[Feishu] skip non-text message');
      await replyTextMessage(message.message_id, '当前只支持文本消息。');
      return;
    }

    const incomingText = extractTextFromMessageContent(message.content);
    const normalizedIncomingText = normalizeIncomingTextForBot({
      text: incomingText,
      message,
    });
    console.log('[Feishu] parsed text:', incomingText);
    console.log('[Feishu] normalized text:', normalizedIncomingText);
    if (!normalizedIncomingText) {
      await replyTextMessage(message.message_id, '未读取到有效文本内容。');
      return;
    }

    try {
      saveIncomingMessage({ event, sender, message, text: incomingText });

      const commandReply = await tryHandleDeterministicCommand({
        text: normalizedIncomingText,
        event,
        sender,
        message,
      });

      if (commandReply) {
        await replyTextMessage(message.message_id, commandReply);
        console.log('[Feishu] deterministic reply sent');
        return;
      }

      console.log('[Hermes] invoking local CLI...');
      const hermesReply = await askHermes({
        text: normalizedIncomingText,
        event,
        sender,
        message,
      });

      console.log('[Hermes] reply:', hermesReply);
      await replyTextMessage(message.message_id, hermesReply);
      console.log('[Feishu] reply sent');
    } catch (error) {
      console.error('[Hermes] request failed:', error);
      await replyTextMessage(
        message.message_id,
        'Hermes 当前不可用，请稍后再试。'
      );
    }
  },
});

function ensureServices() {
  if (!assistantService) {
    assistantService = createAssistantService({
      config,
      execFileAsync,
      runHermesPrompt,
      parseHermesJsonObject,
      normalizeStringArray,
      buildTitleFromText,
      createRecordId,
      appendItem,
      listItems,
      updateItems,
      readState,
      writeState,
      sendTextToChat,
      getCurrentTimeParts,
    });
  }

  if (!babyService) {
    babyService = createBabyService({
      config,
      runHermesPrompt,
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
      listBabyDailyRecords,
      updateBabyEvents,
      upsertBabyDailyRecord,
      getBabyProfile,
      upsertBabyProfile,
    });
  }

  if (!healthService) {
    healthService = createHealthService({
      config,
      buildTitleFromText,
      createRecordId,
      getCurrentTimeParts,
      appendHealthEvent,
      listHealthEvents,
      readHealthProfile,
      writeHealthProfile,
      writeHealthTables,
    });
  }
}

async function main() {
  ensureServices();
  currentBotModule = createBotModule();

  console.log('[Feishu] starting WS client...');
  console.log(`[Bot] mode: ${config.bot.mode}`);
  console.log('[Hermes] mode: CLI');
  console.log(
    `[Hermes] profile: ${
      config.hermes.profile || '(use default hermes profile)'
    }`
  );
  console.log(
    `[Hermes] model: ${config.hermes.model || '(use hermes default model)'}`
  );
  console.log(
    `[Hermes] provider: ${
      config.hermes.provider || '(use hermes default provider)'
    }`
  );
  console.log(`[Hermes] enabled: ${config.hermes.enabled ? 'yes' : 'no'}`);
  console.log(
    `[Baby] AI parsing enabled: ${
      config.hermes.babyRecordAiEnabled ? 'yes' : 'no'
    }`
  );

  await wsClient.start({
    eventDispatcher,
  });

  if (typeof currentBotModule.startModeServices === 'function') {
    currentBotModule.startModeServices();
  }
  console.log('[Feishu] WS client started.');
}

async function replyTextMessage(messageId, text) {
  const safeText = normalizeReplyText(text);

  return client.im.message.reply({
    path: {
      message_id: messageId,
    },
    data: {
      content: JSON.stringify({ text: safeText }),
      msg_type: 'text',
    },
  });
}

async function sendTextToChat(chatId, text) {
  const safeText = normalizeReplyText(text);

  return client.im.message.create({
    params: {
      receive_id_type: 'chat_id',
    },
    data: {
      receive_id: chatId,
      content: JSON.stringify({ text: safeText }),
      msg_type: 'text',
    },
  });
}

function extractTextFromMessageContent(content) {
  try {
    const parsed = JSON.parse(content);
    return typeof parsed.text === 'string' ? parsed.text.trim() : '';
  } catch (error) {
    console.error('[Feishu] failed to parse message content:', error);
    return '';
  }
}

function normalizeIncomingTextForBot({ text, message }) {
  let normalized = String(text || '').trim();
  const mentions = Array.isArray(message?.mentions) ? message.mentions : [];

  for (const mention of mentions) {
    const key = String(mention?.key || '').trim();
    const name = String(mention?.name || '').trim();

    if (key) {
      normalized = normalized.split(key).join(' ');
    }

    if (name) {
      normalized = normalized.split(`@${name}`).join(' ');
      normalized = normalized.split(name).join(' ');
    }
  }

  return normalized.replace(/\s+/g, ' ').replace(/^[，,。.:：\s]+/, '').trim();
}

async function askHermes({ text, event, sender, message }) {
  if (!config.hermes.enabled) {
    return currentBotModule.getDisabledHermesReply();
  }

  return runHermesPrompt(buildHermesQuery({ text, event, sender, message }));
}

async function tryHandleDeterministicCommand({ text, message }) {
  ensureServices();

  if (!currentBotModule) {
    currentBotModule = createBotModule();
  }

  return currentBotModule.tryHandleCommand({ text, message });
}

function saveIncomingMessage({ event, sender, message, text }) {
  ensureServices();

  if (!currentBotModule) {
    currentBotModule = createBotModule();
  }

  if (typeof currentBotModule.onIncomingMessage === 'function') {
    currentBotModule.onIncomingMessage({ event, sender, message, text });
  }

  appendRawMessage({
    id: createRecordId('msg'),
    created_at: new Date().toISOString(),
    event_id: event.event_id,
    message_id: message.message_id,
    chat_id: message.chat_id,
    chat_type: message.chat_type,
    sender_type: sender.sender_type,
    sender_id: sender.sender_id || {},
    text,
    raw_content: message.content,
  });
}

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

  const { stdout, stderr } = await execFileAsync('hermes', args, {
    timeout: config.hermes.timeoutMs,
    maxBuffer: 1024 * 1024,
  });

  console.log('[Hermes] raw stdout length:', stdout ? stdout.length : 0);
  console.log('[Hermes] raw stderr length:', stderr ? stderr.length : 0);

  const mergedOutput = [stdout, stderr].filter(Boolean).join('\n').trim();
  if (mergedOutput) {
    console.log('[Hermes] raw output (first 2000 chars):', mergedOutput.slice(0, 2000));
  } else {
    throw new Error('Hermes CLI returned empty output');
  }

  return normalizeHermesCLIOutput(mergedOutput);
}

function buildHermesQuery({ text, event, sender, message }) {
  return [
    currentBotModule.getHermesRoleIntro(),
    '请直接输出适合回复给飞书用户的纯文本内容。',
    '不要输出 Markdown 代码块。',
    '尽量简洁准确。',
    '',
    `用户消息：${text}`,
    '',
    '上下文：',
    JSON.stringify(
      {
        event_id: event.event_id,
        tenant_key: event.tenant_key,
        chat_id: message.chat_id,
        message_id: message.message_id,
        chat_type: message.chat_type,
        sender_type: sender.sender_type,
        sender_id: sender.sender_id || {},
        mentions: message.mentions || [],
      },
      null,
      2
    ),
  ].join('\n');
}

function normalizeBotMode(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'baby' || normalized === 'assistant' || normalized === 'health') {
    return normalized;
  }

  return 'assistant';
}

function isBabyMode() {
  return config.bot.mode === 'baby';
}

function isHealthMode() {
  return config.bot.mode === 'health';
}

function createBotModule() {
  ensureServices();

  const assistantDeps = {
    listItems,
    saveStructuredItem: assistantService.saveStructuredItem,
    formatListReply: assistantService.formatListReply,
    generateDailyReport: assistantService.generateDailyReport,
    archiveItem: assistantService.archiveItem,
    bindDailyReportChat: assistantService.bindDailyReportChat,
    startDailyReportScheduler: assistantService.startDailyReportScheduler,
  };

  const babyDeps = {
    config,
    getCurrentTimeParts,
    getBabySystemStatusReply: babyService.getBabySystemStatusReply,
    hasBabyProfile: babyService.hasBabyProfile,
    routeBabyMessage: babyService.routeBabyMessage,
    executeBabyTool: babyService.executeBabyTool,
  };

  const healthDeps = {
    savePhRecord: healthService.savePhRecord,
    saveMedicationRecord: healthService.saveMedicationRecord,
    saveHealthNote: healthService.saveHealthNote,
    getTodayHealthLog: healthService.getTodayHealthLog,
    getRecentHealthLog: healthService.getRecentHealthLog,
    getHealthProfileReply: healthService.getHealthProfileReply,
  };

  if (isBabyMode()) {
    return createBabyModule(babyDeps);
  }

  if (isHealthMode()) {
    return createHealthModule(healthDeps);
  }

  return createAssistantModule(assistantDeps);
}

function isDuplicateEvent(eventId) {
  if (!eventId) {
    return false;
  }

  const now = Date.now();
  const state = readState();
  const persisted = state.processed_event_ids || {};

  for (const [key, expiredAt] of processedEventIds.entries()) {
    if (expiredAt <= now) {
      processedEventIds.delete(key);
    }
  }

  for (const [key, expiredAt] of Object.entries(persisted)) {
    if (Number(expiredAt) <= now) {
      delete persisted[key];
    }
  }

  const existingExpiredAt = processedEventIds.get(eventId);
  if (existingExpiredAt && existingExpiredAt > now) {
    return true;
  }

  const persistedExpiredAt = Number(persisted[eventId] || 0);
  if (persistedExpiredAt > now) {
    return true;
  }

  const nextExpiredAt = now + EVENT_DEDUP_TTL_MS;
  processedEventIds.set(eventId, nextExpiredAt);
  persisted[eventId] = nextExpiredAt;
  state.processed_event_ids = persisted;
  writeState(state);
  return false;
}

function isStaleMessage(message) {
  const createTimeMs = Number(message.create_time || 0);
  if (!createTimeMs) {
    return false;
  }

  return Date.now() - createTimeMs > STALE_MESSAGE_WINDOW_MS;
}

function assertRequiredConfig(currentConfig) {
  const missing = [];

  if (!currentConfig.feishu.appId) {
    missing.push('FEISHU_APP_ID');
  }

  if (!currentConfig.feishu.appSecret) {
    missing.push('FEISHU_APP_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`
    );
  }
}

main().catch((error) => {
  console.error('[App] startup failed:', error);
  process.exit(1);
});
