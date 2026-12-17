/* =========================================================
   FASTMARK GLOBAL SEARCH
   Ctrl+K → tìm đề · SBD · lớp · bài chấm
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, formatNumber } = global.FastMarkUI;

  let modalEl = null;
  let results = [];
  let selectedIdx = 0;

  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement('div');
    modalEl.className = 'search-overlay';
    modalEl.hidden = true;
    modalEl.innerHTML = `
      <div class="search-box">
        <div class="search-input-wrap">
          <span class="search-icon">🔍</span>
          <input type="text" class="search-input" id="gsInput"
                 placeholder="Tìm đề thi, SBD, lớp học, bài chấm…"
                 autocomplete="off" spellcheck="false">
          <span class="search-kbd">ESC</span>
        </div>
        <div class="search-results" id="gsResults"></div>
        <div class="search-footer">
          <span><kbd>↑↓</kbd> di chuyển</span>
          <span><kbd>Enter</kbd> mở</span>
          <span><kbd>ESC</kbd> đóng</span>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) close();
    });
    modalEl.querySelector('#gsInput').addEventListener('input', debouncedSearch);
    modalEl.querySelector('#gsInput').addEventListener('keydown', handleKey);
    return modalEl;
  }

  function open() {
    ensureModal();
    modalEl.hidden = false;
    selectedIdx = 0;
    const input = modalEl.querySelector('#gsInput');
    input.value = '';
    input.focus();
    renderEmpty();
  }

  function close() {
    if (!modalEl) return;
    modalEl.hidden = true;
  }

  let searchTimer = null;
  function debouncedSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 140);
  }

  async function runSearch() {
    const input = modalEl.querySelector('#gsInput');
    const q = input.value.trim().toLowerCase();
    const host = modalEl.querySelector('#gsResults');

    if (!q) { renderEmpty(); return; }

    host.innerHTML = '<div class="search-loading">Đang tìm…</div>';
    results = [];

    try {
      /* Đề thi */
      const exams = await DB.getAll('exams');
      exams.forEach(e => {
        const hay = `${e.name} ${e.subject} ${e.grade} ${e.year}`.toLowerCase();
        if (hay.includes(q)) {
          results.push({
            type: 'exam', icon: '📚', label: e.name,
            sub: `${e.subject || '—'} · Khối ${e.grade || '—'}`,
            nav: `#/exams/edit/${e.id}`
          });
        }
      });

      /* Lớp học */
      const classes = await DB.getAll('classes');
      classes.forEach(c => {
        const hay = `${c.name} ${c.grade} ${c.year}`.toLowerCase();
        if (hay.includes(q)) {
          results.push({
            type: 'class', icon: '👥', label: c.name,
            sub: `Khối ${c.grade || '—'} · ${c.students?.length || 0} HS`,
            nav: `#/classes/view/${c.id}`
          });
        }
        /* Học sinh trong lớp */
        (c.students || []).forEach(s => {
          const h = `${s.sbd} ${s.name}`.toLowerCase();
          if (h.includes(q)) {
            results.push({
              type: 'student', icon: '🎓', label: s.name,
              sub: `SBD ${s.sbd} · Lớp ${c.name}`,
              nav: `#/classes/view/${c.id}`
            });
          }
        });
      });

      /* Bài chấm (SBD / tên file) */
      const allResults = await DB.getAll('results');
      allResults.forEach(r => {
        const hay = `${r.sbd} ${r.examName} ${r.codeName} ${r.sourceFile || ''}`.toLowerCase();
        if (hay.includes(q)) {
          results.push({
            type: 'result', icon: '📄',
            label: `SBD ${r.sbd || '(chưa rõ)'} — ${formatNumber(r.scores?.total ?? 0, 2)} điểm`,
            sub: `${r.examName || '—'} · Mã ${r.codeName || '—'}`,
            nav: `#/history/${r.id}`
          });
        }
      });
    } catch (err) {
      host.innerHTML = `<div class="search-empty">Lỗi: ${escapeHtml(err.message)}</div>`;
      return;
    }

    /* Giới hạn 30 kết quả */
    results = results.slice(0, 30);
    selectedIdx = 0;
    renderResults();
  }

  function renderEmpty() {
    const host = modalEl.querySelector('#gsResults');
    host.innerHTML = `
      <div class="search-empty">
        <div style="font-size:24px;margin-bottom:8px">🔍</div>
        <div>Gõ để tìm kiếm đề thi, SBD, lớp học…</div>
        <div class="search-hint">
          <span>💡 Thử: <em>toán</em> · <em>001</em> · <em>11A1</em></span>
        </div>
      </div>
    `;
  }

  function renderResults() {
    const host = modalEl.querySelector('#gsResults');
    if (!results.length) {
      host.innerHTML = `<div class="search-empty">Không tìm thấy kết quả nào</div>`;
      return;
    }
    const groups = {};
    results.forEach((r, i) => {
      if (!groups[r.type]) groups[r.type] = [];
      groups[r.type].push({ ...r, _idx: i });
    });
    const typeLabels = { exam: '📚 Đề thi', class: '👥 Lớp học', student: '🎓 Học sinh', result: '📄 Bài chấm' };

    let html = '';
    for (const [type, items] of Object.entries(groups)) {
      html += `<div class="search-group">${typeLabels[type] || type}</div>`;
      items.forEach(item => {
        html += `
          <div class="search-item ${item._idx === selectedIdx ? 'active' : ''}" data-idx="${item._idx}">
            <div class="si-icon">${item.icon}</div>
            <div class="si-body">
              <div class="si-label">${escapeHtml(item.label)}</div>
              <div class="si-sub">${escapeHtml(item.sub)}</div>
            </div>
            <div class="si-arrow">↵</div>
          </div>
        `;
      });
    }
    host.innerHTML = html;

    host.querySelectorAll('.search-item').forEach(el => {
      el.addEventListener('click', () => go(parseInt(el.dataset.idx, 10)));
      el.addEventListener('mouseenter', () => {
        selectedIdx = parseInt(el.dataset.idx, 10);
        renderResults();
      });
    });

    // Scroll to active
    const active = host.querySelector('.search-item.active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function handleKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = Math.min(results.length - 1, selectedIdx + 1);
      renderResults();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = Math.max(0, selectedIdx - 1);
      renderResults();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (results[selectedIdx]) go(selectedIdx);
      return;
    }
  }

  function go(idx) {
    const r = results[idx];
    if (!r) return;
    close();
    location.hash = r.nav;
  }

  function bindHotkey() {
    document.addEventListener('keydown', (e) => {
      // Ctrl+K hoặc Cmd+K
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const isOpen = modalEl && !modalEl.hidden;
        if (isOpen) close();
        else open();
      }
    });
  }

  function init() {
    bindHotkey();
  }

  global.FastMarkSearch = { init, open, close };
})(window);