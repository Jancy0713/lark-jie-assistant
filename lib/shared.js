const crypto = require('node:crypto');

function buildTitleFromText(text) {
  return String(text || '').replace(/\s+/g, ' ').slice(0, 24);
}

function createRecordId(prefix) {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function getCurrentTimeParts(timezone) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date());
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value])
  );

  return {
    dateKey: `${values.year}-${values.month}-${values.day}`,
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

function parseHermesJsonObject(text) {
  // 预处理：统一换行符、剥离 markdown 代码块标记
  const cleaned = stripMarkdownCodeBlocks(String(text || '').replace(/\r\n?/g, '\n').trim());
  if (!cleaned) {
    return null;
  }

  // 1. 尝试直接解析
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    // 2. 尝试自动补全截断的 JSON（大模型输出被截断常见的问题）
    const repaired = tryRepairTruncatedJson(cleaned);
    if (repaired) {
      return repaired;
    }

    // 3. 收集所有 { 和 } 的位置
    const startIndices = [];
    const endIndices = [];

    for (let i = 0; i < cleaned.length; i++) {
      if (cleaned[i] === '{') startIndices.push(i);
      if (cleaned[i] === '}') endIndices.push(i);
    }

    if (startIndices.length === 0 || endIndices.length === 0) {
      return null;
    }

    // 4. 策略：找出所有可解析的 JSON 候选，按质量评分取最优
    //    质量标准：包含 intent 字段 > 字段数量多 > 字符串长度长
    let bestCandidate = null;
    let bestScore = -1;

    for (let i = 0; i < startIndices.length; i++) {
      for (let j = endIndices.length - 1; j >= 0; j--) {
        const start = startIndices[i];
        const end = endIndices[j];

        if (end <= start) continue;

        const candidate = cleaned.slice(start, end + 1);
        try {
          const parsed = JSON.parse(candidate);
          if (parsed && typeof parsed === 'object') {
            const score = scoreJsonCandidate(parsed, candidate.length);
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = parsed;
            }
          }
        } catch (e) {
          // 继续尝试其他组合
        }
      }
    }

    if (!bestCandidate) {
      console.warn('[Shared] parseHermesJsonObject failed to find a valid candidate in:', cleaned.slice(0, 500));
    }
    return bestCandidate;
  }
}

function scoreJsonCandidate(parsed, length) {
  let score = 0;
  // 包含 intent 字段是最高优先
  if (parsed.intent) score += 10000;
  // 包含 tool_call 字段次优先
  if (parsed.tool_call) score += 5000;
  // 包含 summary 字段（parser 输出）
  if (parsed.summary) score += 5000;
  // 字段数量越多越好
  score += Object.keys(parsed).length * 100;
  // 字符串长度越长越可能是完整对象
  score += Math.min(length, 2000);
  return score;
}

/**
 * 尝试修复被截断的 JSON
 * 常见场景：大模型输出时末尾的 } 被截掉，或者前面有垃圾文本
 */
function tryRepairTruncatedJson(text) {
  // 找到第一个 { 的位置
  const firstBrace = text.indexOf('{');
  if (firstBrace === -1) return null;

  let candidate = text.slice(firstBrace);

  // 统计未闭合的括号数量
  let openCount = 0;
  for (const ch of candidate) {
    if (ch === '{') openCount++;
    if (ch === '}') openCount--;
  }

  // 如果有未闭合的 {，尝试补全
  if (openCount > 0 && openCount <= 3) {
    candidate += '}'.repeat(openCount);
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch (e) {
      // 补全后仍然无法解析，放弃
    }
  }

  return null;
}

