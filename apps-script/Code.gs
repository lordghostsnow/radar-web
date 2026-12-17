/**
 * Radar API: the only way into the Radar Google Sheet.
 *
 * Deploy as a web app: Execute as "Me", Who has access "Anyone".
 * Every request must carry the token stored in Script Properties (RADAR_TOKEN).
 * Requests are POST with a text/plain JSON body: {action, token, ...}.
 *
 * Optional Script Properties:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID  -> instant Telegram alert on a pause
 *   ALERT_EMAIL                           -> backup email (defaults to your own)
 */

var TABS = { posts: 'posts', config: 'config', logs: 'logs' };

var POST_COLS = [
  'post_id', 'url', 'source', 'search_query', 'author_name', 'author_headline', 'author_url',
  'posted_rel', 'posted_at', 'captured_at', 'lang', 'text', 'is_hiring', 'tags', 'city',
  'contact_email', 'score', 'score_detail', 'screenshot_url', 'status', 'status_at', 'notes',
  'cv_gaps', 'seen_count', 'last_seen_at'
];
var CONFIG_COLS = ['key', 'value', 'updated_at'];
var LOG_COLS = ['at', 'type', 'alert_kind', 'page_path', 'detail', 'notified', 'posts_read', 'posts_sent', 'resolved_at'];

var STATUSES = ['inbox', 'kept', 'applied', 'interview', 'offer', 'rejected', 'archived'];
var SOURCES = ['feed', 'search', 'share'];
var LOG_TYPES = ['session_start', 'session_end', 'alert', 'alert_test', 'resume', 'error'];
var ALERT_KINDS = ['captcha', 'checkpoint', 'unusual_activity', 'logged_out', 'selectors'];
// Fields the extension may fill in on an existing row. Never status or notes.
var FILLABLE = ['url', 'source', 'search_query', 'author_name', 'author_headline', 'author_url', 'posted_rel',
  'posted_at', 'captured_at', 'lang', 'text', 'is_hiring', 'tags', 'city', 'contact_email', 'score',
  'score_detail', 'screenshot_url'];
var CONFIG_KEYS = ['skills', 'hiring_fr', 'hiring_en', 'cities', 'weights', 'threshold', 'search_queries', 'hours', 'caps'];
var MAX_TEXT = 5000;
var MAX_BATCH = 200;

// ---------------------------------------------------------------- setup

/** Run once from the editor. Creates the tabs and the token. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureTab_(ss, TABS.posts, POST_COLS);
  ensureTab_(ss, TABS.config, CONFIG_COLS);
  ensureTab_(ss, TABS.logs, LOG_COLS);
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('RADAR_TOKEN');
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('RADAR_TOKEN', token);
  }
  Logger.log('Radar token (paste it in the web app and the extension, keep it private): ' + token);
  return token;
}

/** Run from the editor to make a new token if the old one leaked. */
function rotateToken() {
  PropertiesService.getScriptProperties().deleteProperty('RADAR_TOKEN');
  return setup();
}

function ensureTab_(ss, name, cols) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  if (!header.join('')) {
    sh.getRange(1, 1, 1, cols.length).setValues([cols]);
  } else {
    var missing = cols.filter(function (c) { return header.indexOf(c) < 0; });
    if (missing.length) sh.getRange(1, header.length + 1, 1, missing.length).setValues([missing]);
  }
  sh.setFrozenRows(1);
  return sh;
}

// ---------------------------------------------------------------- entry points

function doGet(e) {
  var p = (e && e.parameter) || {};
  // A bare GET only says the deployment is alive. It returns no data.
  if (!p.action) return json_({ ok: true, data: { name: 'Radar API', version: 1 } });
  return json_(route_(p));
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_json' });
  }
  return json_(route_(body || {}));
}

