/* =========================================================
   FASTMARK EXAM LIBRARY & EDITOR
   - Danh sách đề thi (tìm kiếm, lọc, sắp xếp)
   - Tạo / sửa / nhân bản / xoá đề
   - Nhiều mã đề trong 1 đề thi
   - Editor đáp án cho từng mã đề
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, formatDate, formatNumber } = global.FastMarkUI;
  const AK = global.FastMarkAnswerKey;

  /* =========================================================
     EXAM LIBRARY (route: exams)
     ========================================================= */
  async function renderLibrary({ content, params }) {
    // Route con: exam/editor
    if (params[0] === 'edit' && params[1]) {
      return renderExamEditor(content, params[1]);
    }
    if (params[0] === 'new') {
      return openCreateExamModal();
    }

    const exams = await DB.getAll('exams');
    const allResults = await DB.getAll('results');
    const resultCounts = {};
    allResults.forEach(r => { resultCounts[r.examId] = (resultCounts[r.examId] || 0) + 1; });

    // Build filter options
    const subjects = [...new Set(exams.map(e => e.subject).filter(Boolean))].sort();
    const grades = [...new Set(exams.map(e => e.grade).filter(Boolean))].sort();

    content.innerHTML = `
      <div class="exam-toolbar">
        <input type="search" class="input search-input" id="exSearch"
               placeholder="🔍 Tìm theo tên đề, môn, mã đề…">
        <select class="select" id="exFilterSubject">
          <option value="">Tất cả môn</option>
          ${subjects.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
        </select>
        <select class="select" id="exFilterGrade">
          <option value="">Tất cả khối</option>
          ${grades.map(g => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('')}
        </select>
        <select class="select" id="exSort">
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="name">Tên A→Z</option>
        </select>
        <button class="btn btn-primary" id="btnCreateExam">+ Tạo đề thi mới</button>
      </div>
      <div class="muted mb-2" id="exCount"></div>
      <div id="exList"></div>
    `;

    const listEl = document.getElementById('exList');
    const countEl = document.getElementById('exCount');

    function applyFilters() {
      const q = (document.getElementById('exSearch').value || '').toLowerCase().trim();
      const fSubject = document.getElementById('exFilterSubject').value;
      const fGrade = document.getElementById('exFilterGrade').value;
      const sortBy = document.getElementById('exSort').value;

      let filtered = exams.filter(e => {
        if (fSubject && e.subject !== fSubject) return false;
        if (fGrade && e.grade !== fGrade) return false;
        if (q) {
          const hay = `${e.name} ${e.subject} ${e.grade} ${e.year}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (sortBy === 'newest') filtered.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      else if (sortBy === 'oldest') filtered.sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1));
      else if (sortBy === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name, 'vi'));

      countEl.textContent = `Hiển thị ${filtered.length} / ${exams.length} đề thi`;

      if (!filtered.length) {
        listEl.innerHTML = `
          <div class="card"><div class="card-body">
            <div class="empty-state">
              <div class="empty-icon" style="font-size:26px">📚</div>
              <h3>${exams.length ? 'Không có đề thi phù hợp' : 'Chưa có đề thi nào'}</h3>
              <p>${exams.length ? 'Thử thay đổi bộ lọc hoặc từ khoá tìm kiếm.' : 'Hãy tạo đề thi đầu tiên của bạn!'}</p>
              ${exams.length ? '' : '<button class="btn btn-primary" onclick="location.hash=\'#/exams/new\'">+ Tạo đề thi mới</button>'}
            </div>
          </div></div>`;
        return;
      }

      listEl.innerHTML = `<div class="exam-grid">${filtered.map(e => renderExamCard(e, resultCounts[e.id] || 0)).join('')}</div>`;
    }

    /* Bind filters */
    ['exSearch', 'exFilterSubject', 'exFilterGrade', 'exSort'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', applyFilters);
    });

    document.getElementById('btnCreateExam').addEventListener('click', () => {
      location.hash = '#/exams/new';
    });

    /* Card actions */
    listEl.addEventListener('click', async (ev) => {
      const card = ev.target.closest('.exam-card');
      if (!card) return;
      const examId = card.dataset.examId;

      /* Action buttons */
      const btn = ev.target.closest('[data-action]');
      if (btn) {
        ev.stopPropagation();
        const action = btn.dataset.action;
        if (action === 'open') location.hash = `#/exams/edit/${examId}`;
        else if (action === 'duplicate') await duplicateExam(examId);
        else if (action === 'delete') await deleteExamFlow(examId);
        return;
      }

      /* Click card body */
      location.hash = `#/exams/edit/${examId}`;
    });

    applyFilters();
  }

  function renderExamCard(exam, resultCount) {
    const activeCode = exam.codes?.find(c => c.id === exam.activeCodeId) || exam.codes?.[0];
    const totals = activeCode ? AK.computeTotals(activeCode) : { totalMax: 0 };
    const totalQ = activeCode
      ? (activeCode.part1.count + activeCode.part2.count + activeCode.part3.count)
      : 0;
    const codeCount = exam.codes?.length || 0;

    return `
      <div class="card exam-card" data-exam-id="${exam.id}">
        <div class="exam-name">${escapeHtml(exam.name)}</div>
        <div class="exam-meta">
          ${exam.subject ? `<span class="badge">${escapeHtml(exam.subject)}</span>` : ''}
          ${exam.grade ? `<span class="badge">Khối ${escapeHtml(exam.grade)}</span>` : ''}
          ${exam.year ? `<span class="badge badge-info">${escapeHtml(exam.year)}</span>` : ''}
        </div>
        <div class="exam-stats">
          <div class="exam-stat"><strong>${totalQ}</strong><span>Câu hỏi</span></div>
          <div class="exam-stat"><strong>${formatNumber(totals.totalMax)}</strong><span>Điểm tối đa</span></div>
          <div class="exam-stat"><strong>${codeCount}</strong><span>Mã đề</span></div>
          <div class="exam-stat"><strong>${resultCount}</strong><span>Bài chấm</span></div>
        </div>
        <div class="exam-actions">
          <button class="btn btn-sm btn-primary" data-action="open">Mở</button>
          <button class="btn btn-sm" data-action="duplicate">Nhân bản</button>
          <button class="btn btn-sm btn-danger" data-action="delete">Xoá</button>
        </div>
      </div>
    `;
  }

  async function duplicateExam(examId) {
    const exam = await DB.get('exams', examId);
    if (!exam) return;
    const now = new Date().toISOString();
    const clone = JSON.parse(JSON.stringify(exam));
    clone.id = DB.uid('exam');
    clone.name = `${exam.name} (bản sao)`;
    clone.createdAt = now;
    clone.updatedAt = now;
    // New IDs for codes
    clone.codes = clone.codes.map(c => ({ ...c, id: DB.uid('code') }));
    clone.activeCodeId = clone.codes[0]?.id || null;
    await DB.put('exams', clone);
    await DB.logHistory('exam.duplicate', { examId: clone.id, name: clone.name, fromId: examId });
    global.FastMarkUI.toast('Đã nhân bản đề thi', 'success');
    global.FastMarkApp.renderRoute();
  }

  async function deleteExamFlow(examId) {
    const exam = await DB.get('exams', examId);
    if (!exam) return;
    const results = await DB.getByIndex('results', 'examId', examId);
    const msg = results.length
      ? `Xoá đề thi "${exam.name}"?\n\nCẢNH BÁO: Sẽ xoá luôn ${results.length} bài chấm liên quan. Không thể hoàn tác!`
      : `Xoá đề thi "${exam.name}"? Hành động này không thể hoàn tác.`;
    const ok = await global.FastMarkUI.confirmDialog({
      title: 'Xoá đề thi',
      message: msg,
      confirmText: 'Xoá',
      danger: true
    });
    if (!ok) return;
    await DB.deleteExam(examId);
    global.FastMarkUI.toast('Đã xoá đề thi', 'success');
    global.FastMarkApp.renderRoute();
  }

  /* =========================================================
     CREATE EXAM MODAL
     ========================================================= */
  async function openCreateExamModal() {
    const body = `
      <div class="field mb-2">
        <label>Tên đề thi *</label>
        <input class="input" id="neName" placeholder="VD: Toán 11 – Kiểm tra giữa kỳ I" autofocus>
      </div>
      <div class="grid grid-2">
        <div class="field">
          <label>Môn học</label>
          <input class="input" id="neSubject" placeholder="VD: Toán">
        </div>
        <div class="field">
          <label>Khối lớp</label>
          <input class="input" id="neGrade" placeholder="VD: 11">
        </div>
      </div>
      <div class="field mt-2">
        <label>Năm học</label>
        <input class="input" id="neYear" placeholder="VD: 2024–2025">
      </div>
      <div class="field mt-2">
        <label>Mô tả (tuỳ chọn)</label>
        <textarea class="textarea" id="neDesc" placeholder="Ghi chú ngắn về đề thi…" style="font-family:inherit"></textarea>
      </div>
    `;

    const result = await global.FastMarkUI.openModal({
      title: 'Tạo đề thi mới',
      body,
      actions: [
        {
          label: 'Huỷ',
          onClick: () => false
        },
        {
          label: 'Tạo đề',
          variant: 'primary',
          onClick: async () => {
            const name = document.getElementById('neName').value.trim();
            if (!name) {
              global.FastMarkUI.toast('Vui lòng nhập tên đề thi', 'warning');
              return false;
            }
            const exam = await DB.createExam({
              name,
              subject: document.getElementById('neSubject').value.trim(),
              grade: document.getElementById('neGrade').value.trim(),
              year: document.getElementById('neYear').value.trim(),
              description: document.getElementById('neDesc').value.trim()
            });
            global.FastMarkUI.toast('Đã tạo đề thi. Bắt đầu thiết lập đáp án!', 'success');
            location.hash = `#/exams/edit/${exam.id}`;
            return true;
          }
        }
      ]
    });
  }

  /* =========================================================
     EXAM EDITOR (route: exams/edit/:id)
     ========================================================= */
  async function renderExamEditor(content, examId) {
    const exam = await DB.get('exams', examId);
    if (!exam) {
      content.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">⚠️</div>
          <h3>Không tìm thấy đề thi</h3>
          <a href="#/exams" class="btn btn-primary">← Về thư viện</a>
        </div>`;
      return;
    }

    /* Đảm bảo cấu trúc */
    if (!exam.codes || !exam.codes.length) {
      exam.codes = [DB.buildDefaultCode('101')];
      exam.activeCodeId = exam.codes[0].id;
    }
    if (!exam.activeCodeId || !exam.codes.find(c => c.id === exam.activeCodeId)) {
      exam.activeCodeId = exam.codes[0].id;
    }
    exam.codes.forEach(c => AK.ensureCodeShape(c));

    /* Track thay đổi */
    let dirty = false;
    let saveTimer = null;
    let currentEditor = null;

    const saveNow = async (indicator) => {
      if (!dirty) return;
      dirty = false;
      try {
        await DB.put('exams', exam);
        if (indicator) {
          indicator.textContent = '✓ Đã lưu';
          indicator.className = 'save-indicator show saved';
          setTimeout(() => { indicator.classList.remove('show'); }, 1500);
        }
      } catch (err) {
        console.error(err);
        global.FastMarkUI.toast('Lỗi khi lưu đề thi: ' + err.message, 'danger');
      }
    };

    const scheduleSave = (indicator) => {
      dirty = true;
      if (indicator) {
        indicator.textContent = 'Đang lưu…';
        indicator.className = 'save-indicator show saving';
      }
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        saveNow(indicator);
      }, 600);
    };

    /* Render lần đầu */
    content.innerHTML = `
      <div class="exam-editor-header">
        <button class="btn btn-ghost" id="eeBack" title="Quay lại thư viện">
          ← Quay lại
        </button>
        <input type="text" class="exam-title-input" id="eeName"
               value="${escapeHtml(exam.name)}" placeholder="Tên đề thi">
        <span class="save-indicator" id="eeSaveInd"></span>
        <button class="btn" id="eeSaveBtn">Lưu</button>
      </div>

      <div class="exam-meta-grid">
        <div class="field">
          <label>Môn học</label>
          <input class="input" id="eeSubject" value="${escapeHtml(exam.subject || '')}" placeholder="VD: Toán">
        </div>
        <div class="field">
          <label>Khối lớp</label>
          <input class="input" id="eeGrade" value="${escapeHtml(exam.grade || '')}" placeholder="VD: 11">
        </div>
        <div class="field">
          <label>Năm học</label>
          <input class="input" id="eeYear" value="${escapeHtml(exam.year || '')}" placeholder="VD: 2024–2025">
        </div>
        <div class="field">
          <label>Ngày tạo</label>
          <input class="input" value="${formatDate(exam.createdAt)}" disabled>
        </div>
        <div class="field">
          <label>Mô tả</label>
          <input class="input" id="eeDesc" value="${escapeHtml(exam.description || '')}" placeholder="Ghi chú ngắn…">
        </div>
      </div>

      <div class="code-manager">
        <div class="code-tabs" id="eeCodeTabs"></div>
        <button class="btn btn-sm" id="eeAddCode">+ Thêm mã đề</button>
      </div>

      <div id="eeAnswerKey"></div>
    `;

    const indicator = document.getElementById('eeSaveInd');
    const answerKeyHost = document.getElementById('eeAnswerKey');

    /* Bind header */
    document.getElementById('eeBack').addEventListener('click', async () => {
      if (currentEditor) currentEditor.flush();
      await saveNow(indicator);
      location.hash = '#/exams';
    });
    document.getElementById('eeSaveBtn').addEventListener('click', async () => {
      if (currentEditor) currentEditor.flush();
      await saveNow(indicator);
      global.FastMarkUI.toast('Đã lưu đề thi', 'success', 1800);
    });

    ['eeName', 'eeSubject', 'eeGrade', 'eeYear', 'eeDesc'].forEach(id => {
      document.getElementById(id).addEventListener('input', () => {
        const val = document.getElementById(id).value;
        if (id === 'eeName') exam.name = val.trim() || 'Đề không tên';
        else if (id === 'eeSubject') exam.subject = val.trim();
        else if (id === 'eeGrade') exam.grade = val.trim();
        else if (id === 'eeYear') exam.year = val.trim();
        else if (id === 'eeDesc') exam.description = val.trim();
        scheduleSave(indicator);
      });
    });

    /* ========== Code manager ========== */
    function renderCodeTabs() {
      const host = document.getElementById('eeCodeTabs');
      host.innerHTML = exam.codes.map(c => `
        <button class="code-tab ${c.id === exam.activeCodeId ? 'active' : ''}" data-code-id="${c.id}">
          Mã ${escapeHtml(c.name)}
          ${exam.codes.length > 1
            ? `<span class="code-del" data-del-code="${c.id}" title="Xoá mã đề">×</span>`
            : ''}
        </button>
      `).join('');
    }

    function renderAnswerKeyForActive() {
      const code = exam.codes.find(c => c.id === exam.activeCodeId) || exam.codes[0];
      exam.activeCodeId = code.id;
      if (currentEditor && currentEditor.destroy) currentEditor.destroy();
      currentEditor = AK.renderEditor(answerKeyHost, code, {
        onChange: () => scheduleSave(indicator)
      });
    }

    document.getElementById('eeCodeTabs').addEventListener('click', async (ev) => {
      const delBtn = ev.target.closest('[data-del-code]');
      if (delBtn) {
        ev.stopPropagation();
        const codeId = delBtn.dataset.delCode;
        if (exam.codes.length <= 1) return;
        const code = exam.codes.find(c => c.id === codeId);
        const ok = await global.FastMarkUI.confirmDialog({
          title: 'Xoá mã đề',
          message: `Xoá mã đề "${code.name}"? Cấu hình đáp án của mã này sẽ mất.`,
          confirmText: 'Xoá',
          danger: true
        });
        if (!ok) return;
        exam.codes = exam.codes.filter(c => c.id !== codeId);
        if (exam.activeCodeId === codeId) exam.activeCodeId = exam.codes[0].id;
        renderCodeTabs();
        renderAnswerKeyForActive();
        scheduleSave(indicator);
        return;
      }

      const tab = ev.target.closest('.code-tab');
      if (!tab) return;
      const codeId = tab.dataset.codeId;
      if (codeId === exam.activeCodeId) return;
      if (currentEditor) currentEditor.flush();
      exam.activeCodeId = codeId;
      renderCodeTabs();
      renderAnswerKeyForActive();
      scheduleSave(indicator);
    });

    document.getElementById('eeAddCode').addEventListener('click', async () => {
      const body = `
        <div class="field">
          <label>Tên mã đề mới *</label>
          <input class="input" id="newCodeName" placeholder="VD: 102, 103, 104…" autofocus>
        </div>
        <div class="field mt-2">
          <label>Nhân bản từ mã có sẵn (tuỳ chọn)</label>
          <select class="select" id="newCodeSource">
            <option value="">— Tạo mới hoàn toàn —</option>
            ${exam.codes.map(c => `<option value="${c.id}">Nhân bản từ Mã ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
      `;
      const ok = await global.FastMarkUI.openModal({
        title: 'Thêm mã đề',
        body,
        actions: [
          { label: 'Huỷ', onClick: () => false },
          {
            label: 'Thêm',
            variant: 'primary',
            onClick: () => {
              const name = document.getElementById('newCodeName').value.trim();
              if (!name) {
                global.FastMarkUI.toast('Vui lòng nhập tên mã đề', 'warning');
                return false;
              }
              if (exam.codes.some(c => c.name === name)) {
                global.FastMarkUI.toast('Tên mã đề đã tồn tại', 'warning');
                return false;
              }
              const srcId = document.getElementById('newCodeSource').value;
              let newCode;
              if (srcId) {
                const src = exam.codes.find(c => c.id === srcId);
                newCode = JSON.parse(JSON.stringify(src));
                newCode.id = DB.uid('code');
                newCode.name = name;
              } else {
                newCode = DB.buildDefaultCode(name);
              }
              exam.codes.push(newCode);
              exam.activeCodeId = newCode.id;
              renderCodeTabs();
              renderAnswerKeyForActive();
              scheduleSave(indicator);
              global.FastMarkUI.toast(`Đã thêm mã đề ${name}`, 'success');
              return true;
            }
          }
        ]
      });
    });

    /* Init */
    renderCodeTabs();
    renderAnswerKeyForActive();

        /* Phase 5: nút Chấm lại nếu đã có bài chấm */
    try {
      const existingResults = await DB.getByIndex('results', 'examId', examId);
      if (existingResults.length) {
        const header = content.querySelector('.exam-editor-header');
        const btn = document.createElement('button');
        btn.className = 'btn btn-sm';
        btn.id = 'eeRegradeBtn';
        btn.innerHTML = `🔄 Chấm lại (${existingResults.length})`;
        btn.title = 'Chấm lại toàn bộ bài theo đáp án hiện tại';
        btn.addEventListener('click', async () => {
          if (currentEditor) currentEditor.flush();
          await saveNow(indicator);
          await global.FastMarkRegrade.regradeExam(examId);
        });
        const saveBtn = document.getElementById('eeSaveBtn');
        if (saveBtn) header.insertBefore(btn, saveBtn);
      }
    } catch (e) { console.warn(e); }


    /* Flush on leave */
    window.__FM_flushBeforeLeave = async () => {
      if (currentEditor) currentEditor.flush();
      await saveNow(null);
    };
  }

  /* =========================================================
     REGISTER ROUTE
     ========================================================= */
  function register() {
    global.FastMarkApp.registerRoute(
      'exams',
      { title: 'Thư viện đề thi' },
      renderLibrary
    );
  }

  /* =========================================================
     PUBLIC API (cho module 3 - Chấm online - dùng)
     ========================================================= */
  global.FastMarkExams = {
    register,
    list: () => DB.getAll('exams'),
    get: (id) => DB.get('exams', id),
    getActiveCode: (exam) => {
      if (!exam || !exam.codes) return null;
      return exam.codes.find(c => c.id === exam.activeCodeId) || exam.codes[0] || null;
    },
    getCode: (exam, codeName) => {
      if (!exam || !exam.codes) return null;
      return exam.codes.find(c => c.name === codeName) || null;
    }
  };
})(window);