function stripMarkdownCodeBlocks(text) {
  return text
    .split('\n')
    .filter((line) => !/^\s*```\s*(json)?\s*$/i.test(line))
    .join('\n')
    .trim();
}

function normalizeStringArray(value, limit = 3) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => String(entry || '').trim())
    .filter(Boolean)
    .slice(0, limit);
}

function normalizeNullableNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeObjectArray(value, limit = 10) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item) => item && typeof item === 'object').slice(0, limit);
}

function mergeUniqueStrings(target, values) {
  if (!Array.isArray(target) || !Array.isArray(values)) {
    return target;
  }

  for (const value of values) {
    const text = String(value || '').trim();
    if (!text) {
      continue;
    }

    if (!target.includes(text)) {
      target.push(text);
    }
  }

  return target;
}

function mergeObjectEntries(target, values) {
  if (!Array.isArray(target) || !Array.isArray(values)) {
    return target;
  }

  for (const value of values) {
    if (!value || typeof value !== 'object') {
      continue;
    }

    target.push(value);
  }

  return target;
}

function extractMlValue(text, pattern) {
  const match = String(text || '').match(pattern);
  if (!match) {
    return null;
  }

  const value = Number(match[2]);
  return Number.isFinite(value) ? value : null;
}

function extractNullableDecimal(text, pattern) {
  const match = String(text || '').match(pattern);
  if (!match) {
    return null;
  }

  const value = Number(match[2]);
  return Number.isFinite(value) ? value : null;
}

function extractCountValue(text, pattern) {
  const match = String(text || '').match(pattern);
  if (!match) {
    return null;
  }

  const value = Number(match[2]);
  return Number.isFinite(value) ? value : null;
}

function extractKeywordMatches(text, keywords) {
  const source = String(text || '');
  const matches = [];

  for (const keyword of keywords) {
    if (source.includes(keyword)) {
      matches.push(keyword);
    }
  }

  return matches;
}

function extractFirstKeywordMatch(text, keywords) {
  const source = String(text || '');
  for (const keyword of keywords) {
    if (source.includes(keyword)) {
      return keyword;
    }
  }

  return '';
}

function normalizeHermesCLIOutput(output) {
  const cleaned = String(output || '')
    .replace(/\r\n?/g, '\n')  // 统一换行符（修复 stdout/stderr 混合 \r\n 和 \n 导致去重失败）
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) {
        return false;
      }

      if (line.startsWith('Session ID:') || line.startsWith('session_id:')) {
        return false;
      }

      if (line.includes('Hermes')) {
        return false;
      }

      if (/^[╭╰─│┌┐└┘├┤┬┴┼⚕\s]+$/.test(line)) {
        return false;
      }

      // 过滤 markdown 代码块标记 (```json / ```)
      if (/^```\s*(json)?\s*$/i.test(line)) {
        return false;
      }

      // 过滤 Thinking... 等无意义前缀行
      if (/^Thinking\.{0,3}$/i.test(line)) {
        return false;
      }

      return true;
    })
    .join('\n')
    .trim();

  return normalizeReplyText(cleaned);
}

function normalizeReplyText(value) {
  const text = dedupeRepeatedReplyContent(String(value || '').trim());
  return text || 'Hermes 没有返回可用内容。';
}

function dedupeRepeatedReplyContent(value) {
  // 先统一换行符再做对比
  const text = String(value || '').replace(/\r\n?/g, '\n').trim();
  if (!text) {
    return '';
  }

  const normalized = text
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
  const lines = normalized.split('\n');
  if (lines.length >= 2 && lines.length % 2 === 0) {
    const half = lines.length / 2;
    const firstHalf = lines.slice(0, half).join('\n').trim();
    const secondHalf = lines.slice(half).join('\n').trim();
    if (firstHalf && firstHalf === secondHalf) {
      return firstHalf;
    }
  }

  return normalized;
}

function shiftDateKey(dateKey, deltaDays) {
  const [year, month, day] = String(dateKey)
    .split('-')
    .map((value) => Number(value));
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + deltaDays);

  const nextYear = date.getUTCFullYear();
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, '0');
  const nextDay = String(date.getUTCDate()).padStart(2, '0');
  return `${nextYear}-${nextMonth}-${nextDay}`;
}

module.exports = {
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
};
