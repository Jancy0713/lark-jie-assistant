const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const RAW_MESSAGES_FILE = path.join(DATA_DIR, 'raw-messages.jsonl');
const ITEMS_FILE = path.join(DATA_DIR, 'items.jsonl');
const REPORTS_DIR = path.join(DATA_DIR, 'reports');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const BABY_DIR = path.join(DATA_DIR, 'baby');
const BABY_EVENTS_FILE = path.join(BABY_DIR, 'events.jsonl');
const BABY_DAILY_FILE = path.join(BABY_DIR, 'daily.jsonl');
const BABY_REPORTS_DIR = path.join(BABY_DIR, 'reports');
const BABY_PROFILES_FILE = path.join(BABY_DIR, 'profiles.json');
const HEALTH_DIR = path.join(DATA_DIR, 'health');
const HEALTH_EVENTS_FILE = path.join(HEALTH_DIR, 'events.jsonl');
const HEALTH_PROFILE_FILE = path.join(HEALTH_DIR, 'profile.json');
const HEALTH_DAILY_TABLE_MD_FILE = path.join(HEALTH_DIR, 'daily-table.md');

function ensureDataDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.mkdirSync(BABY_DIR, { recursive: true });
  fs.mkdirSync(BABY_REPORTS_DIR, { recursive: true });
  fs.mkdirSync(HEALTH_DIR, { recursive: true });
}

function appendJsonLine(filePath, value) {
  ensureDataDirs();
  fs.appendFileSync(filePath, `${JSON.stringify(value)}\n`, 'utf8');
}

function readJsonLines(filePath) {
  if (!fs.existsSync(filePath)) {
    return [];
  }

  return fs
    .readFileSync(filePath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        return null;
      }
    })
    .filter(Boolean);
}

function appendRawMessage(record) {
  appendJsonLine(RAW_MESSAGES_FILE, record);
}

function appendItem(record) {
  appendJsonLine(ITEMS_FILE, record);
}

