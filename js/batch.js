/* =========================================================
   FASTMARK BATCH GRADING
   Upload nhiều ảnh · xử lý tuần tự · bảng kết quả tổng hợp
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const OMR = global.FastMarkOMR;
  const GR = global.FastMarkGrading;
  const { escapeHtml, formatNumber, toast, confirmDialog } = global.FastMarkUI;

  let state = {
    exams: [], examId: null, codeId: null,
    items: [],              // [{ id, file, name, status, sbd, codeName, scores, error }]
    processing: false,
    sortBy: 'index', sortDir: 'asc',
    filterStatus: '',
    searchQ: ''
  };

  function uid() { return 'b_' + Math.random().toString(36).slice(2, 9); }

  async function renderBatch({ content }) {
    state.exams = await DB.getAll('exams');
    const saved = await DB.getSetting('last_graded_exam_id');
    if (saved && state.exams.find(e => e.id === saved)) state.examId = saved;
    else if (state.exams.length) state.examId = state.exams[0].id;

    const examOpts = state.exams.length
      ? state.exams.map(e => `<option value="${e.id}" ${e.id === state.examId ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')
      : `<option value="">— Chưa có đề thi —</option>`;

    content.innerHTML = `
      <div class="card mb-2">
        <div class="card-header"><div class="card-title">1 · Chọn đề thi</div></div>
        <div class="card-body">
          <div class="grid grid-2">
            <div class="field"><label>Đề thi</label>
              <select class="select" id="btExam">${examOpts}</select></div>
            <div class="field"><label>Mã đề (mặc định)</label>
              <select class="select" id="btCode"><option value="">—</option></select></div>
          </div>
          <p class="muted mt-2" style="font-size:12px">
            Mã đề nhận diện tự động từ phiếu sẽ được đối chiếu. Nếu mã nhận diện không có trong đề, dùng mã mặc định ở trên.
          </p>
        </div>
      </div>

      <div class="card mb-2">
        <div class="card-header">
          <div class="card-title">2 · Tải nhiều ảnh phiếu</div>
          <div class="card-actions">
            <button class="btn btn-sm" id="btClear">🗑 Xoá danh sách</button>
          </div>
        </div>
        <div class="card-body">
          <div class="upload-zone" id="btZone">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:var(--text-muted)">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <div class="upload-title">Kéo thả nhiều ảnh vào đây</div>
            <div class="upload-sub">hoặc <button class="btn-link-inline" id="btPick">chọn nhiều ảnh</button></div>
            <div class="upload-hint">JPG, JPEG, PNG · có thể chọn cả thư mục</div>
            <input type="file" id="btInput" accept="image/jpeg,image/jpg,image/png" multiple hidden>
            <input type="file" id="btInputDir" webkitdirectory directory multiple hidden>
          </div>
          <div id="btItemsWrap" class="mt-2"></div>
        </div>
      </div>

      <div class="card mb-2 hidden" id="btProgressCard">
        <div class="card-body">
          <div class="batch-progress">
            <div class="bp-top">
              <span id="bpText">Đang xử lý…</span>
              <span id="bpCount">0 / 0</span>
            </div>
            <div class="bp-bar"><div class="bp-fill" id="bpFill"></div></div>
            <div class="bp-stats" id="bpStats"></div>
          </div>
        </div>
      </div>

      <div id="btResultHost"></div>
    `;

    bindEvents();
    updateCodeDropdown();
  }

  function bindEvents() {
    const examSel = document.getElementById('btExam');
    const codeSel = document.getElementById('btCode');
    examSel.addEventListener('change', () => {
      state.examId = examSel.value;
      updateCodeDropdown();
      DB.setSetting('last_graded_exam_id', state.examId);
    });
    codeSel.addEventListener('change', () => { state.codeId = codeSel.value; });

    const zone = document.getElementById('btZone');
    const inp = document.getElementById('btInput');
    const inpDir = document.getElementById('btInputDir');

    document.getElementById('btPick').addEventListener('click', (e) => {
      e.stopPropagation(); inp.click();
    });
    zone.addEventListener('click', (e) => {
      if (e.target === zone || e.target.closest('.upload-title, .upload-hint, svg')) inp.click();
    });
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', async (e) => {
      e.preventDefault(); zone.classList.remove('dragover');
      const files = [];
      if (e.dataTransfer.items) {
        for (const it of e.dataTransfer.items) {
          if (it.kind === 'file') {
            const f = it.getAsFile();
            if (f && /^image\//i.test(f.type)) files.push(f);
          }
        }
      } else {
        for (const f of e.dataTransfer.files) if (/^image\//i.test(f.type)) files.push(f);
      }
      addFiles(files);
    });

    inp.addEventListener('change', () => {
      addFiles([...inp.files]);
      inp.value = '';
    });
    inpDir.addEventListener('change', () => {
      const files = [...inpDir.files].filter(f => /^image\//i.test(f.type));
      addFiles(files);
      inpDir.value = '';
    });

    document.getElementById('btClear').addEventListener('click', async () => {
      if (state.processing) { toast('Đang chấm, không thể xoá', 'warning'); return; }
      if (!state.items.length) return;
      const ok = await confirmDialog({
        title: 'Xoá danh sách', message: 'Xoá toàn bộ ảnh đã tải?',
        confirmText: 'Xoá', danger: true
      });
      if (!ok) return;
      state.items = [];
      renderItems(); renderResult();
    });
  }

  function updateCodeDropdown() {
    const examSel = document.getElementById('btExam');
    const codeSel = document.getElementById('btCode');
    if (!examSel || !codeSel) return;
    const exam = state.exams.find(e => e.id === examSel.value);
    if (!exam) { codeSel.innerHTML = '<option value="">—</option>'; return; }
    codeSel.innerHTML = exam.codes.map(c =>
      `<option value="${c.id}">Mã ${escapeHtml(c.name)}</option>`
    ).join('');
    if (exam.activeCodeId) codeSel.value = exam.activeCodeId;
    state.examId = exam.id;
    state.codeId = codeSel.value;
  }

  function addFiles(files) {
    const existingNames = new Set(state.items.map(x => x.name + '|' + x.file.size));
    let added = 0;
    for (const f of files) {
      if (!/^image\/(jpeg|jpg|png)$/i.test(f.type)) continue;
      const key = f.name + '|' + f.size;
      if (existingNames.has(key)) continue;
      existingNames.add(key);
      state.items.push({
        id: uid(), file: f, name: f.name, size: f.size,
        status: 'pending', sbd: null, codeName: null, scores: null, error: null, dup: false
      });
      added++;
    }
    if (added) {
      toast(`Đã thêm ${added} ảnh`, 'success', 1800);
      renderItems();
    }
  }

  function renderItems() {
    const wrap = document.getElementById('btItemsWrap');
    if (!wrap) return;
    if (!state.items.length) { wrap.innerHTML = ''; return; }

    const counts = { pending: 0, processing: 0, done: 0, failed: 0 };
    state.items.forEach(x => {
      if (x.status === 'pending') counts.pending++;
      else if (x.status === 'processing') counts.processing++;
      else if (x.status === 'done') counts.done++;
      else if (x.status === 'failed') counts.failed++;
    });

    wrap.innerHTML = `
      <div class="batch-list-head">
        <span><strong>${state.items.length}</strong> ảnh</span>
        <span class="muted">Chờ: ${counts.pending} · Xong: ${counts.done} · Lỗi: ${counts.failed}</span>
        <div style="flex:1"></div>
        <button class="btn btn-primary btn-sm" id="btStart" ${state.processing ? 'disabled' : ''}>
          🚀 Bắt đầu chấm (${state.items.length} ảnh)
        </button>
      </div>
      <div class="table-wrap" style="max-height:280px;overflow:auto">
        <table class="table">
          <thead><tr>
            <th style="width:40px">#</th>
            <th>Tên ảnh</th>
            <th style="width:120px">Trạng thái</th>
          </tr></thead>
          <tbody>
            ${state.items.map((it, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${escapeHtml(it.name)}</td>
                <td>${statusBadge(it)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btStart').addEventListener('click', startBatch);
  }

  function statusBadge(it) {
    if (it.status === 'pending')    return '<span class="badge">Chờ</span>';
    if (it.status === 'processing') return '<span class="badge badge-info">Đang xử lý…</span>';
    if (it.status === 'done')       return `<span class="badge badge-success">✓ ${formatNumber(it.scores?.total ?? 0, 2)}</span>`;
    if (it.status === 'failed')     return `<span class="badge badge-danger" title="${escapeHtml(it.error || '')}">✗ Lỗi</span>`;
    return '';
  }

  async function startBatch() {
    if (state.processing) return;
    if (!state.items.length) { toast('Chưa có ảnh nào', 'warning'); return; }
    const exam = state.exams.find(e => e.id === state.examId);
    const defaultCode = exam?.codes.find(c => c.id === state.codeId);
    if (!exam || !defaultCode) { toast('Chọn đề thi và mã đề trước', 'warning'); return; }

    state.processing = true;
    document.getElementById('btStart').disabled = true;
    document.getElementById('btProgressCard').classList.remove('hidden');
    document.getElementById('btResultHost').innerHTML = '';

    const tpl = await OMR.loadTemplate();
    const progressEl = {
      text: document.getElementById('bpText'),
      count: document.getElementById('bpCount'),
      fill: document.getElementById('bpFill'),
      stats: document.getElementById('bpStats')
    };

    let okCount = 0, failCount = 0, reviewCount = 0;
    const total = state.items.length;

    // Xoá kết quả cũ cho các item (tránh stale)
    state.items.forEach(it => {
      it.status = 'pending'; it.sbd = null; it.scores = null;
      it.error = null; it.codeName = null; it.dup = false; it.graded = null;
    });
    renderItems();

    // Sequence
    for (let i = 0; i < state.items.length; i++) {
      const it = state.items[i];
      if (it.status === 'done' || it.status === 'failed') continue;
      it.status = 'processing';
      renderItems();

      progressEl.text.textContent = `Đang chấm ${it.name}`;
      progressEl.count.textContent = `${i + 1} / ${total}`;
      progressEl.fill.style.width = `${((i) / total) * 100}%`;
      progressEl.stats.innerHTML = `<span>✓ ${okCount}</span> · <span>⚠ ${reviewCount}</span> · <span style="color:var(--danger)">✗ ${failCount}</span>`;

      try {
        const sr = await OMR.scan(it.file, tpl, {});
        // Xác định code: ưu tiên mã nhận diện, fallback default
        let code = defaultCode;
        if (sr.code?.value) {
          const found = exam.codes.find(c => c.name === sr.code.value);
          if (found) code = found;
          else if (defaultCode) code = defaultCode;
        }
        const graded = GR.gradeSubmission(sr, code);
        it.status = 'done';
        it.graded = graded;
        it.sbd = sr.sbd?.value || '';
        it.codeName = sr.code?.value || code.name;
        it.scores = {
          total: graded.total.score,
          max: graded.total.max,
          part1: graded.part1.score,
          part1Correct: graded.part1.correct,
          part2: graded.part2.score,
          part2CorrectSubs: graded.part2.correctSubs,
          part3: graded.part3.score,
          part3Correct: graded.part3.correct
        };
        it.needsReview = graded.needsReview;
        it._examId = exam.id;
        it._codeId = code.id;
        it._codeNameUsed = code.name;
        it._scan = sr;
        it._graded = graded;
        if (graded.needsReview) reviewCount++;
        okCount++;
      } catch (err) {
        it.status = 'failed';
        it.error = err.message || String(err);
        failCount++;
      }
    }

    progressEl.fill.style.width = '100%';
    progressEl.text.textContent = 'Hoàn tất';
    progressEl.stats.innerHTML = `<span>✓ ${okCount}</span> · <span>⚠ ${reviewCount}</span> · <span style="color:var(--danger)">✗ ${failCount}</span>`;

    // Lưu tất cả vào DB (batch)
    await saveAllResults();

    state.processing = false;
    document.getElementById('btStart').disabled = false;
    renderItems();
    renderResult();
    toast(`Đã chấm xong ${okCount} ảnh`, 'success', 2500);
  }

  async function saveAllResults() {
    const exam = state.exams.find(e => e.id === state.examId);
    if (!exam) return;

    // Detect trùng SBD trong batch
    const sbdCounts = {};
    state.items.filter(it => it.status === 'done' && it.sbd).forEach(it => {
      sbdCounts[it.sbd] = (sbdCounts[it.sbd] || 0) + 1;
    });

    // Detect trùng với DB
    const existing = await DB.getByIndex('results', 'examId', exam.id);
    const existingSbds = new Set(existing.map(r => r.sbd));

    for (const it of state.items) {
      if (it.status !== 'done') continue;
      if (it.sbd && (sbdCounts[it.sbd] > 1 || existingSbds.has(it.sbd))) {
        it.dup = true;
      }
    }

    // Save — chỉ save nếu có SBD (hoặc vẫn save với SBD rỗng để lịch sử)
    for (const it of state.items) {
      if (it.status !== 'done') continue;
      const g = it._graded;
      const code = exam.codes.find(c => c.id === it._codeId);
      // Tạo thumbnail
      let imageData = null;
      try {
        const img = await OMR.loadImageFromFile(it.file);
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1200 / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        imageData = canvas.toDataURL('image/jpeg', 0.72);
      } catch {}

      const record = {
        examId: exam.id, examName: exam.name,
        codeId: it._codeId, codeName: it.codeName || it._codeNameUsed,
        sbd: it.sbd || '(chưa rõ)',
        status: g.needsReview ? 'needs_review' : 'graded',
        batchId: 'batch_' + Date.now(),
        scores: {
          part1: g.part1.score, part1Max: g.part1.max, part1Correct: g.part1.correct,
          part2: g.part2.score, part2Max: g.part2.max, part2CorrectSubs: g.part2.correctSubs,
          part3: g.part3.score, part3Max: g.part3.max, part3Correct: g.part3.correct,
          total: g.total.score, max: g.total.max
        },
        details: {
          part1: g.part1.details, part2: g.part2.details, part3: g.part3.details
        },
        imageData,
        elapsed: it._scan?.elapsed || 0,
        sourceFile: it.name
      };
      try {
        await DB.saveResult(record);
      } catch (err) {
        console.error('Save fail:', err);
      }
    }
  }

  /* ---------- Result table ---------- */
  function renderResult() {
    const host = document.getElementById('btResultHost');
    if (!host) return;
    const done = state.items.filter(it => it.status === 'done');
    if (!done.length) { host.innerHTML = ''; return; }

    // Apply filters
    let rows = done.slice();
    if (state.filterStatus === 'review') rows = rows.filter(r => r.needsReview);
    else if (state.filterStatus === 'dup') rows = rows.filter(r => r.dup);
    else if (state.filterStatus === 'ok') rows = rows.filter(r => !r.needsReview && !r.dup);
    if (state.searchQ) {
      const q = state.searchQ.toLowerCase();
      rows = rows.filter(r => (r.sbd || '').toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q));
    }
    // Sort
    const dir = state.sortDir === 'asc' ? 1 : -1;
    if (state.sortBy === 'sbd') rows.sort((a, b) => dir * ((a.sbd || '').localeCompare(b.sbd || '')));
    else if (state.sortBy === 'total') rows.sort((a, b) => dir * ((a.scores?.total ?? 0) - (b.scores?.total ?? 0)));

    const dupCount = done.filter(r => r.dup).length;
    const reviewCount = done.filter(r => r.needsReview).length;

    host.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">📊 Kết quả chấm hàng loạt (${done.length} bài)</div>
                    <div class="card-actions">
            <button class="btn btn-sm" id="btExportXLSX">📊 Excel</button>
            <button class="btn btn-sm" id="btExportCSV">⬇ CSV</button>
            <button class="btn btn-sm" id="btCopy">📋 Sao chép</button>
            <button class="btn btn-sm btn-primary" id="btViewHistory">📜 Lịch sử chấm</button>
          </div>
        </div>
        <div class="card-body" style="padding-bottom:0">
          ${dupCount > 0 ? `<div class="cal-warn" style="margin-bottom:12px">
            <strong>⚠️ Phát hiện ${dupCount} SBD trùng lặp!</strong>
            <p>Kiểm tra kỹ các dòng được đánh dấu. Vào Lịch sử chấm để xử lý.</p>
          </div>` : ''}
          <div class="batch-toolbar">
            <input type="search" class="input" id="btSearch" placeholder="🔍 Tìm theo SBD…" value="${escapeHtml(state.searchQ)}">
            <select class="select" id="btFilter">
              <option value="">Tất cả</option>
              <option value="ok" ${state.filterStatus === 'ok' ? 'selected' : ''}>Chỉ bài OK</option>
              <option value="review" ${state.filterStatus === 'review' ? 'selected' : ''}>Cần kiểm tra (${reviewCount})</option>
              <option value="dup" ${state.filterStatus === 'dup' ? 'selected' : ''}>SBD trùng (${dupCount})</option>
            </select>
            <select class="select" id="btSort">
              <option value="index" ${state.sortBy === 'index' ? 'selected' : ''}>Thứ tự</option>
              <option value="sbd" ${state.sortBy === 'sbd' ? 'selected' : ''}>SBD</option>
              <option value="total" ${state.sortBy === 'total' ? 'selected' : ''}>Điểm</option>
            </select>
            <button class="btn btn-sm" id="btSortDir">${state.sortDir === 'asc' ? '↑' : '↓'}</button>
          </div>
        </div>
        <div class="table-wrap" style="border:none;border-radius:0">
          <table class="table">
            <thead><tr>
              <th style="width:40px">#</th>
              <th>SBD</th>
              <th>Mã đề</th>
              <th class="num">Phần I</th>
              <th class="num">Phần II</th>
              <th class="num">Phần III</th>
              <th class="num">Tổng</th>
              <th style="width:130px">Trạng thái</th>
            </tr></thead>
            <tbody>
              ${rows.map((it, i) => `
                <tr class="${it.dup ? 'row-dup' : ''}">
                  <td>${i + 1}</td>
                  <td><strong>${escapeHtml(it.sbd || '(chưa rõ)')}</strong></td>
                  <td>${escapeHtml(it.codeName || '—')}</td>
                  <td class="num">${formatNumber(it.scores.part1, 2)}</td>
                  <td class="num">${formatNumber(it.scores.part2, 2)}</td>
                  <td class="num">${formatNumber(it.scores.part3, 2)}</td>
                  <td class="num"><strong>${formatNumber(it.scores.total, 2)}</strong></td>
                  <td>
                    ${it.dup ? '<span class="badge badge-danger">Trùng SBD</span>' : ''}
                    ${it.needsReview ? '<span class="badge badge-warning">⚠ Cần KT</span>' : ''}
                    ${!it.dup && !it.needsReview ? '<span class="badge badge-success">✓ OK</span>' : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Bind
    document.getElementById('btSearch').addEventListener('input', (e) => {
      state.searchQ = e.target.value; renderResult();
    });
    document.getElementById('btFilter').addEventListener('change', (e) => {
      state.filterStatus = e.target.value; renderResult();
    });
    document.getElementById('btSort').addEventListener('change', (e) => {
      state.sortBy = e.target.value; renderResult();
    });
    document.getElementById('btSortDir').addEventListener('click', () => {
      state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc'; renderResult();
    });
    document.getElementById('btExportCSV').addEventListener('click', () => exportCSV(rows)); 
        document.getElementById('btExportXLSX').addEventListener('click', () => {
      global.FastMarkReports.exportClassXLSX(state.examId);
    });
    document.getElementById('btCopy').addEventListener('click', () => copyTable(rows));
    document.getElementById('btViewHistory').addEventListener('click', () => location.hash = '#/history');
  }

  function exportCSV(rows) {
    const exam = state.exams.find(e => e.id === state.examId);
    const headers = ['STT', 'SBD', 'Mã đề', 'Điểm I', 'Đúng I', 'Điểm II', 'Ý đúng II', 'Điểm III', 'Đúng III', 'Tổng', 'Trạng thái'];
    const csvRows = [headers.join(',')];
    rows.forEach((it, i) => {
      const s = it.scores || {};
      const status = it.dup ? 'Trùng SBD' : (it.needsReview ? 'Cần KT' : 'OK');
      csvRows.push([
        i + 1, it.sbd || '', it.codeName || '',
        (s.part1 ?? 0).toFixed(2), s.part1Correct ?? 0,
        (s.part2 ?? 0).toFixed(2), s.part2CorrectSubs ?? 0,
        (s.part3 ?? 0).toFixed(2), s.part3Correct ?? 0,
        (s.total ?? 0).toFixed(2), status
      ].map(v => {
        const str = String(v);
        return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      }).join(','));
    });
    const blob = new Blob(['\uFEFF' + csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FastMark_${exam?.name || 'batch'}_${new Date().toISOString().slice(0,10)}.csv`.replace(/[^\w\-_.]/g, '_');
    a.click();
    URL.revokeObjectURL(url);
    toast('Đã xuất CSV', 'success');
  }

  function copyTable(rows) {
    const lines = ['STT\tSBD\tMã đề\tĐiểm I\tĐiểm II\tĐiểm III\tTổng'];
    rows.forEach((it, i) => {
      const s = it.scores || {};
      lines.push([i + 1, it.sbd || '', it.codeName || '',
        (s.part1 ?? 0).toFixed(2), (s.part2 ?? 0).toFixed(2),
        (s.part3 ?? 0).toFixed(2), (s.total ?? 0).toFixed(2)].join('\t'));
    });
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => toast('Đã sao chép bảng điểm', 'success', 1800),
      () => toast('Không thể sao chép', 'danger')
    );
  }

  function register() {
    global.FastMarkApp.registerRoute('batch', { title: 'Chấm hàng loạt' }, renderBatch);
  }
  global.FastMarkBatch = { register };
})(window);