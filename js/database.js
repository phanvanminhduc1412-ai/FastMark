/* =========================================================
   FASTMARK DATABASE
   IndexedDB wrapper · Promise-based · Schema versioned
   ========================================================= */
(function (global) {
  'use strict';

  const DB_NAME = 'FastMarkDB';
  const DB_VERSION = 1;

  /** Store definitions */
  const SCHEMA = {
    exams: {
      keyPath: 'id',
      indexes: [
        { name: 'subject',  keyPath: 'subject' },
        { name: 'grade',    keyPath: 'grade' },
        { name: 'createdAt', keyPath: 'createdAt' }
      ]
    },
    results: {
      keyPath: 'id',
      indexes: [
        { name: 'examId',   keyPath: 'examId' },
        { name: 'sbd',      keyPath: 'sbd' },
        { name: 'gradedAt', keyPath: 'gradedAt' },
        { name: 'status',   keyPath: 'status' }
      ]
    },
    classes: {
      keyPath: 'id',
      indexes: [
        { name: 'name', keyPath: 'name' },
        { name: 'grade', keyPath: 'grade' }
      ]
    },
    history: {
      keyPath: 'id',
      indexes: [
        { name: 'timestamp', keyPath: 'timestamp' },
        { name: 'type',      keyPath: 'type' }
      ]
    },
    settings: {
      keyPath: 'key'
    }
  };

  let dbPromise = null;

  /* ---------- Open ---------- */
  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        return reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        Object.entries(SCHEMA).forEach(([name, def]) => {
          if (!db.objectStoreNames.contains(name)) {
            const store = db.createObjectStore(name, { keyPath: def.keyPath });
            (def.indexes || []).forEach((idx) => {
              store.createIndex(idx.name, idx.keyPath, { unique: !!idx.unique });
            });
          }
        });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB.'));
      req.onblocked = () => reject(new Error('IndexedDB đang bị chặn. Đóng các tab khác.'));
    });
    return dbPromise;
  }

  /* ---------- Helpers ---------- */
  function tx(db, storeName, mode = 'readonly') {
    return db.transaction(storeName, mode).objectStore(storeName);
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function uid(prefix = 'id') {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  /* ---------- Generic CRUD ---------- */
  async function dbGet(storeName, key) {
    const db = await open();
    return reqToPromise(tx(db, storeName).get(key));
  }

  async function dbGetAll(storeName) {
    const db = await open();
    return reqToPromise(tx(db, storeName).getAll());
  }

  async function dbPut(storeName, value) {
    const db = await open();
    const store = tx(db, storeName, 'readwrite');
    await reqToPromise(store.put(value));
    return value;
  }

  async function dbAdd(storeName, value) {
    const db = await open();
    const store = tx(db, storeName, 'readwrite');
    await reqToPromise(store.add(value));
    return value;
  }

  async function dbDelete(storeName, key) {
    const db = await open();
    const store = tx(db, storeName, 'readwrite');
    await reqToPromise(store.delete(key));
    return true;
  }

  async function dbClear(storeName) {
    const db = await open();
    const store = tx(db, storeName, 'readwrite');
    await reqToPromise(store.clear());
    return true;
  }

  async function dbCount(storeName) {
    const db = await open();
    return reqToPromise(tx(db, storeName).count());
  }

  async function dbGetByIndex(storeName, indexName, value) {
    const db = await open();
    const index = tx(db, storeName).index(indexName);
    return reqToPromise(index.getAll(value));
  }

  /* ---------- Domain helpers ---------- */

  /* Exams */
  async function createExam(data) {
    const now = new Date().toISOString();
    const exam = {
      id: uid('exam'),
      name: data.name?.trim() || 'Đề không tên',
      subject: data.subject || '',
      grade: data.grade || '',
      year: data.year || '',
      description: data.description || '',
      createdAt: now,
      updatedAt: now,
      /** Mỗi mã đề có cấu hình đáp án + thang điểm riêng */
      codes: data.codes || [buildDefaultCode('101')],
      activeCodeId: data.codes?.[0]?.id || null
    };
    if (!exam.codes.length) exam.codes = [buildDefaultCode('101')];
    if (!exam.activeCodeId) exam.activeCodeId = exam.codes[0].id;
    await dbPut('exams', exam);
    await logHistory('exam.create', { examId: exam.id, name: exam.name });
    return exam;
  }

  function buildDefaultCode(codeName = '101') {
    return {
      id: uid('code'),
      name: codeName,
      /** Thứ tự câu gốc cho phần I (mảng index) — dùng khi hoán vị */
      part1Order: null,
      part1: {
        count: 40,
        answers: {},           // { "1": "A", ... }
        points: {}             // { "1": 0.25, ... }
      },
      part2: {
        count: 8,
        answers: {},           // { "1": ["D","S","D","S"], ... } — 4 ý a,b,c,d
        scoring: { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 }
      },
      part3: {
        count: 12,
        answers: {},           // { "1": "125", ... }
        points: {}
      }
    };
  }

  async function updateExam(examId, patch) {
    const exam = await dbGet('exams', examId);
    if (!exam) throw new Error('Không tìm thấy đề thi.');
    const updated = { ...exam, ...patch, updatedAt: new Date().toISOString() };
    await dbPut('exams', updated);
    await logHistory('exam.update', { examId, name: updated.name });
    return updated;
  }

  async function deleteExam(examId) {
    const exam = await dbGet('exams', examId);
    if (!exam) return false;
    // Xóa kết quả liên quan
    const results = await dbGetByIndex('results', 'examId', examId);
    for (const r of results) await dbDelete('results', r.id);
    await dbDelete('exams', examId);
    await logHistory('exam.delete', { examId, name: exam.name, resultsDeleted: results.length });
    return true;
  }

  /* Results */
  async function saveResult(result) {
    const now = new Date().toISOString();
    const record = {
      id: result.id || uid('res'),
      examId: result.examId,
      examName: result.examName || '',
      codeId: result.codeId || null,
      codeName: result.codeName || '',
      sbd: result.sbd || '',
      status: result.status || 'graded', // graded | needs_review | failed
      scores: result.scores || { part1: 0, part2: 0, part3: 0, total: 0 },
      details: result.details || null,
      imageData: result.imageData || null,  // Blob hoặc null
      gradedAt: now,
      edited: false,
      editHistory: []
    };
    await dbPut('results', record);
    await logHistory('result.save', { resultId: record.id, examId: record.examId, sbd: record.sbd });
    return record;
  }

  async function getResultsByExam(examId) {
    return dbGetByIndex('results', 'examId', examId);
  }

  /* History */
  async function logHistory(type, payload = {}) {
    const entry = {
      id: uid('hist'),
      type,
      payload,
      timestamp: new Date().toISOString()
    };
    try { await dbPut('history', entry); } catch (e) { /* không chặn luồng chính */ }
    return entry;
  }

  async function getRecentHistory(limit = 20) {
    const all = await dbGetAll('history');
    return all.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)).slice(0, limit);
  }

  /* Classes */
  async function saveClass(cls) {
    const now = new Date().toISOString();
    const record = {
      id: cls.id || uid('cls'),
      name: cls.name?.trim() || 'Lớp chưa đặt tên',
      grade: cls.grade || '',
      year: cls.year || '',
      note: cls.note || '',
      students: Array.isArray(cls.students) ? cls.students : [],
      createdAt: cls.createdAt || now,
      updatedAt: now
    };
    await dbPut('classes', record);
    await logHistory(cls.id ? 'class.update' : 'class.create', { classId: record.id, name: record.name });
    return record;
  }

  /* Backup / Restore */
  async function exportBackup() {
    const stores = ['exams', 'results', 'classes', 'history', 'settings'];
    const data = { meta: { app: 'FastMark', version: DB_VERSION, exportedAt: new Date().toISOString() }, stores: {} };
    for (const s of stores) {
      data.stores[s] = await dbGetAll(s);
    }
    return data;
  }

  async function importBackup(payload, { mode = 'replace' } = {}) {
    if (!payload || !payload.stores) throw new Error('File backup không hợp lệ.');
    const stores = ['exams', 'results', 'classes', 'history', 'settings'];
    for (const s of stores) {
      if (mode === 'replace') await dbClear(s);
      const items = payload.stores[s] || [];
      for (const item of items) {
        try { await dbPut(s, item); } catch (e) { /* skip item lỗi */ }
      }
    }
    return true;
  }

  /* Settings (db-backed, fallback localStorage) */
  async function getSetting(key, fallback = null) {
    try {
      const row = await dbGet('settings', key);
      return row ? row.value : fallback;
    } catch { return fallback; }
  }
  async function setSetting(key, value) {
    await dbPut('settings', { key, value });
    return true;
  }

  /* ---------- Public API ---------- */
  global.FastMarkDB = {
    open,
    uid,
    // Generic
    get: dbGet, getAll: dbGetAll, put: dbPut, add: dbAdd,
    delete: dbDelete, clear: dbClear, count: dbCount, getByIndex: dbGetByIndex,
    // Domain
    createExam, updateExam, deleteExam, buildDefaultCode,
    saveResult, getResultsByExam,
    saveClass,
    logHistory, getRecentHistory,
    exportBackup, importBackup,
    getSetting, setSetting,
    // Schema
    SCHEMA
  };
})(window);