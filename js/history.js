/* =========================================================
   FASTMARK HISTORY
   Danh sách bài đã chấm · xem chi tiết · sửa · xoá
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const GR = global.FastMarkGrading;
  const { escapeHtml, formatDate, formatNumber, toast, confirmDialog } = global.FastMarkUI;

  let state = { results: [], exams: [], filters: { examId: '', status: '', search: '', dateFrom: '' } };

  async function renderHistory({ content, params }) {
    if (params[0]) return renderDetail(content, params[0]);
    await loadAll();
    content.innerHTML = buildLayout();
    bindEvents(content);
    renderList();
  }

  async function loadAll() {
    state.results = await DB.getAll('results');
    state.exams = await DB.getAll('exams');
    state.results.sort((a, b) => (a.gradedAt < b.gradedAt ? 1 : -1));
  }

  function buildLayout() {
    const examOpts = state.exams.map(e =>
      `<option value="${e.id}">${escapeHtml(e.name)}</option>`
    ).join('');

    return `
      <div class="card mb-2">
        <div class="card-header">
          <div class="card-title">🕘 Lịch sử chấm</div>
          <div class="card-actions">
            <span class="muted" id="hsCount"></span>
          </div>
        </div>
        <div class="card-body" style="padding-bottom:0">
          <div class="batch-toolbar">
            <input type="search" class="input" id="hsSearch" placeholder="🔍 Tìm theo SBD…">
            <select class="select" id="hsExam"><option value="">Tất cả đề</option>${examOpts}</select>
            <select class="select" id="hsStatus">
              <option value="">Tất cả trạng thái</option>
              <option value="graded">Đã chấm</option>
              <option value="needs_review">Cần kiểm tra</option>
              <option value="failed">Lỗi</option>
            </select>
          </div>
        </div>
        <div id="hsList"></div>
      </div>
    `;
  }

  function bindEvents(content) {
    document.getElementById('hsSearch').addEventListener('input', (e) => {
      state.filters.search = e.target.value; renderList();
    });
    document.getElementById('hsExam').addEventListener('change', (e) => {
      state.filters.examId = e.target.value; renderList();
    });
    document.getElementById('hsStatus').addEventListener('change', (e) => {
      state.filters.status = e.target.value; renderList();
    });
        /* Phase 5: nút kiểm tra SBD trùng */
    const dupBtn = document.createElement('button');
    dupBtn.className = 'btn btn-sm';
    dupBtn.innerHTML = '⚠ SBD trùng';
    dupBtn.title = 'Phát hiện SBD trùng trong đề đang chọn';
    dupBtn.addEventListener('click', async () => {
      const examId = state.filters.examId;
      if (!examId) {
        global.FastMarkUI.toast('Chọn đề thi trước để kiểm tra SBD trùng', 'warning');
        return;
      }
      await global.FastMarkRegrade.renderDuplicateManager(examId);
    });
    document.querySelector('.batch-toolbar')?.appendChild(dupBtn);
  }

  function renderList() {
    let list = state.results.slice();
    const f = state.filters;
    if (f.examId) list = list.filter(r => r.examId === f.examId);
    if (f.status) list = list.filter(r => r.status === f.status);
    if (f.search) {
      const q = f.search.toLowerCase();
      list = list.filter(r => (r.sbd || '').toLowerCase().includes(q) || (r.examName || '').toLowerCase().includes(q));
    }

    document.getElementById('hsCount').textContent = `${list.length} bài`;

    const host = document.getElementById('hsList');
    if (!list.length) {
      host.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" style="font-size:26px">🕘</div>
          <h3>${state.results.length ? 'Không có bài phù hợp' : 'Chưa có bài nào được chấm'}</h3>
          <p>${state.results.length ? 'Thử thay đổi bộ lọc.' : 'Vào Chấm online hoặc Chấm hàng loạt để bắt đầu.'}</p>
        </div>`;
      return;
    }

    host.innerHTML = `
      <div class="table-wrap" style="border:none;border-radius:0">
        <table class="table">
          <thead><tr>
            <th style="width:40px">#</th>
            <th>SBD</th>
            <th>Đề thi</th>
            <th>Mã</th>
            <th class="num">Tổng</th>
            <th>Trạng thái</th>
            <th>Thời gian</th>
            <th style="width:100px"></th>
          </tr></thead>
          <tbody>
            ${list.map((r, i) => `
              <tr data-id="${r.id}" class="hs-row">
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(r.sbd || '—')}</strong></td>
                <td>${escapeHtml(r.examName || '—')}</td>
                <td>${escapeHtml(r.codeName || '—')}</td>
                <td class="num"><strong>${formatNumber(r.scores?.total ?? 0, 2)}</strong></td>
                <td>${statusBadge(r.status)}</td>
                <td>${formatDate(r.gradedAt)}</td>
                <td>
                  <button class="btn btn-sm" data-open="${r.id}">Xem</button>
                  <button class="btn-link" data-del="${r.id}" title="Xoá">🗑</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    host.addEventListener('click', async (ev) => {
      const openBtn = ev.target.closest('[data-open]');
      if (openBtn) { location.hash = `#/history/${openBtn.dataset.open}`; return; }
      const delBtn = ev.target.closest('[data-del]');
      if (delBtn) {
        ev.stopPropagation();
        const id = delBtn.dataset.del;
        const ok = await confirmDialog({
          title: 'Xoá bài chấm',
          message: 'Xoá bài chấm này? Hành động không thể hoàn tác.',
          confirmText: 'Xoá', danger: true
        });
        if (!ok) return;
        await DB.delete('results', id);
        toast('Đã xoá', 'success');
        await loadAll();
        renderList();
      }
    });
  }

  function statusBadge(status) {
    if (status === 'graded') return '<span class="badge badge-success">✓ Đã chấm</span>';
    if (status === 'needs_review') return '<span class="badge badge-warning">⚠ Cần KT</span>';
    if (status === 'failed') return '<span class="badge badge-danger">✗ Lỗi</span>';
    return `<span class="badge">${escapeHtml(status || '—')}</span>`;
  }

  /* ---------- Detail ---------- */
  async function renderDetail(content, resultId) {
    const r = await DB.get('results', resultId);
    if (!r) {
      content.innerHTML = `<div class="empty-state"><h3>Không tìm thấy bài chấm</h3><a href="#/history" class="btn btn-primary">← Lịch sử</a></div>`;
      return;
    }

    const exam = await DB.get('exams', r.examId);
    const code = exam?.codes.find(c => c.id === r.codeId) || exam?.codes.find(c => c.name === r.codeName) || exam?.codes[0];

    content.innerHTML = `
      <div class="flex justify-between items-center mb-2">
        <button class="btn btn-ghost" id="hxBack">← Lịch sử chấm</button>
                <div class="flex gap-1">
          <button class="btn btn-sm" id="hxPrint">📄 In phiếu điểm</button>
          <button class="btn btn-sm" id="hxDel">🗑 Xoá</button>
        </div>
      </div>

      <div class="card mb-2">
        <div class="card-body">
          <div class="hx-header">
            <div>
              <div class="hx-exam">${escapeHtml(r.examName || '—')}</div>
              <div class="hx-meta">
                <span>SBD: <strong>${escapeHtml(r.sbd || '—')}</strong></span>
                <span>Mã đề: <strong>${escapeHtml(r.codeName || '—')}</strong></span>
                <span>Thời gian: ${formatDate(r.gradedAt)}</span>
              </div>
            </div>
            <div class="hx-score">
              <div class="hx-score-val">${formatNumber(r.scores?.total ?? 0, 2)}</div>
              <div class="hx-score-max">/ ${formatNumber(r.scores?.max ?? 0, 2)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-2 mb-2">
        <div class="card">
          <div class="card-header"><div class="card-title">📷 Ảnh phiếu</div></div>
          <div class="card-body" style="text-align:center">
            ${r.imageData
              ? `<img src="${r.imageData}" style="max-width:100%;max-height:380px;border-radius:8px;border:1px solid var(--border)" alt="Phiếu gốc">`
              : `<div class="empty-state" style="padding:30px 12px"><p class="muted">Không có ảnh lưu kèm</p></div>`}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">📋 Điểm từng phần</div></div>
          <div class="card-body">
            <table class="table">
              <tbody>
                <tr><td>Phần I</td><td class="num">${formatNumber(r.scores?.part1 ?? 0, 2)} / ${formatNumber(r.scores?.part1Max ?? 0, 2)}</td></tr>
                <tr><td>Phần II</td><td class="num">${formatNumber(r.scores?.part2 ?? 0, 2)} / ${formatNumber(r.scores?.part2Max ?? 0, 2)}</td></tr>
                <tr><td>Phần III</td><td class="num">${formatNumber(r.scores?.part3 ?? 0, 2)} / ${formatNumber(r.scores?.part3Max ?? 0, 2)}</td></tr>
                <tr style="background:var(--brand-soft)"><td><strong>Tổng</strong></td><td class="num"><strong style="color:var(--brand)">${formatNumber(r.scores?.total ?? 0, 2)} / ${formatNumber(r.scores?.max ?? 0, 2)}</strong></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card mb-2">
        <div class="card-header">
          <div class="card-title">🔍 Đáp án nhận diện</div>
          <div class="card-actions"><span class="muted" style="font-size:12px">Nhấn câu để sửa</span></div>
        </div>
        <div class="card-body">
          <div class="review-tabs" id="hxTabs">
            <button class="review-tab active" data-tab="1">Phần I</button>
            <button class="review-tab" data-tab="2">Phần II</button>
            <button class="review-tab" data-tab="3">Phần III</button>
          </div>
          <div class="review-content" id="hxContent"></div>
        </div>
      </div>
    `;

    document.getElementById('hxBack').addEventListener('click', () => location.hash = '#/history');
    document.getElementById('hxDel').addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'Xoá bài chấm', message: 'Xoá bài này?', confirmText: 'Xoá', danger: true });
      if (!ok) return;
      await DB.delete('results', r.id);
      toast('Đã xoá', 'success');
      location.hash = '#/history';
    });

    // Tabs
    document.getElementById('hxTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.review-tab'); if (!t) return;
      document.querySelectorAll('.review-tab').forEach(x => x.classList.toggle('active', x === t));
      renderTab(parseInt(t.dataset.tab, 10), r, code);
    });
    renderTab(1, r, code);
  }

  function renderTab(partNum, r, code) {
    const host = document.getElementById('hxContent');
    const details = r.details?.[`part${partNum}`] || [];
    if (!details.length) { host.innerHTML = '<p class="muted">Không có dữ liệu</p>'; return; }

    if (partNum === 1 || partNum === 3) {
      host.innerHTML = `<div class="question-grid">${details.map(d => `
        <div class="q-cell ${statusClass(d.status)}" data-q="${d.q}" title="Nhấn để sửa">
          <div class="qc-num">${d.q}</div>
          <div class="qc-ans">${escapeHtml(d.studentAnswer || '—')}</div>
          <div class="qc-key">${escapeHtml(d.keyAnswer || '?')}</div>
          <div class="qc-score">${formatNumber(d.score, 2)}</div>
        </div>
      `).join('')}</div>`;
      host.querySelectorAll('.q-cell').forEach(el => {
        el.addEventListener('click', () => editSimple(r, code, partNum, parseInt(el.dataset.q, 10)));
      });
    } else {
      host.innerHTML = details.map(d => `
        <div class="q-row2 ${statusClass(d.status)}">
          <div class="qr2-num">Câu ${d.q}</div>
          <div class="qr2-subs">
            ${d.subs.map(s => `
              <span class="qr2-sub ${statusClass(s.status)}" data-q="${d.q}" data-sub="${s.sub}" title="Nhấn để sửa">
                <em>${s.label})</em> ${s.studentAnswer || '—'} / ${s.keyAnswer || '?'}
              </span>`).join('')}
          </div>
          <div class="qr2-score">${formatNumber(d.score, 2)}<span class="muted">/${formatNumber(d.max, 2)}</span></div>
        </div>
      `).join('');
      host.querySelectorAll('.qr2-sub').forEach(el => {
        el.addEventListener('click', () => editTf(r, code, parseInt(el.dataset.q, 10), parseInt(el.dataset.sub, 10)));
      });
    }
  }

  function statusClass(s) {
    return ({ correct: 'st-correct', wrong: 'st-wrong', blank: 'st-blank', review: 'st-review', partial: 'st-partial', no_key: 'st-nokey' })[s] || 'st-blank';
  }

  async function editSimple(r, code, partNum, q) {
    const detail = r.details[`part${partNum}`].find(d => d.q === q);
    if (!detail) return;
    let body, actions;
    if (partNum === 1) {
      body = `<div class="field"><label>Câu ${q} · Đáp án học sinh</label>
        <div class="edit-choices">
          ${['A','B','C','D'].map(o => `<button class="choice-btn big ${detail.studentAnswer === o ? 'active' : ''}" data-val="${o}">${o}</button>`).join('')}
          <button class="choice-btn big" data-val="">⊘</button>
        </div>
      </div>
      <p class="mt-2 muted">Đáp án chuẩn: <strong>${detail.keyAnswer || '—'}</strong></p>`;
      actions = [{
        label: 'Lưu', variant: 'primary', onClick: async () => {
          const a = document.querySelector('.edit-choices .choice-btn.active');
          if (!a) return false;
          detail.studentAnswer = a.dataset.val || null;
          GR.recalculateQuestion(detail, code, 1);
          await saveAndRefresh(r);
          return true;
        }
      }, { label: 'Huỷ', onClick: () => false }];
    } else {
      body = `<div class="field"><label>Câu ${q} · Đáp án học sinh</label>
        <input class="input" id="hxEditAns" value="${escapeHtml(detail.studentAnswer || '')}"></div>
        <p class="mt-2 muted">Đáp án chuẩn: <strong>${escapeHtml(detail.keyAnswer || '')}</strong></p>`;
      actions = [{
        label: 'Lưu', variant: 'primary', onClick: async () => {
          detail.studentAnswer = document.getElementById('hxEditAns').value.trim() || null;
          GR.recalculateQuestion(detail, code, 3);
          await saveAndRefresh(r);
          return true;
        }
      }, { label: 'Huỷ', onClick: () => false }];
    }
    await global.FastMarkUI.openModal({ title: `Sửa câu ${q}`, body, actions });
    document.querySelectorAll('.edit-choices .choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.edit-choices .choice-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  async function editTf(r, code, q, sub) {
    const detail = r.details.part2.find(d => d.q === q);
    const sd = detail.subs[sub];
    const body = `<div class="field"><label>Câu ${q}${sd.label})</label>
      <div class="edit-choices">
        <button class="choice-btn big ${sd.studentAnswer === 'D' ? 'active' : ''}" data-val="D">Đúng</button>
        <button class="choice-btn big ${sd.studentAnswer === 'S' ? 'active' : ''}" data-val="S">Sai</button>
        <button class="choice-btn big" data-val="">⊘</button>
      </div></div>
      <p class="mt-2 muted">Chuẩn: <strong>${sd.keyAnswer === 'D' ? 'Đúng' : 'Sai'}</strong></p>`;
    await global.FastMarkUI.openModal({
      title: `Sửa câu ${q}${sd.label})`, body,
      actions: [{
        label: 'Lưu', variant: 'primary', onClick: async () => {
          const a = document.querySelector('.edit-choices .choice-btn.active');
          if (!a) return false;
          sd.studentAnswer = a.dataset.val || null;
          GR.recalculateQuestion(detail, code, 2);
          await saveAndRefresh(r);
          return true;
        }
      }, { label: 'Huỷ', onClick: () => false }]
    });
    document.querySelectorAll('.edit-choices .choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.edit-choices .choice-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  async function saveAndRefresh(r) {
    // Build fresh result object with recomputed totals
    const fresh = {
      part1: { details: r.details.part1, correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0 },
      part2: { details: r.details.part2, correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0, correctSubs: 0 },
      part3: { details: r.details.part3, correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0 },
      total: { score: 0, max: 0 },
      needsReview: false
    };
    GR.recomputeTotals(fresh);
    r.scores = {
      part1: fresh.part1.score, part1Max: fresh.part1.max, part1Correct: fresh.part1.correct,
      part2: fresh.part2.score, part2Max: fresh.part2.max, part2CorrectSubs: fresh.part2.correctSubs,
      part3: fresh.part3.score, part3Max: fresh.part3.max, part3Correct: fresh.part3.correct,
      total: fresh.total.score, max: fresh.total.max
    };
    r.status = fresh.needsReview ? 'needs_review' : 'graded';
    r.edited = true;
    r.editHistory = r.editHistory || [];
    r.editHistory.push({ at: new Date().toISOString(), scores: r.scores });
    await DB.put('results', r);
    toast('Đã lưu thay đổi', 'success', 1500);
    global.FastMarkApp.renderRoute();
  }

  function register() {
    global.FastMarkApp.registerRoute('history', { title: 'Lịch sử chấm' }, renderHistory);
  }
  global.FastMarkHistory = { register };
})(window); 
