const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const util = require('node:util');

const APP_PATH = path.resolve(__dirname, '..', 'app.js');

function loadAppSource() {
  const source = fs.readFileSync(APP_PATH, 'utf8');

  return source.replace(
    /main\(\)\.catch\([\s\S]*?\);\s*$/,
    'module.exports = { tryHandleDeterministicCommand };\n'
  );
}

function createStorageStub() {
  const state = {
    items: [],
    rawMessages: [],
    runtimeState: {},
    babyEvents: [],
    babyDailyRecords: [],
  };

  return {
    state,
    api: {
      appendRawMessage(record) {
        state.rawMessages.push(record);
      },
      appendItem(record) {
        state.items.push(JSON.parse(JSON.stringify(record)));
      },
      listItems(filter = {}) {
        return state.items.filter((item) => {
          if (filter.category && item.category !== filter.category) {
            return false;
          }

          if (filter.status && item.status !== filter.status) {
            return false;
          }

          if (filter.chatId && item.chat_id !== filter.chatId) {
            return false;
          }

          return true;
        });
      },
      updateItems(updateFn) {
        state.items = state.items.map((item) => updateFn(item) || item);
        return state.items;
      },
      readState() {
        return state.runtimeState;
      },
      writeState(nextState) {
        state.runtimeState = nextState;
      },
      appendBabyEvent(record) {
        state.babyEvents.push(JSON.parse(JSON.stringify(record)));
      },
      listBabyEvents(filter = {}) {
        return state.babyEvents.filter((event) => {
          if (filter.chatId && event.chat_id !== filter.chatId) {
            return false;
          }

          if (filter.dateKey && event.date_key !== filter.dateKey) {
            return false;
          }

          if (filter.dateFrom && String(event.date_key || '') < String(filter.dateFrom)) {
            return false;
          }

          if (filter.dateTo && String(event.date_key || '') > String(filter.dateTo)) {
            return false;
          }

          return true;
        });
      },
      updateBabyEvents(updateFn) {
        state.babyEvents = state.babyEvents.map((event) => updateFn(event) || event);
        return state.babyEvents;
      },
      listBabyDailyRecords(filter = {}) {
        return state.babyDailyRecords.filter((record) => {
          if (filter.chatId && record.chat_id !== filter.chatId) {
            return false;
          }

          if (filter.dateKey && record.date_key !== filter.dateKey) {
            return false;
          }

          if (filter.dateFrom && String(record.date_key || '') < String(filter.dateFrom)) {
            return false;
          }

          if (filter.dateTo && String(record.date_key || '') > String(filter.dateTo)) {
            return false;
          }

          return true;
        });
      },
      upsertBabyDailyRecord(record) {
        const index = state.babyDailyRecords.findIndex(
          (item) =>
            item.chat_id === record.chat_id && item.date_key === record.date_key
        );

        if (index === -1) {
          state.babyDailyRecords.push(JSON.parse(JSON.stringify(record)));
        } else {
          state.babyDailyRecords[index] = JSON.parse(JSON.stringify(record));
        }

        return record;
      },
    },
  };
}

function createExecFileStub(resultFactory) {
  function execFile(file, args, options, callback) {
    const result = resultFactory(file, args, options);

    if (result.error) {
      callback(result.error);
      return { pid: 1 };
    }

    callback(null, result.stdout || '', result.stderr || '');
    return { pid: 1 };
  }

  execFile[util.promisify.custom] = (file, args, options) => {
    const result = resultFactory(file, args, options);

    if (result.error) {
      return Promise.reject(result.error);
    }

    return Promise.resolve({
      stdout: result.stdout || '',
      stderr: result.stderr || '',
    });
  };

  return execFile;
}

