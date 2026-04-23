#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const {
  readJsonLines,
  RAW_MESSAGES_FILE,
  ITEMS_FILE,
  getReportPath,
} = require('../lib/storage');

const inputDate = process.argv[2] || todayKey();
const rawMessages = readJsonLines(RAW_MESSAGES_FILE).filter((item) =>
  String(item.created_at || '').startsWith(inputDate)
);
const items = readJsonLines(ITEMS_FILE).filter((item) =>
  String(item.created_at || '').startsWith(inputDate)
);

const ideas = items.filter((item) => item.category === 'idea');
const todos = items.filter(
  (item) => item.category === 'todo' && item.status !== 'archived'
);
const archived = items.filter((item) => item.status === 'archived');
const references = items.filter((item) => item.category === 'reference');
const notes = items.filter((item) => item.category === 'notes');

const lines = [
  `# 每日汇报 - ${inputDate}`,
  '',
  '## 概览',
  `- 原始消息数：${rawMessages.length}`,
  `- 新增 idea：${ideas.length}`,
  `- 新增 todo：${todos.length}`,
  `- 新增 notes：${notes.length}`,
  `- 新增 reference：${references.length}`,
  `- 当日归档：${archived.length}`,
  '',
  '## Ideas',
  ...renderItems(ideas),
  '',
  '## Todos',
  ...renderItems(todos),
  '',
  '## Notes',
  ...renderItems(notes),
  '',
  '## References',
  ...renderItems(references),
  '',
  '## Archived',
  ...renderItems(archived),
  '',
  '## Raw Messages Snapshot',
  ...renderRawMessages(rawMessages),
  '',
  '## 使用建议',
  '- 查看使用说明：`使用说明`',
  '- 保存灵感：`idea: 你的点子`',
  '- 记录待办：`todo: 你的任务`',
  '- 记录备注：`note: 你的原文或背景`',
  '- 记录参考资料：`reference: 资料结论`',
  '- 查看灵感：`灵感列表`',
  '- 查看待办：`待办记录`',
  '- 归档完成项：`archive 关键词`',
  '- 手动查看当天汇报：`今日日报`',
  '',
];

const output = lines.join('\n');
const reportPath = getReportPath(inputDate);
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, output, 'utf8');
process.stdout.write(output);

function renderItems(items) {
  if (items.length === 0) {
    return ['- 无'];
  }

  return items.map((item) => {
    const title = item.title || '未命名';
    const summary = item.summary || item.content || '';
    return `- [${item.id}] ${title}：${summary}`;
  });
}

function renderRawMessages(messages) {
  if (messages.length === 0) {
    return ['- 无'];
  }

  return messages.slice(-10).map((message) => {
    const text = String(message.text || '').replace(/\s+/g, ' ').slice(0, 120);
    return `- ${message.created_at} ${text}`;
  });
}

function todayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
