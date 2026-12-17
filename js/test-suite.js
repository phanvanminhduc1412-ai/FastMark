/* =========================================================
   FASTMARK TEST SUITE
   Chạy unit test logic tính điểm + OMR + DB
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const GR = global.FastMarkGrading;
  const { escapeHtml, toast } = global.FastMarkUI;

  /* ---------- Test helpers ---------- */
  let passed = 0, failed = 0, logs = [];

  function assert(cond, name, detail = '') {
    if (cond) { passed++; logs.push({ status: 'pass', name, detail }); }
    else { failed++; logs.push({ status: 'fail', name, detail }); }
  }
  function eq(a, b, name) {
    const ok = JSON.stringify(a) === JSON.stringify(b);
    assert(ok, name, ok ? `${a}` : `expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
  }
  function near(a, b, name, eps = 0.001) {
    const ok = Math.abs(a - b) < eps;
    assert(ok, name, ok ? `${a}` : `expected ≈${b}, got ${a}`);
  }

  /* ---------- Test cases ---------- */
  function testNormalizeShortAnswer() {
    eq(GR.normalizeShortAnswer('125'), '125', 'Normalize: số nguyên');
    eq(GR.normalizeShortAnswer(' 125 '), '125', 'Normalize: trim khoảng trắng');
    eq(GR.normalizeShortAnswer('3,14'), '3.14', 'Normalize: dấu phẩy → dấu chấm');
    eq(GR.normalizeShortAnswer('−25'), '-25', 'Normalize: dấu trừ Unicode → ASCII');
    eq(GR.normalizeShortAnswer('-25'), '-25', 'Normalize: số âm giữ nguyên');
    eq(GR.normalizeShortAnswer('0125'), '125', 'Normalize: bỏ số 0 đầu');
    eq(GR.normalizeShortAnswer('0.5'), '0.5', 'Normalize: giữ 0 trước dấu chấm');
    eq(GR.normalizeShortAnswer(''), '', 'Normalize: chuỗi rỗng');
    eq(GR.normalizeShortAnswer(null), '', 'Normalize: null');
  }

  function testGradePart1() {
    const code = {
      part1: {
        count: 3,
        answers: { 1: 'A', 2: 'B', 3: 'C' },
        points: { 1: 0.25, 2: 0.5, 3: 0.25 }
      },
      part2: { count: 0, answers: {}, scoring: {} },
      part3: { count: 0, answers: {}, points: {} }
    };
    const sub = {
      part1: [
        { q: 1, answer: 'A', status: 'ok' },
        { q: 2, answer: 'D', status: 'ok' },
        { q: 3, answer: null, status: 'blank' }
      ],
      part2: [], part3: []
    };
    const g = GR.gradeSubmission(sub, code);
    eq(g.part1.correct, 1, 'Part1: 1 câu đúng');
    eq(g.part1.wrong, 1, 'Part1: 1 câu sai');
    eq(g.part1.blank, 1, 'Part1: 1 câu bỏ trống');
    near(g.part1.score, 0.25, 'Part1: điểm = 0.25');
    near(g.part1.max, 1.0, 'Part1: max = 1.0');
  }

  function testGradePart2() {
    const code = {
      part1: { count: 0, answers: {}, points: {} },
      part2: {
        count: 1,
        answers: { 1: ['D', 'S', 'D', 'S'] },
        scoring: { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 }
      },
      part3: { count: 0, answers: {}, points: {} }
    };
    // HS đúng 2/4 ý
    const sub = {
      part1: [],
      part2: [{
        q: 1, subs: [
          { sub: 0, answer: 'D', status: 'ok' }, // đúng
          { sub: 1, answer: 'S', status: 'ok' }, // đúng
          { sub: 2, answer: 'S', status: 'ok' }, // sai
          { sub: 3, answer: 'D', status: 'ok' }  // sai
        ]
      }],
      part3: []
    };
    const g = GR.gradeSubmission(sub, code);
    eq(g.part2.details[0].correctSubs, 2, 'Part2: 2 ý đúng');
    near(g.part2.score, 0.25, 'Part2: điểm 2 ý = 0.25');
    near(g.part2.max, 1.0, 'Part2: max = 1.0');
  }

  function testGradePart3() {
    const code = {
      part1: { count: 0, answers: {}, points: {} },
      part2: { count: 0, answers: {}, scoring: {} },
      part3: {
        count: 3,
        answers: { 1: '125', 2: '-25', 3: '3.14' },
        points: { 1: 0.25, 2: 0.25, 3: 0.25 }
      }
    };
    const sub = {
      part1: [], part2: [],
      part3: [
        { q: 1, answer: '125', status: 'ok' },
        { q: 2, answer: '−25', status: 'ok' },  // Unicode minus
        { q: 3, answer: '3,14', status: 'ok' }  // comma
      ]
    };
    const g = GR.gradeSubmission(sub, code);
    eq(g.part3.correct, 3, 'Part3: 3 câu đúng (kể cả −25 và 3,14)');
    near(g.part3.score, 0.75, 'Part3: điểm 0.75');
  }

  function testUncertainReview() {
    const code = {
      part1: { count: 1, answers: { 1: 'A' }, points: { 1: 0.25 } },
      part2: { count: 0, answers: {}, scoring: {} },
      part3: { count: 0, answers: {}, points: {} }
    };
    const sub = {
      part1: [{ q: 1, answer: null, status: 'uncertain' }],
      part2: [], part3: []
    };
    const g = GR.gradeSubmission(sub, code);
    eq(g.part1.review, 1, 'Uncertain: đánh dấu cần review');
    assert(g.needsReview === true, 'Uncertain: needsReview = true');
    eq(g.part1.score, 0, 'Uncertain: không tính điểm');
  }

  function testMultiAnswer() {
    const code = {
      part1: { count: 1, answers: { 1: 'A' }, points: { 1: 0.25 } },
      part2: { count: 0, answers: {}, scoring: {} },
      part3: { count: 0, answers: {}, points: {} }
    };
    const sub = {
      part1: [{ q: 1, answer: null, status: 'multi', candidates: ['A', 'B'] }],
      part2: [], part3: []
    };
    const g = GR.gradeSubmission(sub, code);
    eq(g.part1.review, 1, 'Multi: đánh dấu review');
    eq(g.part1.score, 0, 'Multi: không tự kết luận sai');
  }

  function testNoKey() {
    const code = {
      part1: { count: 2, answers: { 1: 'A' }, points: { 1: 0.25 } },  // câu 2 không có đáp án
      part2: { count: 0, answers: {}, scoring: {} },
      part3: { count: 0, answers: {}, points: {} }
    };
    const sub = {
      part1: [
        { q: 1, answer: 'A', status: 'ok' },
        { q: 2, answer: 'B', status: 'ok' }
      ],
      part2: [], part3: []
    };
    const g = GR.gradeSubmission(sub, code);
    near(g.part1.max, 0.25, 'No-key: câu không có đáp án không tính vào max');
    eq(g.part1.score, 0.25, 'No-key: chỉ câu 1 tính điểm');
  }

  async function testDB() {
    try {
      await DB.open();
      const id = 'test_' + Date.now();
      await DB.put('settings', { key: id, value: { x: 1, y: 'ok' } });
      const got = await DB.get('settings', id);
      assert(got?.value?.x === 1, 'DB: put + get hoạt động', `id=${id}`);
      await DB.delete('settings', id);
      const gone = await DB.get('settings', id);
      assert(gone === undefined, 'DB: delete hoạt động', `id=${id}`);
    } catch (err) {
      assert(false, 'DB: CRUD thất bại', err.message);
    }
  }

  async function testBackup() {
    try {
      const data = await DB.exportBackup();
      assert(data && data.stores, 'Backup: export có cấu trúc hợp lệ');
      assert(typeof data.stores.exams === 'object', 'Backup: có store exams');
    } catch (err) {
      assert(false, 'Backup: export thất bại', err.message);
    }
  }

  function testTemplateShape() {
    const OMR = global.FastMarkOMR;
    const tpl = OMR.DEFAULT_TEMPLATE;
    assert(tpl.version === 2, 'Template: version = 2');
    assert(tpl.sbd?.cols === 6, 'Template: SBD 6 cột');
    assert(tpl.code?.cols === 3, 'Template: mã đề 3 cột');
    assert(tpl.part1?.columns?.length === 2, 'Template: Phần I 2 cột');
    assert(tpl.part2?.rows?.length === 2, 'Template: Phần II 2 hàng');
    assert(tpl.part3?.rows?.length === 2, 'Template: Phần III 2 hàng');
    assert(tpl.part3?.bubblesPerDigit === 12, 'Template: Phần III 12 bubble/chữ số');
  }

  /* ---------- Runner ---------- */
  async function runAll() {
    passed = 0; failed = 0; logs = [];
    const suites = [
      ['Normalize Short Answer', testNormalizeShortAnswer],
      ['Part I Grading', testGradePart1],
      ['Part II Grading (scoring 1-4)', testGradePart2],
      ['Part III Grading', testGradePart3],
      ['Uncertain handling', testUncertainReview],
      ['Multi-answer handling', testMultiAnswer],
      ['No-key handling', testNoKey],
      ['Template shape', testTemplateShape],
      ['DB CRUD', testDB],
      ['Backup export', testBackup]
    ];
    for (const [name, fn] of suites) {
      try { await fn(); } catch (err) {
        assert(false, name + ' (crash)', err.message);
      }
    }
    return { passed, failed, logs };
  }

  async function renderTest({ content }) {
    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">🧪 Test Suite</div>
          <div class="card-actions">
            <button class="btn btn-primary btn-sm" id="tsRun">▶ Chạy tất cả test</button>
          </div>
        </div>
        <div class="card-body" id="tsHost">
          <p class="muted">Nhấn "Chạy tất cả test" để kiểm tra logic tính điểm, OMR, DB.</p>
        </div>
      </div>
    `;

    document.getElementById('tsRun').addEventListener('click', async () => {
      const host = document.getElementById('tsHost');
      host.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Đang chạy test…</p></div>';
      const { passed, failed, logs } = await runAll();
      const total = passed + failed;
      host.innerHTML = `
        <div class="ts-summary ts-${failed === 0 ? 'ok' : 'fail'}">
          <div class="ts-big">${failed === 0 ? '✅' : '❌'}</div>
          <div>
            <div class="ts-title">${failed === 0 ? 'Tất cả test đạt' : `${failed} test thất bại`}</div>
            <div class="ts-sub">${passed} / ${total} passed</div>
          </div>
        </div>
        <div class="ts-list">
          ${logs.map(l => `
            <div class="ts-item ts-${l.status}">
              <span class="ts-icon">${l.status === 'pass' ? '✓' : '✗'}</span>
              <span class="ts-name">${escapeHtml(l.name)}</span>
              <span class="ts-detail">${escapeHtml(l.detail)}</span>
            </div>
          `).join('')}
        </div>
      `;
    });
  }

  function register() {
    global.FastMarkApp.registerRoute('test', { title: 'Test Suite' }, renderTest);
  }
  global.FastMarkTestSuite = { register, runAll };
})(window);