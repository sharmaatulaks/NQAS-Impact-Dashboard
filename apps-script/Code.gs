/**
 * NQAS Certification Impact Dashboard — Google Apps Script Web App
 *
 * Attach inside Google Sheet:
 *   Extensions -> Apps Script -> paste this file -> Deploy -> Web app
 *   Execute as: Me | Who has access: Anyone
 *
 * Architecture:
 * - Raw responses stay private in Google Drive ("Form Responses 1").
 * - Public GET (?action=snapshot) serves ONLY a pre-computed, non-text snapshot
 *   stored in a hidden sheet ("_Dashboard_Snapshot") + CacheService.
 * - Written open-text fields (Q37, Q38, Q57, Q58, Q59) are excluded from the
 *   public snapshot and returned ONLY to authenticated Admin requests.
 * - Refreshing from "Form Responses 1" runs ONLY when Admin triggers action=refresh.
 */

const CONFIG = {
  RESPONSE_SHEET_NAME: '', // Leave blank to auto-pick "Form Responses 1" or first form sheet
  SNAPSHOT_SHEET_NAME: '_Dashboard_Snapshot',
  CACHE_KEY: 'NQAS_PUBLIC_SNAPSHOT_V1',
  CACHE_TTL_SEC: 21600, // 6 hours
  ADMIN_KEY_PROP: 'NQAS_ADMIN_SECRET',
  DEFAULT_ADMIN_SECRET: 'Admin@2026', // Must match or override via Script Properties
  VERSION: '1.0.0'
};

const PATIENT_RATING_KEYS = [
  '9', '10', '11', '12', '13', '14', '15', '16', '17', '18',
  '19', '20', '21', '22', '23', '24', '25', '26', '27'
];

const STAFF_RATING_KEYS = [
  '8', '9', '10', '11', '12', '13', '14', '15', '16', '17',
  '18', '19', '20', '21', '22', '23', '24', '25', '26', '27',
  '28', '29', '30', '31', '32'
];

const STAFF_IMPACT_KEYS = [
  '33', '34', '35', '36', '37', '38', '39',
  '40', '41', '42', '43', '44', '45', '46'
];

function getAdminSecret_() {
  const props = PropertiesService.getScriptProperties();
  return props.getProperty(CONFIG.ADMIN_KEY_PROP) || CONFIG.DEFAULT_ADMIN_SECRET;
}

function isAuthorizedAdmin_(secret) {
  if (!secret) return false;
  return String(secret).trim() === String(getAdminSecret_()).trim();
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Public read endpoint (?action=snapshot) serves cached Drive snapshot ONLY.
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'snapshot').trim();

    if (action === 'ping') {
      return jsonResponse_({ ok: true, version: CONFIG.VERSION });
    }

    if (action === 'snapshot') {
      const snap = readPublicSnapshot_();
      return jsonResponse_(snap);
    }

    return jsonResponse_({ ok: false, error: 'Unsupported GET action.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Admin endpoint using text/plain JSON body (avoids CORS preflight issues).
 * Actions:
 *   - refresh: re-parses Form Responses sheet, writes _Dashboard_Snapshot, returns snapshot + admin feedback
 *   - feedback: verifies key and returns admin-only open-text responses
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();
    const adminKey = body.adminKey || '';

    if (!isAuthorizedAdmin_(adminKey)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: Invalid Admin Secret Key.' });
    }

    if (action === 'refresh') {
      const built = rebuildSnapshotFromSheet_();
      return jsonResponse_({
        ok: true,
        snapshot: built.publicSnapshot,
        feedback: built.adminFeedback
      });
    }

    if (action === 'feedback') {
      const built = rebuildSnapshotFromSheet_(true);
      return jsonResponse_({
        ok: true,
        feedback: built.adminFeedback,
        lastRefreshedAt: built.publicSnapshot.lastRefreshedAt
      });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function getResponseSheet_(ss) {
  if (CONFIG.RESPONSE_SHEET_NAME) {
    const named = ss.getSheetByName(CONFIG.RESPONSE_SHEET_NAME);
    if (named) return named;
  }
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    const n = sheets[i].getName();
    if (n !== CONFIG.SNAPSHOT_SHEET_NAME && /form responses/i.test(n)) {
      return sheets[i];
    }
  }
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName() !== CONFIG.SNAPSHOT_SHEET_NAME) return sheets[i];
  }
  throw new Error('No response sheet found.');
}