function route_(req) {
  try {
    if (!checkToken_(req.token)) return { ok: false, error: 'unauthorized' };
    switch (req.action) {
      case 'listPosts': return { ok: true, data: listPosts_(req.status) };
      case 'upsertPosts': return { ok: true, data: withLock_(function () { return upsertPosts_(req.posts); }) };
      case 'updateStatus': return { ok: true, data: withLock_(function () { return updateStatus_(req); }) };
      case 'addShared': return { ok: true, data: withLock_(function () { return addShared_(req); }) };
      case 'getConfig': return { ok: true, data: getConfig_() };
      case 'setConfig': return { ok: true, data: withLock_(function () { return setConfig_(req.config); }) };
      case 'getStatus': return { ok: true, data: getStatus_() };
      case 'log': return { ok: true, data: withLock_(function () { return log_(req.entry); }) };
      case 'alert': return { ok: true, data: withLock_(function () { return alert_(req.entry || {}); }) };
      default: return { ok: false, error: 'unknown_action' };
    }
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(given) {
  var expected = PropertiesService.getScriptProperties().getProperty('RADAR_TOKEN');
  if (!expected || typeof given !== 'string' || given.length !== expected.length) return false;
  var diff = 0;
  for (var i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- table helpers

function table_(name, cols) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name) || ensureTab_(ss, name, cols);
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  var values = lastRow >= 1 && lastCol >= 1 ? sh.getRange(1, 1, lastRow, lastCol).getValues() : [[]];
  var header = values[0].map(String);
  if (cols.some(function (c) { return header.indexOf(c) < 0; })) {
    ensureTab_(ss, name, cols);
    return table_(name, cols);
  }
  var idx = {};
  header.forEach(function (h, i) { idx[h] = i; });
  return { sheet: sh, header: header, idx: idx, rows: values.slice(1) };
}

function rowToObj_(t, row) {
  var o = {};
  t.header.forEach(function (h, i) {
    if (!h) return;
    var v = row[i];
    o[h] = v instanceof Date ? v.toISOString() : v;
  });
  return o;
}

/** Stops text from LinkedIn being read as a formula by Sheets. */
function cell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') v = JSON.stringify(v);
  v = String(v);
  if (v.length > MAX_TEXT) v = v.slice(0, MAX_TEXT);
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function emptyCell_(v) {
  return v === '' || v === null || v === undefined;
}

function nowIso_() {
  return new Date().toISOString();
}

// ---------------------------------------------------------------- posts

function listPosts_(status) {
  var t = table_(TABS.posts, POST_COLS);
  var s = status || 'open';
  var out = [];
  var seen = {};
  for (var r = 0; r < t.rows.length; r++) {
    var row = t.rows[r];
    var id = String(row[t.idx.post_id] || '');
    if (!id || seen[id]) continue;
    seen[id] = true;
    var st = String(row[t.idx.status] || 'inbox');
    if (s === 'open' && st === 'archived') continue;
    if (s !== 'open' && s !== 'all' && st !== s) continue;
    out.push(rowToObj_(t, row));
  }
  return out;
}

function cleanPost_(p) {
  var o = {};
  FILLABLE.forEach(function (k) {
    if (p[k] === undefined || p[k] === null) return;
    var v = p[k];
    if (k === 'tags' && Array.isArray(v)) v = v.join(', ');
    if (k === 'score') v = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
    if (k === 'is_hiring') v = v === true || v === 'true' || v === 'TRUE';
    if (k === 'source' && SOURCES.indexOf(String(v)) < 0) v = 'feed';
    o[k] = v;
  });
  return o;
}

/** The extension's write. Adds new posts; on a known post_id only fills blanks. */
function upsertPosts_(posts) {
  if (!Array.isArray(posts)) throw new Error('posts must be a list');
  if (posts.length > MAX_BATCH) throw new Error('too many posts in one call (max ' + MAX_BATCH + ')');
  var t = table_(TABS.posts, POST_COLS);
  var byId = {};
  t.rows.forEach(function (row, i) {
    var id = String(row[t.idx.post_id] || '');
    if (id && byId[id] === undefined) byId[id] = i;
  });
  var now = nowIso_();
  var inserted = 0, updated = 0, skipped = 0;
  var changed = {};
  var newRows = [];
  var newIds = {};
  posts.forEach(function (raw) {
    var id = raw && String(raw.post_id || '').trim();
    if (!id) { skipped++; return; }
    var p = cleanPost_(raw);
    if (byId[id] !== undefined) {
      var row = t.rows[byId[id]];
      FILLABLE.forEach(function (k) {
        if (p[k] !== undefined && emptyCell_(row[t.idx[k]]) && !emptyCell_(p[k])) row[t.idx[k]] = cell_(p[k]);
      });
      row[t.idx.seen_count] = (Number(row[t.idx.seen_count]) || 1) + 1;
      row[t.idx.last_seen_at] = now;
      changed[byId[id]] = true;
      updated++;
    } else if (newIds[id] !== undefined) {
      var nr = newRows[newIds[id]];
      nr[t.idx.seen_count] = Number(nr[t.idx.seen_count]) + 1;
      updated++;
    } else {
      var fresh = t.header.map(function () { return ''; });
      FILLABLE.forEach(function (k) { if (p[k] !== undefined) fresh[t.idx[k]] = cell_(p[k]); });
      fresh[t.idx.post_id] = cell_(id);
      fresh[t.idx.status] = 'inbox';
      fresh[t.idx.status_at] = now;
      fresh[t.idx.seen_count] = 1;
      fresh[t.idx.last_seen_at] = now;
      if (emptyCell_(fresh[t.idx.captured_at])) fresh[t.idx.captured_at] = now;
      if (emptyCell_(fresh[t.idx.source])) fresh[t.idx.source] = 'feed';
      newIds[id] = newRows.length;
      newRows.push(fresh);
      inserted++;
    }
  });
  Object.keys(changed).forEach(function (i) {
    t.sheet.getRange(Number(i) + 2, 1, 1, t.header.length).setValues([t.rows[Number(i)]]);
  });
  if (newRows.length) t.sheet.getRange(t.rows.length + 2, 1, newRows.length, t.header.length).setValues(newRows);
  return { inserted: inserted, updated: updated, skipped: skipped };
}

function findRow_(t, id) {
  for (var i = 0; i < t.rows.length; i++) if (String(t.rows[i][t.idx.post_id]) === id) return i;
  return -1;
}

function updateStatus_(req) {
  var id = String(req.post_id || '');
  if (!id) throw new Error('post_id is required');
  var t = table_(TABS.posts, POST_COLS);
  var i = findRow_(t, id);
  if (i < 0) throw new Error('not_found');
  var row = t.rows[i];
  if (req.status !== undefined) {
    if (STATUSES.indexOf(req.status) < 0) throw new Error('bad_status');
    if (row[t.idx.status] !== req.status) {
      row[t.idx.status] = req.status;
      row[t.idx.status_at] = nowIso_();
    }
  }
  if (req.notes !== undefined) row[t.idx.notes] = cell_(req.notes);
  t.sheet.getRange(i + 2, 1, 1, t.header.length).setValues([row]);
  return rowToObj_(t, row);
}

/** A link shared from the phone. Same dedupe rule as the extension. */
function addShared_(req) {
  var id = String(req.post_id || '').trim();
  var url = String(req.url || '');
  if (!id) throw new Error('post_id is required');
  if (!/^https:\/\/([a-z0-9-]+\.)?(linkedin\.com|lnkd\.in)\//i.test(url)) throw new Error('not_linkedin');
  var t = table_(TABS.posts, POST_COLS);
  var i = findRow_(t, id);
  var now = nowIso_();
  if (i >= 0) {
    var row = t.rows[i];
    if (emptyCell_(row[t.idx.notes]) && req.note) row[t.idx.notes] = cell_(req.note);
    row[t.idx.seen_count] = (Number(row[t.idx.seen_count]) || 1) + 1;
    row[t.idx.last_seen_at] = now;
    t.sheet.getRange(i + 2, 1, 1, t.header.length).setValues([row]);
    return { post: rowToObj_(t, row), created: false };
  }
  var fresh = t.header.map(function () { return ''; });
  fresh[t.idx.post_id] = cell_(id);
  fresh[t.idx.url] = cell_(url);
  fresh[t.idx.source] = 'share';
  fresh[t.idx.captured_at] = now;
  fresh[t.idx.score] = 0;
  fresh[t.idx.status] = 'inbox';
  fresh[t.idx.status_at] = now;
  fresh[t.idx.notes] = cell_(req.note || '');
  fresh[t.idx.seen_count] = 1;
  fresh[t.idx.last_seen_at] = now;
  t.sheet.getRange(t.rows.length + 2, 1, 1, t.header.length).setValues([fresh]);
  return { post: rowToObj_(t, fresh), created: true };
}

// ---------------------------------------------------------------- config

function getConfig_() {
  var t = table_(TABS.config, CONFIG_COLS);
  var out = {};
  t.rows.forEach(function (row) {
    var k = String(row[t.idx.key] || '');
    if (!k) return;
    try {
      out[k] = JSON.parse(String(row[t.idx.value]));
    } catch (e) {
      out[k] = row[t.idx.value];
    }
  });
  return out;
}

function setConfig_(config) {
  if (!config || typeof config !== 'object') throw new Error('config is required');
  var t = table_(TABS.config, CONFIG_COLS);
  var now = nowIso_();
  var saved = [];
  CONFIG_KEYS.forEach(function (k) {
    if (config[k] === undefined) return;
    var value = JSON.stringify(config[k]);
    var i = -1;
    for (var r = 0; r < t.rows.length; r++) if (String(t.rows[r][t.idx.key]) === k) { i = r; break; }
    if (i >= 0) {
      t.rows[i][t.idx.value] = value;
      t.rows[i][t.idx.updated_at] = now;
      t.sheet.getRange(i + 2, 1, 1, t.header.length).setValues([t.rows[i]]);
    } else {
      var row = t.header.map(function () { return ''; });
      row[t.idx.key] = k;
      row[t.idx.value] = value;
      row[t.idx.updated_at] = now;
      t.sheet.getRange(t.rows.length + 2, 1, 1, t.header.length).setValues([row]);
      t.rows.push(row);
    }
    saved.push(k);
  });
  return { saved: saved };
}

// ---------------------------------------------------------------- extension status and alerts

function log_(entry) {
  entry = entry || {};
  var type = String(entry.type || '');
  if (LOG_TYPES.indexOf(type) < 0) throw new Error('bad_type');
  var t = table_(TABS.logs, LOG_COLS);
  var now = nowIso_();
  if (type === 'resume') {
    // Close every open alert.
    t.rows.forEach(function (row, i) {
      if (row[t.idx.type] === 'alert' && emptyCell_(row[t.idx.resolved_at])) {
        row[t.idx.resolved_at] = now;
        t.sheet.getRange(i + 2, 1, 1, t.header.length).setValues([row]);
      }
    });
  }
  var row = t.header.map(function () { return ''; });
  row[t.idx.at] = now;
  row[t.idx.type] = type;
  row[t.idx.alert_kind] = ALERT_KINDS.indexOf(entry.alert_kind) >= 0 ? entry.alert_kind : '';
  row[t.idx.page_path] = cell_(String(entry.page_path || '').slice(0, 300));
  row[t.idx.detail] = cell_(String(entry.detail || '').slice(0, 500));
  row[t.idx.notified] = cell_(Array.isArray(entry.notified) ? entry.notified.join(', ') : entry.notified || '');
  row[t.idx.posts_read] = Number(entry.posts_read) || 0;
  row[t.idx.posts_sent] = Number(entry.posts_sent) || 0;
  t.sheet.getRange(t.rows.length + 2, 1, 1, t.header.length).setValues([row]);
  return rowToObj_(t, row);
}

/**
 * Called by the extension the moment it stops on a captcha or warning
 * (entry.type 'alert'), or from its "Send test alert" button ('alert_test').
 * Sends Telegram and the backup email from here, so no secret lives in the
 * extension. The Chrome notification is shown by the extension itself.
 */
function alert_(entry) {
  var type = entry.type === 'alert_test' ? 'alert_test' : 'alert';
  var kind = ALERT_KINDS.indexOf(entry.alert_kind) >= 0 ? entry.alert_kind : 'checkpoint';
  var notified = Array.isArray(entry.notified) ? entry.notified.slice() : [];
  var text = (type === 'alert_test' ? '[Test] ' : '') + 'Radar paused: ' + kind.replace('_', ' ') +
    ' on LinkedIn (' + String(entry.page_path || '').slice(0, 120) + '). Sort it out in Chrome, then press Resume.';
  if (sendTelegram_(text)) notified.push('telegram');
  if (sendEmail_(text)) notified.push('email');
  return log_({
    type: type, alert_kind: kind, page_path: entry.page_path, detail: entry.detail,
    notified: notified, posts_read: entry.posts_read, posts_sent: entry.posts_sent
  });
}

function sendTelegram_(text) {
  var props = PropertiesService.getScriptProperties();
  var bot = props.getProperty('TELEGRAM_BOT_TOKEN');
  var chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (!bot || !chat) return false;
  try {
    var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + bot + '/sendMessage', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ chat_id: chat, text: text, disable_web_page_preview: true })
    });
    return res.getResponseCode() === 200;
  } catch (e) {
    return false;
  }
}

