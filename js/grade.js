/* =========================================================
   FASTMARK GRADE PAGE
   Upload ảnh phiếu → OMR → đối chiếu → dashboard kết quả
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const OMR = global.FastMarkOMR;
  const GR = global.FastMarkGrading;
  const { escapeHtml, formatDate, formatNumber, toast, confirmDialog } = global.FastMarkUI;

  /* ---------- State ---------- */
  let state = {
    exams: [], examId: null, codeId: null,
    file: null, previewUrl: null,
    scanResult: null, // { sbd, code, part1, part2, part3, elapsed }
    graded: null,      // result from GR.gradeSubmission
    template: null,
    editing: null,     // { part, q, sub }
    imageEl: null
  };

  /* ---------- Helpers ---------- */
  function animCount(el, from, to, ms = 700) {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = formatNumber(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- Main render ---------- */
  async function renderGrade({ content }) {
    state.exams = await DB.getAll('exams');
    state.template = await OMR.loadTemplate();

    const saved = await DB.getSetting('last_graded_exam_id');
    if (saved && state.exams.find(e => e.id === saved)) state.examId = saved;
    else if (state.exams.length) state.examId = state.exams[0].id;

    content.innerHTML = buildLayout();
    bindEvents(content);
    updateCodeDropdown();
    renderCalibrationWarning();
  }

  function buildLayout() {
    const examOpts = state.exams.length
      ? state.exams.map(e => `<option value="${e.id}" ${e.id === state.examId ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')
      : `<option value="">— Chưa có đề thi —</option>`;

    return `
      <div id="calWarn"></div>

      <!-- Setup -->
      <div class="card mb-2">
        <div class="card-header">
          <div class="card-title">1 · Chọn đề thi</div>
        </div>
        <div class="card-body">
          <div class="grid grid-2">
            <div class="field">
              <label>Đề thi</label>
              <select class="select" id="grExam">${examOpts}</select>
            </div>
            <div class="field">
              <label>Mã đề</label>
              <select class="select" id="grCode"><option value="">—</option></select>
            </div>
          </div>
          ${!state.exams.length ? `
            <div class="mt-2"><a href="#/exams/new" class="btn btn-primary">+ Tạo đề thi đầu tiên</a></div>
          ` : ''}
        </div>
      </div>

      <!-- Upload -->
      <div class="card mb-2" id="uploadCard">
        <div class="card-header">
          <div class="card-title">2 · Tải ảnh phiếu trả lời</div>
        </div>
        <div class="card-body">
          <div class="upload-zone" id="uploadZone">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:var(--text-muted)">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <div class="upload-title">Kéo thả ảnh phiếu vào đây</div>
            <div class="upload-sub">hoặc <button class="btn-link-inline" id="uploadPick">chọn ảnh từ máy</button></div>
            <div class="upload-hint">Hỗ trợ JPG, JPEG, PNG · Tối đa ~1600px cạnh dài</div>
            <input type="file" id="fileInput" accept="image/jpeg,image/jpg,image/png" hidden>
          </div>

          <div class="upload-preview hidden" id="uploadPreview">
            <div class="preview-row">
              <img id="previewImg" alt="Xem trước" class="preview-img">
              <div class="preview-info">
                <div class="preview-name" id="previewName"></div>
                <div class="preview-meta" id="previewMeta"></div>
                <div class="preview-actions">
                  <button class="btn btn-sm" id="btnReplace">Thay ảnh</button>
                  <button class="btn btn-sm btn-danger" id="btnRemove">Xoá</button>
                  <button class="btn btn-primary" id="btnScan">🚀 Bắt đầu chấm</button>
                </div>
              </div>
            </div>
          </div>

          <div class="scan-progress hidden" id="scanProgress">
            <div class="spinner"></div>
            <div class="scan-step" id="scanStep">Đang chuẩn bị…</div>
          </div>
        </div>
      </div>

      <!-- Result -->
      <div id="resultHost"></div>
    `;
  }

  function updateCodeDropdown() {
    const examSel = document.getElementById('grExam');
    const codeSel = document.getElementById('grCode');
    if (!examSel || !codeSel) return;
    const exam = state.exams.find(e => e.id === examSel.value);
    if (!exam) { codeSel.innerHTML = '<option value="">—</option>'; return; }
    codeSel.innerHTML = exam.codes.map(c =>
      `<option value="${c.id}">Mã ${escapeHtml(c.name)}</option>`
    ).join('');
    // Prefer active
    if (exam.activeCodeId) codeSel.value = exam.activeCodeId;
    state.examId = exam.id;
    state.codeId = codeSel.value;
  }

  function renderCalibrationWarning() {
    const host = document.getElementById('calWarn');
    if (!host) return;
    if (!state.template?.calibrated) {
      host.innerHTML = `
        <div class="cal-warn">
          <strong>⚠️ Chưa hiệu chỉnh mẫu phiếu</strong>
          <p>Vùng nhận diện hiện đang dùng <b>tọa độ mặc định</b>, chưa khớp với ảnh <code>i1.png</code>.
             Kết quả nhận diện có thể <b>sai nhiều</b>. Hãy vào <a href="#/format">Định dạng phiếu</a> để căn chỉnh trước khi chấm.</p>
        </div>
      `;
    } else {
      host.innerHTML = '';
    }
  }

  /* ---------- Events ---------- */
  function bindEvents(content) {
    const examSel = document.getElementById('grExam');
    const codeSel = document.getElementById('grCode');

    examSel.addEventListener('change', () => {
      state.examId = examSel.value;
      updateCodeDropdown();
      DB.setSetting('last_graded_exam_id', state.examId);
    });
    codeSel.addEventListener('change', () => {
      state.codeId = codeSel.value;
    });

    const zone = document.getElementById('uploadZone');
    const fileInput = document.getElementById('fileInput');
    const pickBtn = document.getElementById('uploadPick');

    pickBtn.addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
    zone.addEventListener('click', () => fileInput.click());

    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const file = e.dataTransfer.files?.[0];
      if (file) setFile(file);
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files?.[0]) setFile(fileInput.files[0]);
    });

    document.getElementById('btnReplace').addEventListener('click', () => fileInput.click());
    document.getElementById('btnRemove').addEventListener('click', clearFile);
    document.getElementById('btnScan').addEventListener('click', runScan);
  }

  function setFile(file) {
    if (!/^image\/(jpeg|jpg|png)$/i.test(file.type)) {
      toast('Chỉ hỗ trợ JPG, JPEG, PNG', 'warning');
      return;
    }
    state.file = file;
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = URL.createObjectURL(file);

    const zone = document.getElementById('uploadZone');
    const preview = document.getElementById('uploadPreview');
    zone.classList.add('hidden');
    preview.classList.remove('hidden');
    document.getElementById('previewImg').src = state.previewUrl;
    document.getElementById('previewName').textContent = file.name;
    document.getElementById('previewMeta').textContent = `${(file.size / 1024).toFixed(1)} KB · ${file.type}`;
  }

  function clearFile() {
    state.file = null;
    if (state.previewUrl) { URL.revokeObjectURL(state.previewUrl); state.previewUrl = null; }
    document.getElementById('uploadZone').classList.remove('hidden');
    document.getElementById('uploadPreview').classList.add('hidden');
    document.getElementById('fileInput').value = '';
    state.scanResult = null; state.graded = null;
    document.getElementById('resultHost').innerHTML = '';
  }

  /* ---------- Run scan ---------- */
  async function runScan() {
    if (!state.file) return;
    if (!state.examId || !state.codeId) {
      toast('Vui lòng chọn đề thi và mã đề trước', 'warning');
      return;
    }
    const exam = state.exams.find(e => e.id === state.examId);
    const code = exam?.codes.find(c => c.id === state.codeId);
    if (!exam || !code) { toast('Không tìm thấy đề/mã đề', 'danger'); return; }

    document.getElementById('scanProgress').classList.remove('hidden');
    document.getElementById('scanStep').textContent = 'Đang chuẩn bị…';
    document.getElementById('resultHost').innerHTML = '';

    try {
      const tpl = await OMR.loadTemplate();
      const scanResult = await OMR.scan(state.file, tpl, {
        onProgress: (msg) => { document.getElementById('scanStep').textContent = msg; }
      });
      state.scanResult = scanResult;
      state.graded = GR.gradeSubmission(scanResult, code);
      state.examId = exam.id;
      state.codeId = code.id;

      // Save reference image element
      state.imageEl = document.getElementById('previewImg');

      document.getElementById('scanProgress').classList.add('hidden');
      renderResult(exam, code);
    } catch (err) {
      console.error(err);
      document.getElementById('scanProgress').classList.add('hidden');
      toast('Lỗi khi chấm: ' + err.message, 'danger', 5000);
    }
  }

  /* ---------- Render result dashboard ---------- */
  function renderResult(exam, code) {
    const host = document.getElementById('resultHost');
    const sr = state.scanResult;
    const g = state.graded;

    /* SBD / Code */
    const sbdRaw = sr.sbd?.value;
    const codeRaw = sr.code?.value;
    const sbdDisplay = sbdRaw || '(chưa rõ)';
    const codeDisplay = codeRaw || code.name;

    /* Status badges */
    const badges = [];
    if (g.needsReview) badges.push(`<span class="badge badge-warning">⚠️ Cần kiểm tra</span>`);
    else badges.push(`<span class="badge badge-success">✅ Đã chấm</span>`);
    if (!sr.templateCalibrated) badges.push(`<span class="badge badge-warning">Chưa căn chỉnh mẫu</span>`);

    const pct = g.total.max > 0 ? (g.total.score / g.total.max) * 100 : 0;

    host.innerHTML = `
      <div class="result-dashboard">
        <!-- Header -->
        <div class="result-header">
          <div class="rh-left">
            <div class="rh-exam">${escapeHtml(exam.name)}</div>
            <div class="rh-sbd">
              <label>SBD:</label>
              <input type="text" class="inline-edit" id="editSbd" value="${escapeHtml(sbdRaw || '')}" placeholder="Nhập SBD">
              <label style="margin-left:16px">Mã đề:</label>
              <input type="text" class="inline-edit" id="editCode" value="${escapeHtml(codeRaw || code.name)}" placeholder="VD: 101" style="width:80px">
            </div>
          </div>
          <div class="rh-right">
            ${badges.join('')}
            <span class="badge">${sr.elapsed}ms</span>
          </div>
        </div>

        <!-- Score Hero -->
        <div class="score-hero">
          <div class="sh-label">TỔNG ĐIỂM</div>
          <div class="sh-value">
            <span id="scoreAnim">0</span>
            <span class="sh-max">/ ${formatNumber(g.total.max)}</span>
          </div>
          <div class="sh-sub">${pct.toFixed(1)}% · Điểm tối đa ${formatNumber(g.total.max)}</div>
          <div class="score-bar">
            <div class="score-bar-fill" style="width:${pct.toFixed(1)}%"></div>
          </div>
        </div>

        <!-- Part cards -->
        <div class="grid grid-3 mt-2">
          ${partCard('I', 'Trắc nghiệm', g.part1)}
          ${partCard('II', 'Đúng / Sai', g.part2, true)}
          ${partCard('III', 'Trả lời ngắn', g.part3)}
        </div>

        <!-- Summary table -->
        <div class="card mt-2">
          <div class="card-header"><div class="card-title">📋 Tổng kết</div></div>
          <div class="card-body">
            <table class="table">
              <tbody>
                <tr><td>Số báo danh</td><td class="num"><strong>${escapeHtml(sbdDisplay)}</strong></td></tr>
                <tr><td>Mã đề</td><td class="num"><strong>${escapeHtml(codeDisplay)}</strong></td></tr>
                <tr><td>Điểm phần I</td><td class="num">${formatNumber(g.part1.score)} / ${formatNumber(g.part1.max)}</td></tr>
                <tr><td>Điểm phần II</td><td class="num">${formatNumber(g.part2.score)} / ${formatNumber(g.part2.max)}</td></tr>
                <tr><td>Điểm phần III</td><td class="num">${formatNumber(g.part3.score)} / ${formatNumber(g.part3.max)}</td></tr>
                <tr style="background:var(--brand-soft)"><td><strong>Tổng điểm</strong></td><td class="num"><strong style="color:var(--brand);font-size:16px">${formatNumber(g.total.score)} / ${formatNumber(g.total.max)}</strong></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tabs -->
        <div class="card mt-2">
          <div class="card-header">
            <div class="card-title">🔍 Kiểm tra từng câu</div>
          </div>
          <div class="review-tabs" id="reviewTabs">
            <button class="review-tab active" data-tab="1">Phần I (${g.part1.correct}/${g.part1.total - g.part1.review})</button>
            <button class="review-tab" data-tab="2">Phần II (${g.part2.correct}/${g.part2.total - g.part2.review})</button>
            <button class="review-tab" data-tab="3">Phần III (${g.part3.correct}/${g.part3.total - g.part3.review})</button>
          </div>
          <div class="review-content" id="reviewContent"></div>
        </div>

        <!-- Actions -->
        <div class="result-actions mt-2">
          <button class="btn" id="btnRescan">🔄 Chấm lại</button>
          <button class="btn" id="btnNew">🗑️ Chấm bài khác</button>
          <button class="btn btn-primary" id="btnSave">💾 Lưu kết quả</button>
        </div>
      </div>
    `;

    // Animate score
    animCount(document.getElementById('scoreAnim'), 0, g.total.score, 800);

    // Bind tabs
    document.getElementById('reviewTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.review-tab');
      if (!t) return;
      document.querySelectorAll('.review-tab').forEach(x => x.classList.toggle('active', x === t));
      renderReviewTab(parseInt(t.dataset.tab, 10));
    });
    renderReviewTab(1);

    // Bind actions
    document.getElementById('btnRescan').addEventListener('click', () => {
      if (confirm('Chấm lại từ đầu? Các chỉnh sửa tay sẽ bị mất.')) runScan();
    });
    document.getElementById('btnNew').addEventListener('click', () => {
      if (!confirm('Chuyển sang chấm bài khác? Kết quả hiện tại sẽ mất nếu chưa lưu.')) return;
      clearFile();
    });
    document.getElementById('btnSave').addEventListener('click', () => saveResult(exam, code));

    // Bind SBD/Code edit
    document.getElementById('editSbd').addEventListener('change', (e) => {
      if (state.scanResult.sbd) state.scanResult.sbd.value = e.target.value.trim() || null;
    });
    document.getElementById('editCode').addEventListener('change', (e) => {
      if (state.scanResult.code) state.scanResult.code.value = e.target.value.trim() || null;
    });
  }

  function partCard(roman, title, part, isTrueFalse = false) {
    const total = part.total;
    const correct = part.correct;
    const wrong = part.wrong;
    const blank = part.blank;
    const review = part.review;
    const max = part.max;
    const score = part.score;
    const pct = max > 0 ? (score / max) * 100 : 0;

    return `
      <div class="part-card-v2">
        <div class="pc-head">
          <span class="pc-roman">${roman}</span>
          <span class="pc-title">${title}</span>
        </div>
        <div class="pc-score">${formatNumber(score)}<span class="pc-max">/ ${formatNumber(max)}</span></div>
        <div class="pc-bar"><div class="pc-bar-fill" style="width:${pct.toFixed(1)}%"></div></div>
        <div class="pc-stats">
          <div><span class="text-success">✓</span> ${isTrueFalse ? `${part.correctSubs}/${total * 4} ý đúng` : `${correct} đúng`}</div>
          <div><span class="text-danger">✗</span> ${wrong} sai</div>
          <div><span class="muted">○</span> ${blank} bỏ trống</div>
          ${review > 0 ? `<div><span class="text-warning">⚠</span> ${review} cần kiểm tra</div>` : ''}
        </div>
      </div>
    `;
  }

  /* ---------- Review tab rendering ---------- */
  function renderReviewTab(partNum) {
    const host = document.getElementById('reviewContent');
    const g = state.graded;
    const code = state.exams.find(e => e.id === state.examId)?.codes.find(c => c.id === state.codeId);
    if (!code) return;

    if (partNum === 1) {
      host.innerHTML = `
        <div class="question-grid">
          ${g.part1.details.map(d => questionCell1(d)).join('')}
        </div>
      `;
      host.querySelectorAll('[data-q]').forEach(el => {
        el.addEventListener('click', () => editQuestion(1, parseInt(el.dataset.q, 10)));
      });
    } else if (partNum === 2) {
      host.innerHTML = g.part2.details.map(d => questionRow2(d)).join('');
      host.querySelectorAll('[data-edit]').forEach(el => {
        el.addEventListener('click', (e) => {
          const q = parseInt(el.dataset.q, 10);
          const sub = parseInt(el.dataset.sub, 10);
          editQuestion2(q, sub);
        });
      });
    } else {
      host.innerHTML = `
        <div class="question-grid">
          ${g.part3.details.map(d => questionCell3(d)).join('')}
        </div>
      `;
      host.querySelectorAll('[data-q]').forEach(el => {
        el.addEventListener('click', () => editQuestion(3, parseInt(el.dataset.q, 10)));
      });
    }
  }

  function questionCell1(d) {
    const cls = statusClass(d.status);
    return `
      <div class="q-cell ${cls}" data-q="${d.q}" title="Nhấn để sửa">
        <div class="qc-num">${d.q}</div>
        <div class="qc-ans">${d.studentAnswer || '—'}</div>
        <div class="qc-key">${d.keyAnswer || '?'}</div>
        <div class="qc-score">${formatNumber(d.score, 2)}</div>
      </div>
    `;
  }

  function questionRow2(d) {
    return `
      <div class="q-row2 ${statusClass(d.status)}">
        <div class="qr2-num">Câu ${d.q}</div>
        <div class="qr2-subs">
          ${d.subs.map(s => `
            <span class="qr2-sub ${statusClass(s.status)}" data-edit data-q="${d.q}" data-sub="${s.sub}" title="Nhấn để sửa">
              <em>${s.label})</em> ${s.studentAnswer || '—'} / ${s.keyAnswer || '?'}
            </span>
          `).join('')}
        </div>
        <div class="qr2-score">${formatNumber(d.score, 2)}<span class="muted">/${formatNumber(d.max, 2)}</span></div>
      </div>
    `;
  }

  function questionCell3(d) {
    return `
      <div class="q-cell ${statusClass(d.status)}" data-q="${d.q}" title="Nhấn để sửa">
        <div class="qc-num">${d.q}</div>
        <div class="qc-ans">${escapeHtml(d.studentAnswer || '—')}</div>
        <div class="qc-key">${escapeHtml(d.keyAnswer || '?')}</div>
        <div class="qc-score">${formatNumber(d.score, 2)}</div>
      </div>
    `;
  }

  function statusClass(status) {
    return ({ correct: 'st-correct', wrong: 'st-wrong', blank: 'st-blank', review: 'st-review', partial: 'st-partial', no_key: 'st-nokey' })[status] || 'st-blank';
  }

  /* ---------- Edit question ---------- */
  async function editQuestion(part, q) {
    const code = state.exams.find(e => e.id === state.examId)?.codes.find(c => c.id === state.codeId);
    const detail = state.graded[`part${part}`].details.find(d => d.q === q);
    if (!detail) return;

    let body, actions;
    if (part === 1) {
      const opts = ['A', 'B', 'C', 'D'];
      body = `
        <div class="field">
          <label>Câu ${q} · Chọn đáp án của học sinh</label>
          <div class="edit-choices">
            ${opts.map(o => `<button class="choice-btn big ${detail.studentAnswer === o ? 'active' : ''}" data-val="${o}">${o}</button>`).join('')}
            <button class="choice-btn big" data-val="">⊘</button>
          </div>
        </div>
        <p class="mt-2 muted">Đáp án chuẩn: <strong>${detail.keyAnswer}</strong></p>
      `;
      actions = [
        { label: 'Huỷ', onClick: () => false },
        { label: 'Lưu', variant: 'primary', onClick: () => {
          const active = document.querySelector('.edit-choices .choice-btn.active');
          if (!active) return false;
          const val = active.dataset.val;
          detail.studentAnswer = val || null;
          GR.recalculateQuestion(detail, code, 1);
          GR.recomputeTotals(state.graded);
          renderResult(state.exams.find(e => e.id === state.examId), code);
          return true;
        } }
      ];
    } else if (part === 3) {
      body = `
        <div class="field">
          <label>Câu ${q} · Nhập đáp án học sinh</label>
          <input class="input" id="editAns" value="${escapeHtml(detail.studentAnswer || '')}" placeholder="VD: 125">
        </div>
        <p class="mt-2 muted">Đáp án chuẩn: <strong>${escapeHtml(detail.keyAnswer || '')}</strong></p>
      `;
      actions = [
        { label: 'Huỷ', onClick: () => false },
        { label: 'Lưu', variant: 'primary', onClick: () => {
          const val = document.getElementById('editAns').value.trim();
          detail.studentAnswer = val || null;
          GR.recalculateQuestion(detail, code, 3);
          GR.recomputeTotals(state.graded);
          renderResult(state.exams.find(e => e.id === state.examId), code);
          return true;
        } }
      ];
    }

    await global.FastMarkUI.openModal({
      title: `Sửa câu ${q}`, body, actions
    });
    // Bind choice buttons
    document.querySelectorAll('.edit-choices .choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.edit-choices .choice-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  async function editQuestion2(q, sub) {
    const code = state.exams.find(e => e.id === state.examId)?.codes.find(c => c.id === state.codeId);
    const detail = state.graded.part2.details.find(d => d.q === q);
    if (!detail) return;
    const sd = detail.subs[sub];
    const body = `
      <div class="field">
        <label>Câu ${q}${sd.label}) · Chọn Đúng / Sai</label>
        <div class="edit-choices">
          <button class="choice-btn big ${sd.studentAnswer === 'D' ? 'active' : ''}" data-val="D" style="background:${sd.studentAnswer === 'D' ? 'var(--success)' : ''}">Đúng</button>
          <button class="choice-btn big ${sd.studentAnswer === 'S' ? 'active' : ''}" data-val="S" style="background:${sd.studentAnswer === 'S' ? 'var(--danger)' : ''}">Sai</button>
          <button class="choice-btn big" data-val="">⊘</button>
        </div>
      </div>
      <p class="mt-2 muted">Đáp án chuẩn: <strong>${sd.keyAnswer === 'D' ? 'Đúng' : 'Sai'}</strong></p>
    `;
    await global.FastMarkUI.openModal({
      title: `Sửa ý ${sd.label}) câu ${q}`, body,
      actions: [
        { label: 'Huỷ', onClick: () => false },
        { label: 'Lưu', variant: 'primary', onClick: () => {
          const active = document.querySelector('.edit-choices .choice-btn.active');
          if (!active) return false;
          sd.studentAnswer = active.dataset.val || null;
          GR.recalculateQuestion(detail, code, 2);
          GR.recomputeTotals(state.graded);
          renderResult(state.exams.find(e => e.id === state.examId), code);
          return true;
        } }
      ]
    });
    document.querySelectorAll('.edit-choices .choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.edit-choices .choice-btn').forEach(b => {
          b.classList.remove('active');
          b.style.background = '';
        });
        btn.classList.add('active');
        if (btn.dataset.val === 'D') btn.style.background = 'var(--success)';
        else if (btn.dataset.val === 'S') btn.style.background = 'var(--danger)';
      });
    });
  }

  /* ---------- Save result ---------- */
  async function saveResult(exam, code) {
    const g = state.graded;
    const sr = state.scanResult;
    if (!g) return;

    const sbd = document.getElementById('editSbd').value.trim();
    const codeName = document.getElementById('editCode').value.trim() || code.name;

    if (!sbd) {
      toast('Vui lòng nhập SBD trước khi lưu', 'warning');
      return;
    }

    // Check duplicate SBD in same exam
    const existing = await DB.getByIndex('results', 'examId', exam.id);
    const dup = existing.find(r => r.sbd === sbd && r.codeId === code.id);
    if (dup) {
      const ok = await confirmDialog({
        title: 'SBD trùng lặp',
        message: `Đã có bài chấm SBD ${sbd} (mã đề ${codeName}) trong đề này. Bạn có muốn ghi đè không?`,
        confirmText: 'Ghi đè', danger: true
      });
      if (!ok) return;
      await DB.delete('results', dup.id);
    }

    // Convert image to dataURL for storage (small)
    const thumbCanvas = document.createElement('canvas');
    const imgEl = state.imageEl;
    const maxW = 1200;
    const scale = Math.min(1, maxW / imgEl.naturalWidth);
    thumbCanvas.width = imgEl.naturalWidth * scale;
    thumbCanvas.height = imgEl.naturalHeight * scale;
    thumbCanvas.getContext('2d').drawImage(imgEl, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const imageData = thumbCanvas.toDataURL('image/jpeg', 0.75);

    const record = {
      examId: exam.id, examName: exam.name,
      codeId: code.id, codeName,
      sbd,
      status: g.needsReview ? 'needs_review' : 'graded',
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
      elapsed: sr.elapsed
    };

    const saved = await DB.saveResult(record);
    toast(`Đã lưu kết quả cho SBD ${sbd}`, 'success');
    // Optionally update SBD in state
    if (state.scanResult.sbd) state.scanResult.sbd.value = sbd;
  }

  /* ---------- Register route ---------- */
  function register() {
    global.FastMarkApp.registerRoute(
      'grade', { title: 'Chấm online' }, renderGrade
    );
  }

  global.FastMarkGrade = { register };
})(window);