function getOrCreateSnapshotSheet_(ss) {
  let sh = ss.getSheetByName(CONFIG.SNAPSHOT_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.SNAPSHOT_SHEET_NAME);
    sh.hideSheet();
  }
  return sh;
}

function readPublicSnapshot_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(CONFIG.CACHE_KEY);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (_) {}
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const snapSheet = ss.getSheetByName(CONFIG.SNAPSHOT_SHEET_NAME);
  if (snapSheet && snapSheet.getLastRow() >= 1) {
    const colVals = snapSheet.getRange(1, 1, snapSheet.getLastRow(), 1).getValues();
    const raw = colVals.map(r => String(r[0] || '')).join('');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        putCacheSafe_(cache, CONFIG.CACHE_KEY, parsed);
        return parsed;
      } catch (_) {}
    }
  }

  // First-time bootstrap if snapshot does not exist yet
  return rebuildSnapshotFromSheet_().publicSnapshot;
}

function putCacheSafe_(cache, key, obj) {
  try {
    const s = JSON.stringify(obj);
    if (s.length < 95000) {
      cache.put(key, s, CONFIG.CACHE_TTL_SEC);
    }
  } catch (_) {}
}

/**
 * Extracts leading integer rating from Google Form grid labels like "4 - Good" or "5".
 */
function parseRatingValue_(val) {
  if (val === '' || val === null || val === undefined) return null;
  if (typeof val === 'number' && !isNaN(val)) return val;
  const m = String(val).trim().match(/^(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return (n >= 1 && n <= 5) ? n : null;
}

/**
 * Extracts grid row number like "12" from "BEFORE NQAS Certification Rating [12. Behaviour of CHO]".
 */
function extractBracketQuestionNum_(header) {
  const m = String(header).match(/\[\s*(\d+)\./);
  return m ? m[1] : '';
}

/**
 * Extracts standalone question number like "28" from "28. Did you have to spend...".
 */
function extractLeadQuestionNum_(header) {
  const m = String(header).trim().match(/^(\d+)\./);
  return m ? m[1] : '';
}

/**
 * Builds an index-based column map split cleanly at Section B ("1. Designation"),
 * eliminating collisions between identical Section A and Section B header names.
 */
function buildColumnMap_(headers) {
  let secBStart = -1;
  for (let i = 0; i < headers.length; i++) {
    if (/^\s*1\.\s*Designation/i.test(String(headers[i] || ''))) {
      secBStart = i;
      break;
    }
  }
  if (secBStart === -1) secBStart = headers.length;

  const map = {
    ts: 0,
    category: 1,
    secA: { single: {}, before: {}, after: {} },
    secB: { single: {}, before: {}, after: {}, impact: {} }
  };

  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i] || '').trim();
    const low = h.toLowerCase();
    if (low === 'timestamp') { map.ts = i; continue; }
    if (low.indexOf('select your category') === 0) { map.category = i; continue; }

    const isSecB = i >= secBStart;
    const target = isSecB ? map.secB : map.secA;

    if (low.indexOf('before nqas') === 0) {
      const qn = extractBracketQuestionNum_(h);
      if (qn) target.before[qn] = i;
    } else if (low.indexOf('after nqas') === 0) {
      const qn = extractBracketQuestionNum_(h);
      if (qn) target.after[qn] = i;
    } else if (isSecB && low.indexOf('impact statements') === 0) {
      const qn = extractBracketQuestionNum_(h);
      if (qn) target.impact[qn] = i;
    } else {
      const qn = extractLeadQuestionNum_(h);
      if (qn) target.single[qn] = i;
    }
  }
  return map;
}