function sendEmail_(text) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ALERT_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return false;
    MailApp.sendEmail(to, 'Radar paused', text);
    return true;
  } catch (e) {
    return false;
  }
}

/** What the web app shows in its status chip and red banner. */
function getStatus_() {
  var t = table_(TABS.logs, LOG_COLS);
  var lastAlert = null, lastStart = null, lastEnd = null;
  for (var i = t.rows.length - 1; i >= 0; i--) {
    var row = t.rows[i];
    var type = row[t.idx.type];
    if (type === 'alert' && !lastAlert) lastAlert = row;
    if (type === 'session_start' && !lastStart) lastStart = row;
    if (type === 'session_end' && !lastEnd) lastEnd = row;
    if (lastAlert && lastStart && lastEnd) break;
  }
  var iso = function (v) { return v instanceof Date ? v.toISOString() : v ? String(v) : null; };
  var ms = function (row) { return row ? Date.parse(iso(row[t.idx.at])) || 0 : 0; };
  if (lastAlert && emptyCell_(lastAlert[t.idx.resolved_at])) {
    return {
      state: 'paused',
      alert: rowToObj_(t, lastAlert),
      last_session_at: iso(lastAlert[t.idx.at]),
      last_posts_read: Number(lastAlert[t.idx.posts_read]) || 0,
      last_posts_sent: Number(lastAlert[t.idx.posts_sent]) || 0
    };
  }
  var running = lastStart && ms(lastStart) > ms(lastEnd) && Date.now() - ms(lastStart) < 2 * 3600 * 1000;
  return {
    state: running ? 'running' : 'idle',
    alert: null,
    last_session_at: lastEnd ? iso(lastEnd[t.idx.at]) : lastStart ? iso(lastStart[t.idx.at]) : null,
    last_posts_read: lastEnd ? Number(lastEnd[t.idx.posts_read]) || 0 : null,
    last_posts_sent: lastEnd ? Number(lastEnd[t.idx.posts_sent]) || 0 : null
  };
}