function listItems(filter = {}) {
  const items = readJsonLines(ITEMS_FILE);

  return items.filter((item) => {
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
}

function updateItems(updateFn) {
  ensureDataDirs();
  const items = readJsonLines(ITEMS_FILE);
  const updated = items.map((item) => updateFn(item) || item);
  fs.writeFileSync(
    ITEMS_FILE,
    updated.map((item) => JSON.stringify(item)).join('\n') +
      (updated.length > 0 ? '\n' : ''),
    'utf8'
  );
  return updated;
}

function getReportPath(dateKey) {
  ensureDataDirs();
  return path.join(REPORTS_DIR, `${dateKey}.md`);
}

function readState() {
  ensureDataDirs();

  if (!fs.existsSync(STATE_FILE)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch (error) {
    return {};
  }
}

function writeState(state) {
  ensureDataDirs();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function appendBabyEvent(record) {
  appendJsonLine(BABY_EVENTS_FILE, record);
}

function listBabyEvents(filter = {}) {
  const events = readJsonLines(BABY_EVENTS_FILE);

  return events.filter((event) => {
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
}

function updateBabyEvents(updateFn) {
  ensureDataDirs();
  const events = readJsonLines(BABY_EVENTS_FILE);
  const updated = events.map((event) => updateFn(event) || event);

  fs.writeFileSync(
    BABY_EVENTS_FILE,
    updated.map((item) => JSON.stringify(item)).join('\n') +
      (updated.length > 0 ? '\n' : ''),
    'utf8'
  );

  return updated;
}

function listBabyDailyRecords(filter = {}) {
  const records = readJsonLines(BABY_DAILY_FILE);

  return records.filter((record) => {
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
}

function upsertBabyDailyRecord(record) {
  ensureDataDirs();
  const records = readJsonLines(BABY_DAILY_FILE);
  const nextRecords = [];
  let replaced = false;

  for (const existing of records) {
    if (
      existing.chat_id === record.chat_id &&
      existing.date_key === record.date_key
    ) {
      nextRecords.push(record);
      replaced = true;
      continue;
    }

    nextRecords.push(existing);
  }

  if (!replaced) {
    nextRecords.push(record);
  }

  fs.writeFileSync(
    BABY_DAILY_FILE,
    nextRecords.map((item) => JSON.stringify(item)).join('\n') +
      (nextRecords.length > 0 ? '\n' : ''),
    'utf8'
  );

  return record;
}

function clearBabyDataByChatId(chatId) {
  if (!chatId) return;

  ensureDataDirs();
  
  // Clear events
  if (fs.existsSync(BABY_EVENTS_FILE)) {
    const events = readJsonLines(BABY_EVENTS_FILE);
    const retainedEvents = events.filter((e) => e.chat_id !== chatId);
    fs.writeFileSync(
      BABY_EVENTS_FILE,
      retainedEvents.map((item) => JSON.stringify(item)).join('\n') +
        (retainedEvents.length > 0 ? '\n' : ''),
      'utf8'
    );
  }

  // Clear daily records
  if (fs.existsSync(BABY_DAILY_FILE)) {
    const records = readJsonLines(BABY_DAILY_FILE);
    const retainedRecords = records.filter((r) => r.chat_id !== chatId);
    fs.writeFileSync(
      BABY_DAILY_FILE,
      retainedRecords.map((item) => JSON.stringify(item)).join('\n') +
        (retainedRecords.length > 0 ? '\n' : ''),
      'utf8'
    );
  }
}

function readBabyProfiles() {
  ensureDataDirs();

  if (!fs.existsSync(BABY_PROFILES_FILE)) {
    return {};
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(BABY_PROFILES_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
}

function getBabyProfile(chatId) {
  if (!chatId) {
    return null;
  }

  const profiles = readBabyProfiles();
  const profile = profiles[chatId];
  return profile && typeof profile === 'object' ? profile : null;
}

function upsertBabyProfile(chatId, profile) {
  ensureDataDirs();
  const profiles = readBabyProfiles();
  profiles[chatId] = profile;
  fs.writeFileSync(BABY_PROFILES_FILE, JSON.stringify(profiles, null, 2), 'utf8');
  return profile;
}

function appendHealthEvent(record) {
  appendJsonLine(HEALTH_EVENTS_FILE, record);
}

function listHealthEvents(filter = {}) {
  const events = readJsonLines(HEALTH_EVENTS_FILE);

  return events.filter((event) => {
    if (filter.chatId && event.chat_id && event.chat_id !== filter.chatId) {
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

    if (filter.type && event.type !== filter.type) {
      return false;
    }

    return true;
  });
}

function readHealthProfile() {
  ensureDataDirs();

  if (!fs.existsSync(HEALTH_PROFILE_FILE)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(HEALTH_PROFILE_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (error) {
    return null;
  }
}

function writeHealthProfile(profile) {
  ensureDataDirs();
  fs.writeFileSync(HEALTH_PROFILE_FILE, JSON.stringify(profile, null, 2), 'utf8');
  return profile;
}

function writeHealthTables({ markdown }) {
  ensureDataDirs();
  fs.writeFileSync(HEALTH_DAILY_TABLE_MD_FILE, String(markdown || ''), 'utf8');
}

module.exports = {
  DATA_DIR,
  RAW_MESSAGES_FILE,
  ITEMS_FILE,
  REPORTS_DIR,
  STATE_FILE,
  BABY_DIR,
  BABY_EVENTS_FILE,
  BABY_DAILY_FILE,
  BABY_REPORTS_DIR,
  BABY_PROFILES_FILE,
  HEALTH_DIR,
  HEALTH_EVENTS_FILE,
  HEALTH_PROFILE_FILE,
  HEALTH_DAILY_TABLE_MD_FILE,
  ensureDataDirs,
  appendRawMessage,
  appendItem,
  listItems,
  updateItems,
  readJsonLines,
  getReportPath,
  readState,
  writeState,
  appendBabyEvent,
  listBabyEvents,
  updateBabyEvents,
  listBabyDailyRecords,
  upsertBabyDailyRecord,
  getBabyProfile,
  upsertBabyProfile,
  clearBabyDataByChatId,
  appendHealthEvent,
  listHealthEvents,
  readHealthProfile,
  writeHealthProfile,
  writeHealthTables,
};