function createAppHarness({ execResultFactory, env = {} }) {
  const { state, api: storageStub } = createStorageStub();
  const execFile = createExecFileStub(execResultFactory);

  const larkStub = {
    LoggerLevel: { info: 'info' },
    Domain: { Feishu: 'feishu' },
    Client: function Client() {
      return {
        im: {
          message: {
            reply: async () => ({}),
            create: async () => ({}),
          },
        },
      };
    },
    WSClient: function WSClient() {
      return {
        start: async () => ({}),
      };
    },
    EventDispatcher: function EventDispatcher() {
      return {
        register() {
          return this;
        },
      };
    },
  };

  const testConsole = {
    log() {},
    error() {},
  };

  const sandbox = {
    module: { exports: {} },
    exports: {},
    require(moduleId) {
      if (moduleId === '@larksuiteoapi/node-sdk') {
        return larkStub;
      }

      if (moduleId === 'node:child_process') {
        return { execFile };
      }

      if (moduleId === 'node:util') {
        return util;
      }

      if (moduleId === './lib/storage') {
        return storageStub;
      }

      if (moduleId.startsWith('./') || moduleId.startsWith('../')) {
        return require(path.resolve(path.dirname(APP_PATH), moduleId));
      }

      return require(moduleId);
    },
    __dirname: path.dirname(APP_PATH),
    __filename: APP_PATH,
    console: testConsole,
    process: {
      env: {
        FEISHU_APP_ID: 'test-app-id',
        FEISHU_APP_SECRET: 'test-app-secret',
        ...env,
      },
      exit(code) {
        throw new Error(`Unexpected process.exit(${code}) during smoke test`);
      },
    },
    Buffer,
    setInterval() {
      return 0;
    },
    clearInterval() {},
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(loadAppSource(), sandbox, { filename: APP_PATH });

  return {
    app: sandbox.module.exports,
    storageState: state,
  };
}

async function testSuccessfulNoteEnrichment() {
  const harness = createAppHarness({
    execResultFactory: () => ({
      stdout: JSON.stringify({
        summary: '整理了一个长期可迭代的助理方向。',
        todos: ['补齐归档确认流程'],
        ideas: ['做更强的历史检索'],
      }),
      stderr: '',
    }),
  });

  const reply = await harness.app.tryHandleDeterministicCommand({
    text:
      'note: 我想把这个飞书助手做成长期使用的个人整理系统，下一步先补归档确认，再增强历史检索。',
    message: { chat_id: 'chat-success' },
  });

  if (!reply.includes('提取的 TODO：')) {
    throw new Error('成功场景未返回提取的 TODO');
  }

  if (!reply.includes('提取的想法：')) {
    throw new Error('成功场景未返回提取的想法');
  }

  const saved = harness.storageState.items;
  if (saved.length !== 1) {
    throw new Error('成功场景未保存 note');
  }

  if (saved[0].enrichment_status !== 'completed') {
    throw new Error('成功场景未标记 enrichment_status=completed');
  }

  if (!Array.isArray(saved[0].extracted_todos) || saved[0].extracted_todos[0] !== '补齐归档确认流程') {
    throw new Error('成功场景未持久化 extracted_todos');
  }
}

async function testFailedNoteEnrichmentFallback() {
  const harness = createAppHarness({
    execResultFactory: () => ({
      error: new Error('hermes unavailable'),
    }),
  });

  const reply = await harness.app.tryHandleDeterministicCommand({
    text: 'note: 这是一个会在提炼阶段失败但仍应保存的测试。',
    message: { chat_id: 'chat-failure' },
  });

  if (!reply.includes('补充提炼暂时失败')) {
    throw new Error('失败场景未返回降级提示');
  }

  const saved = harness.storageState.items;
  if (saved.length !== 1) {
    throw new Error('失败场景未保存 note');
  }

  if (saved[0].enrichment_status !== 'failed') {
    throw new Error('失败场景未标记 enrichment_status=failed');
  }
}

async function testBabyRecordStructuredSave() {
  const harness = createAppHarness({
    env: {
      BOT_MODE: 'baby',
      BABY_RECORD_AI_ENABLED: 'true',
    },
    execResultFactory: (_file, args) => {
      const prompt = Array.isArray(args) ? args.join(' ') : '';

      if (prompt.includes('宝宝日常记录整理器')) {
        return {
          stdout: JSON.stringify({
            summary: '今天记录了奶量、排便和夜醒情况。',
            feeding: {
              milk_ml_total: 180,
              foods: [],
              water_ml_total: null,
              night_feeding_count: 1,
              notes: [],
            },
            sleep: {
              nap_count: 2,
              night_wake_count: 2,
              sleep_quality: '一般',
              notes: [],
            },
            poop: {
              count: 1,
              descriptions: ['偏稀'],
              abnormal: true,
            },
            rash: {
              present: false,
              locations: [],
              descriptions: [],
            },
            mood: {
              tags: ['精神好'],
              notes: [],
            },
            activity: ['玩了'],
            medication: [],
            abnormal_signs: [],
            questions: [],
          }),
          stderr: '',
        };
      }

      return {
        stdout: JSON.stringify({
          summary: '整理了一个长期可迭代的助理方向。',
          todos: ['补齐归档确认流程'],
          ideas: ['做更强的历史检索'],
        }),
        stderr: '',
      };
    },
  });

  const reply = await harness.app.tryHandleDeterministicCommand({
    text:
      '宝宝记录: 今天喝奶180ml，拉了一次偏稀，白天睡了2觉，晚上醒了2次，夜里吃奶1次，精神好。',
    message: { chat_id: 'baby-chat', message_id: 'm1' },
  });

  if (!reply.includes('已保存宝宝记录')) {
    throw new Error('宝宝记录场景未返回保存成功提示');
  }

  if (harness.storageState.babyEvents.length !== 1) {
    throw new Error('宝宝记录场景未保存事件');
  }

  if (harness.storageState.babyEvents[0].parse_status !== 'completed') {
    throw new Error('宝宝记录场景未标记 parse_status=completed');
  }

  if (harness.storageState.babyDailyRecords.length !== 1) {
    throw new Error('宝宝记录场景未生成日聚合');
  }

  const daily = harness.storageState.babyDailyRecords[0];
  if (daily.feeding.milk_ml_total !== 180 || daily.sleep.night_wake_count !== 2) {
    throw new Error('宝宝记录场景日聚合结果不正确');
  }
}

async function testBabyRecordFallbackSave() {
  const harness = createAppHarness({
    env: {
      BOT_MODE: 'baby',
    },
    execResultFactory: () => ({
      error: new Error('hermes unavailable'),
    }),
  });

  const saveReply = await harness.app.tryHandleDeterministicCommand({
    text:
      '宝宝记录: 今天喝奶150ml，拉了一次偏稀，脖子有点小红疹，晚上醒了2次。',
    message: { chat_id: 'baby-fallback', message_id: 'm2' },
  });

  if (!saveReply.includes('已保存宝宝记录')) {
    throw new Error('宝宝记录 fallback 场景未返回保存提示');
  }

  if (harness.storageState.babyEvents[0].parse_status !== 'fallback') {
    throw new Error('宝宝记录 fallback 场景未标记 parse_status=fallback');
  }

  const dailyReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝今日日志',
    message: { chat_id: 'baby-fallback', message_id: 'm3' },
  });

  if (!dailyReply.includes('宝宝今日日志')) {
    throw new Error('宝宝今日日志命令未返回结果');
  }

  if (!dailyReply.includes('奶量 150 ml')) {
    throw new Error('宝宝今日日志未包含 fallback 提取后的奶量');
  }

  const statusReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝系统状态',
    message: { chat_id: 'baby-fallback', message_id: 'm4' },
  });

  if (!statusReply.includes('宝宝系统状态')) {
    throw new Error('宝宝系统状态命令未返回结果');
  }

  if (!statusReply.includes('Hermes 总开关：开启')) {
    throw new Error('宝宝系统状态未正确显示 Hermes 开关');
  }

  await harness.app.tryHandleDeterministicCommand({
    text: '宝宝记录: 今天喝奶220ml，白天睡了1觉，晚上醒了3次，吃了香蕉。',
    message: { chat_id: 'baby-fallback', message_id: 'm5' },
  });

  const monthlyReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝本月报告',
    message: { chat_id: 'baby-fallback', message_id: 'm6' },
  });

  if (!monthlyReply.includes('宝宝本月报告')) {
    throw new Error('宝宝本月报告命令未返回结果');
  }

  const analysisReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝分析: 最近夜醒是不是变多了',
    message: { chat_id: 'baby-fallback', message_id: 'm7' },
  });

  if (!analysisReply.includes('宝宝分析')) {
    throw new Error('宝宝分析命令未返回结果');
  }

  if (!analysisReply.includes('平均夜醒')) {
    throw new Error('宝宝分析未返回夜醒统计');
  }
}

