function createBabyModule(deps) {
  const {
    getBabySystemStatusReply,
    hasBabyProfile,
    routeBabyMessage,
    executeBabyTool,
  } = deps;

  return {
    mode: 'baby',

    async tryHandleCommand({ text, message }) {
      const normalized = text.trim();
      if (!shouldClassifyBabyMessage({ text: normalized, message })) {
        return null;
      }

      // 1. 系统级确定性命令 (务必提到 AI 路由之前拦截)
      if (normalized.includes('使用说明')) {
        return getBabyUsageGuideText();
      }
      if (normalized.includes('系统状态')) {
        return getBabySystemStatusReply({ chatId: message.chat_id });
      }

      // 2. AI 路由 (加 Try-Catch 防止大模型宕机引发外围崩溃)
      let routed = null;
      try {
        routed = await routeBabyMessage({
          text: normalized,
          message,
        });
      } catch (err) {
        console.error('[Baby Module] AI 路由失败，走 Pending 容灾', err);
      }

      // 3. 容灾处理：AI 路由不可用时，以 pending 模式裸录用户消息
      if (!routed || !routed.intent) {
        await executeBabyTool({
          toolCall: {
            name: 'save_record',
            arguments: {
              input_mode: 'pending',
              records: [{ text: normalized }],
            },
          },
          message,
        });
        return '🤖 系统大模型服务当前遇到一点小卡顿或限流，我已将您发送的内容暂存到待处理（Pending）记录库，它不会丢失，稍后恢复会为您自动整理。';
      }

      // 4. 初始化校验
      if (
        !hasBabyProfile({ chatId: message.chat_id }) &&
        routed.intent !== 'init'
      ) {
        return getBabyInitReminderText();
      }

      // 5. 执行逻辑
      if (routed.intent === 'chat') {
        return null; // 交给通用对话
      }

      if (!routed.tool_call) {
        return null;
      }

      const result = await executeBabyTool({
        toolCall: routed.tool_call,
        message,
      });

      // 6. 结果组织 (Reply Builder)
      return buildReplyFromToolResult(routed, result);
    },

    getDisabledHermesReply() {
      return [
        '当前 AI 对话未开启。',
        '现在可以先使用确定性命令，例如：',
        '- 宝宝使用说明',
        '- 宝宝系统状态',
        '',
        '其他消息会暂存到待处理记录库，AI 恢复后自动整理。',
      ].join('\n');
    },

    getHermesRoleIntro() {
      return [
        '你是一个接入飞书机器人的宝宝记录助手。',
        '你的回复风格要像记录助手，不要像闲聊陪伴机器人。',
        '不要使用夸张安慰、表情符号、晚安式寒暄。',
        '如果用户是在描述宝宝状态，优先用简短、结构化、便于回看的方式回复。',
      ].join('');
    },
  };
}

function buildReplyFromToolResult(routed, result) {
  if (!result.ok) {
    return `❌ 执行失败：${result.error || '未知错误'}`;
  }

  const { intent, reply_style } = routed;

  switch (intent) {
    case 'record':
      if (result.events && result.events.length > 0) {
        const summaries = result.events
          .map((e) => e.summary)
          .filter(Boolean)
          .join('；');

        if (reply_style === 'brief') {
          return `✅ 已记: ${summaries || '记录成功'}`;
        }

        const lines = [reply_style === 'structured' ? '📝 宝宝记录成功' : '已保存宝宝记录。'];
        if (summaries) lines.push(`摘要：${summaries}`);

        if (result.daily_snapshots && result.daily_snapshots.length > 0) {
          const s = result.daily_snapshots[0];
          const stats = `今日累计：奶量 ${s.milk_ml_total}ml，夜醒 ${s.night_wake_count}次，排便 ${s.poop_count}次。`;
          lines.push(reply_style === 'structured' ? `📊 ${stats}` : stats);
        }
        return lines.join('\n');
      }
      return '记录已保存。';

    case 'get_report':
      if (reply_style === 'brief' && result.rendered_text) {
        return result.rendered_text.split('\n').slice(0, 5).join('\n') + '\n... (查看详情请发送"完整报表")';
      }
      return result.rendered_text || '未获取到报告内容。';

    case 'analyze':
      return result.result || '分析未生成。';

    case 'init':
      if (typeof result.result === 'string') return result.result;
      if (result.profile) return '档案已获取。';
      return '操作完成。';

    default:
      return null;
  }
}

function shouldClassifyBabyMessage({ text, message }) {
  const normalized = String(text || '').trim();
  if (!normalized) {
    return false;
  }

  if (message?.chat_type === 'p2p') {
    return true;
  }

  return message?.chat_type === 'group' && hasBotMention(message);
}

function hasBotMention(message) {
  const mentions = Array.isArray(message?.mentions) ? message.mentions : [];
  return mentions.some((mention) => mention?.mentioned_type === 'bot');
}

function getBabyUsageGuideText() {
  return [
    '我是宝宝记录助手，建议这样使用我：',
    '',
    '检查机器人状态',
    '格式：宝宝系统状态',
    '',
    '查看宝宝档案',
    '格式：宝宝档案',
    '',
    '初始化/更新宝宝基础设置',
    '格式：宝宝初始化: 姓名: 米粒；出生日期: 2025-11-01；性别: 女；胎龄: 39+2；出生体重kg: 3.2；出生身高cm: 50；过敏备注: 暂无；医疗备注: 黄疸观察过',
    '也支持：宝宝档案: ... / 宝宝基础设置: ... / 宝宝设置: ...',
    '',
    '记录当天情况',
    '格式：宝宝记录: 内容',
    '例子：宝宝记录: 今天 7 点喝奶 180ml，10 点拉了一次偏稀，下午睡了两觉，晚上醒了 2 次。',
    '',
    '使用标准化输入',
    '格式：宝宝标准记录: 日期: 2026-04-21；奶量ml: 180；喝水ml: 60；夜奶次数: 1；白天小睡次数: 2；夜醒次数: 3；排便次数: 1；排便描述: 偏稀,发绿；红疹: 有；红疹部位: 脖子；食物: 米粉,香蕉',
    '进阶字段：喂养记录、睡眠记录、夜醒处理、排便事件、红疹事件、疫苗记录、用药事件、体温事件、症状事件、吐奶事件',
    '新增支持：排尿事件、身体测量、就医事件、新食物/过敏观察、护理事件、哭闹事件、睡前流程、行为事件、里程碑事件',
    '',
    '查看今日日志',
    '格式：宝宝今日日志',
    '',
    '查看本周统计',
    '格式：宝宝本周报告',
    '',
    '查看本月统计',
    '格式：宝宝本月报告',
    '',
    '做基础分析',
    '格式：宝宝分析: 最近夜醒是不是变多了',
  ].join('\n');
}

function getBabyInitReminderText() {
  return [
    '还没有初始化宝宝基础设置，请先发一次：',
    '',
    '宝宝初始化:',
    '姓名: 米粒',
    '出生日期: 2025-11-01',
    '性别: 女',
    '胎龄: 39+2',
    '出生体重kg: 3.2',
    '出生身高cm: 50',
    '过敏备注: 暂无',
    '医疗备注: 黄疸观察过',
  ].join('\n');
}

module.exports = {
  createBabyModule,
  buildReplyFromToolResult,
};