function toIsoDate_(cellVal) {
  if (!cellVal) return '';
  const d = (cellVal instanceof Date) ? cellVal : new Date(cellVal);
  if (isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
}

function rebuildSnapshotFromSheet_(skipWrite) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getResponseSheet_(ss);
  const values = sheet.getDataRange().getValues();
  const headers = values.length ? values[0] : [];
  const colMap = buildColumnMap_(headers);

  const records = [];
  const feedback = [];

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || row.join('').trim() === '') continue;

    const catRaw = String(row[colMap.category] || '').trim();
    const isStaff = /section b|hospital staff/i.test(catRaw);
    const isPatient = /section a|patient|attendant/i.test(catRaw);
    if (!isStaff && !isPatient) continue;

    const dateIso = toIsoDate_(row[colMap.ts]);

    if (isPatient) {
      const s = colMap.secA.single;
      const before = {};
      const after = {};
      PATIENT_RATING_KEYS.forEach(k => {
        const bv = colMap.secA.before[k] !== undefined ? parseRatingValue_(row[colMap.secA.before[k]]) : null;
        const av = colMap.secA.after[k] !== undefined ? parseRatingValue_(row[colMap.secA.after[k]]) : null;
        if (bv !== null) before[k] = bv;
        if (av !== null) after[k] = av;
      });

      const servicesRaw = s['6'] !== undefined ? String(row[s['6']] || '').trim() : '';
      const services = servicesRaw ? servicesRaw.split(/\s*,\s*/).filter(Boolean) : [];

      records.push({
        sec: 'A',
        dt: dateIso,
        age: s['1'] !== undefined ? String(row[s['1']] || '').trim() : '',
        gen: s['2'] !== undefined ? String(row[s['2']] || '').trim() : '',
        edu: s['3'] !== undefined ? String(row[s['3']] || '').trim() : '',
        res: s['4'] !== undefined ? String(row[s['4']] || '').trim() : '',
        role: s['5'] !== undefined ? String(row[s['5']] || '').trim() : '',
        srv: services,
        vis: s['7'] !== undefined ? String(row[s['7']] || '').trim() : '',
        pre: s['8'] !== undefined ? String(row[s['8']] || '').trim() : '',
        bef: before,
        aft: after,
        q28: s['28'] !== undefined ? String(row[s['28']] || '').trim() : '',
        q29: s['29'] !== undefined ? String(row[s['29']] || '').trim() : '',
        q30: s['30'] !== undefined ? String(row[s['30']] || '').trim() : '',
        q31: s['31'] !== undefined ? String(row[s['31']] || '').trim() : '',
        q32: s['32'] !== undefined ? String(row[s['32']] || '').trim() : '',
        q33: s['33'] !== undefined ? String(row[s['33']] || '').trim() : '',
        q34: s['34'] !== undefined ? String(row[s['34']] || '').trim() : '',
        q35: s['35'] !== undefined ? String(row[s['35']] || '').trim() : '',
        q36: s['36'] !== undefined ? String(row[s['36']] || '').trim() : ''
      });

      const q37 = s['37'] !== undefined ? String(row[s['37']] || '').trim() : '';
      const q38 = s['38'] !== undefined ? String(row[s['38']] || '').trim() : '';
      if (q37 || q38) {
        feedback.push({
          sec: 'A',
          dt: dateIso,
          profile: [s['5'] !== undefined ? row[s['5']] : '', s['4'] !== undefined ? row[s['4']] : ''].filter(Boolean).join(' · '),
          improved: q37,
          needsWork: q38
        });
      }
    } else {
      const s = colMap.secB.single;
      const before = {};
      const after = {};
      const impact = {};
      STAFF_RATING_KEYS.forEach(k => {
        const bv = colMap.secB.before[k] !== undefined ? parseRatingValue_(row[colMap.secB.before[k]]) : null;
        const av = colMap.secB.after[k] !== undefined ? parseRatingValue_(row[colMap.secB.after[k]]) : null;
        if (bv !== null) before[k] = bv;
        if (av !== null) after[k] = av;
      });
      STAFF_IMPACT_KEYS.forEach(k => {
        const iv = colMap.secB.impact[k] !== undefined ? parseRatingValue_(row[colMap.secB.impact[k]]) : null;
        if (iv !== null) impact[k] = iv;
      });

      const desig = s['1'] !== undefined ? String(row[s['1']] || '').trim() : '';
      records.push({
        sec: 'B',
        dt: dateIso,
        desig: desig,
        gen: s['2'] !== undefined ? String(row[s['2']] || '').trim() : '',
        yrs: s['3'] !== undefined ? String(row[s['3']] || '').trim() : '',
        emp: s['4'] !== undefined ? String(row[s['4']] || '').trim() : '',
        pre: s['5'] !== undefined ? String(row[s['5']] || '').trim() : '',
        inv: s['6'] !== undefined ? String(row[s['6']] || '').trim() : '',
        trn: s['7'] !== undefined ? String(row[s['7']] || '').trim() : '',
        bef: before,
        aft: after,
        imp: impact,
        q47: s['47'] !== undefined ? String(row[s['47']] || '').trim() : '',
        q48: s['48'] !== undefined ? String(row[s['48']] || '').trim() : '',
        q49: s['49'] !== undefined ? String(row[s['49']] || '').trim() : '',
        q50: s['50'] !== undefined ? String(row[s['50']] || '').trim() : '',
        q51: s['51'] !== undefined ? String(row[s['51']] || '').trim() : '',
        q52: s['52'] !== undefined ? String(row[s['52']] || '').trim() : '',
        q53: s['53'] !== undefined ? String(row[s['53']] || '').trim() : '',
        q54: s['54'] !== undefined ? String(row[s['54']] || '').trim() : '',
        q55: s['55'] !== undefined ? String(row[s['55']] || '').trim() : '',
        q56: s['56'] !== undefined ? String(row[s['56']] || '').trim() : ''
      });

      const q57 = s['57'] !== undefined ? String(row[s['57']] || '').trim() : '';
      const q58 = s['58'] !== undefined ? String(row[s['58']] || '').trim() : '';
      const q59 = s['59'] !== undefined ? String(row[s['59']] || '').trim() : '';
      if (q57 || q58 || q59) {
        feedback.push({
          sec: 'B',
          dt: dateIso,
          profile: desig || 'Staff',
          positive: q57,
          challenge: q58,
          suggestion: q59
        });
      }
    }
  }

  const nowIso = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
  const publicSnapshot = {
    ok: true,
    version: CONFIG.VERSION,
    lastRefreshedAt: nowIso,
    totalResponses: records.length,
    records: records // Sanitized categorical/numeric records ONLY (no free-text Q37/38/57/58/59)
  };

  if (!skipWrite) {
    const snapSheet = getOrCreateSnapshotSheet_(ss);
    const jsonStr = JSON.stringify(publicSnapshot);
    snapSheet.clearContents();
    const chunkSize = 40000;
    const rowsToWrite = [];
    for (let pos = 0; pos < jsonStr.length; pos += chunkSize) {
      rowsToWrite.push([jsonStr.slice(pos, pos + chunkSize)]);
    }
    if (!rowsToWrite.length) rowsToWrite.push(['{}']);
    snapSheet.getRange(1, 1, rowsToWrite.length, 1).setValues(rowsToWrite);
    putCacheSafe_(CacheService.getScriptCache(), CONFIG.CACHE_KEY, publicSnapshot);
  }

  return { publicSnapshot: publicSnapshot, adminFeedback: feedback };
}