async function testBabyStandardRecordSave() {
  const harness = createAppHarness({
    env: {
      BOT_MODE: 'baby',
    },
    execResultFactory: () => ({
      error: new Error('hermes disabled for this test'),
    }),
  });

  const reply = await harness.app.tryHandleDeterministicCommand({
    text:
      '宝宝标准记录: 日期: 2026-04-21；奶量ml: 200；喝水ml: 70；夜奶次数: 1；白天小睡次数: 2；夜醒次数: 3；排便次数: 1；排便描述: 偏稀,发绿；红疹: 有；红疹部位: 脖子；食物: 米粉,香蕉；情绪: 精神好；活动: 玩了',
    message: { chat_id: 'baby-standard', message_id: 'm8' },
  });

  if (!reply.includes('已保存宝宝标准记录')) {
    throw new Error('宝宝标准记录未返回保存成功提示');
  }

  if (harness.storageState.babyEvents.length !== 1) {
    throw new Error('宝宝标准记录未保存事件');
  }

  if (harness.storageState.babyEvents[0].parse_status !== 'standardized') {
    throw new Error('宝宝标准记录未标记 standardized 状态');
  }

  const dailyReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝今日日志',
    message: { chat_id: 'baby-standard', message_id: 'm9' },
  });

  if (!dailyReply.includes('奶量 200 ml')) {
    throw new Error('宝宝标准记录的日聚合未包含奶量');
  }

  if (!dailyReply.includes('夜醒 3 次')) {
    throw new Error('宝宝标准记录的日聚合未包含夜醒次数');
  }

  const detailedReply = await harness.app.tryHandleDeterministicCommand({
    text:
      '宝宝标准记录: 日期: 2026-04-21；奶量ml: 200；喂养记录: 时间:07:00,类型:milk,ml:180,备注:早奶 | 时间:12:30,类型:food,食物:米粉,备注:午饭；睡眠记录: 类型:nap,开始:13:00,结束:14:10,分钟:70,评价:还可以 | 类型:night_wake,开始:03:00,分钟:15,备注:醒来要奶；排便事件: 时间:10:20,性状:偏稀,颜色:发绿,异常:有；红疹事件: 时间:16:00,部位:脖子,程度:轻微,描述:有一点小红疹',
    message: { chat_id: 'baby-standard', message_id: 'm10' },
  });

  if (!detailedReply.includes('已保存宝宝标准记录')) {
    throw new Error('宝宝标准记录事件级字段未保存成功');
  }

  const richDailyReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝今日日志',
    message: { chat_id: 'baby-standard', message_id: 'm11' },
  });

  if (!richDailyReply.includes('喂养记录数：2')) {
    throw new Error('今日日志未展示喂养记录数');
  }

  if (!richDailyReply.includes('睡眠片段数：2')) {
    throw new Error('今日日志未展示睡眠片段数');
  }

  if (!richDailyReply.includes('排便事件数：1')) {
    throw new Error('今日日志未展示排便事件数');
  }

  const vaccineReply = await harness.app.tryHandleDeterministicCommand({
    text:
      '宝宝标准记录: 日期: 2026-04-21；疫苗记录: 日期:2026-04-21,时间:09:30,疫苗:十三价,剂次:第2针,部位:左腿,反应:轻微哭闹',
    message: { chat_id: 'baby-standard', message_id: 'm12' },
  });

  if (!vaccineReply.includes('已保存宝宝标准记录')) {
    throw new Error('疫苗记录未保存成功');
  }

  const vaccineDailyReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝今日日志',
    message: { chat_id: 'baby-standard', message_id: 'm13' },
  });

  if (!vaccineDailyReply.includes('疫苗记录数：1')) {
    throw new Error('今日日志未展示疫苗记录数');
  }

  await harness.app.tryHandleDeterministicCommand({
    text:
      '宝宝标准记录: 日期: 2026-04-21；夜醒处理: 时间:03:00,处理:奶哄,分钟:15,备注:吃奶后再睡；用药事件: 时间:21:00,药物:退烧药,剂量:2.5,单位:ml,原因:体温偏高；体温事件: 时间:20:30,体温:37.8,备注:睡前测量；症状事件: 时间:18:00,症状:咳嗽,程度:轻微；吐奶事件: 时间:08:10,量:少量,喂后分钟:10',
    message: { chat_id: 'baby-standard', message_id: 'm14' },
  });

  const enrichedDailyReply = await harness.app.tryHandleDeterministicCommand({
    text: '宝宝今日日志',
    message: { chat_id: 'baby-standard', message_id: 'm15' },
  });

  if (!enrichedDailyReply.includes('夜醒处理记录数：1')) {
    throw new Error('今日日志未展示夜醒处理记录数');
  }

  if (!enrichedDailyReply.includes('用药事件数：1')) {
    throw new Error('今日日志未展示用药事件数');
  }

  if (!enrichedDailyReply.includes('症状事件数：1')) {
    throw new Error('今日日志未展示症状事件数');
  }

  if (!enrichedDailyReply.includes('吐奶事件数：1')) {
    throw new Error('今日日志未展示吐奶事件数');
  }

  if (!enrichedDailyReply.includes('体温事件数：1')) {
    throw new Error('今日日志未展示体温事件数');
  }
}

async function main() {
  await testSuccessfulNoteEnrichment();
  await testFailedNoteEnrichmentFallback();
  await testBabyRecordStructuredSave();
  await testBabyRecordFallbackSave();
  await testBabyStandardRecordSave();
  console.log('SMOKE_TEST_OK');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
