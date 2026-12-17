/* =========================================================
   FASTMARK ANSWER KEY EDITOR
   - Part I:  40 câu MC (A/B/C/D) + Set All + điểm từng câu
   - Part II: 8 câu Đúng/Sai (4 ý a,b,c,d) + bảng thang điểm
   - Part III: 12 câu trả lời ngắn (text) + Set All + điểm từng câu
   - Tính tổng điểm realtime, chỉ tính câu đã có đáp án
   ========================================================= */
(function (global) {
  'use strict';

  const { escapeHtml, formatNumber } = global.FastMarkUI;

  /* ---------- Helpers ---------- */
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function toNum(v) {
    const n = parseFloat(v);
    return isNaN(n) ? 0 : n;
  }
  function ensureCodeShape(code) {
    if (!code) code = {};
    code.part1 = code.part1 || {};
    code.part1.count = Math.max(1, parseInt(code.part1.count, 10) || 40);
    code.part1.answers = code.part1.answers || {};
    code.part1.points = code.part1.points || {};

    code.part2 = code.part2 || {};
    code.part2.count = Math.max(1, parseInt(code.part2.count, 10) || 8);
    code.part2.answers = code.part2.answers || {};
    code.part2.scoring = Object.assign(
      { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 },
      code.part2.scoring || {}
    );

    code.part3 = code.part3 || {};
    code.part3.count = Math.max(1, parseInt(code.part3.count, 10) || 12);
    code.part3.answers = code.part3.answers || {};
    code.part3.points = code.part3.points || {};
    return code;
  }

  /* ---------- Compute totals (chỉ tính câu đã có đáp án) ---------- */
  function computeTotals(code) {
    ensureCodeShape(code);

    /* Part I */
    let p1Max = 0, p1Set = 0;
    for (let i = 1; i <= code.part1.count; i++) {
      const a = code.part1.answers[i];
      if (a && ['A', 'B', 'C', 'D'].includes(a)) {
        p1Set++;
        const pt = code.part1.points[i];
        p1Max += (pt != null && !isNaN(pt)) ? toNum(pt) : 0.25;
      }
    }

    /* Part II */
    let p2Max = 0, p2Set = 0, p2Subs = 0;
    const s = code.part2.scoring;
    for (let i = 1; i <= code.part2.count; i++) {
      const a = code.part2.answers[i];
      if (Array.isArray(a) && a.length === 4 && a.every(x => x === 'D' || x === 'S')) {
        p2Set++;
        p2Subs += 4;
        p2Max += toNum(s[4]);
      } else if (Array.isArray(a)) {
        const valid = a.filter(x => x === 'D' || x === 'S').length;
        p2Subs += valid;
      }
    }

    /* Part III */
    let p3Max = 0, p3Set = 0;
    for (let i = 1; i <= code.part3.count; i++) {
      const a = code.part3.answers[i];
      if (a != null && String(a).trim() !== '') {
        p3Set++;
        const pt = code.part3.points[i];
        p3Max += (pt != null && !isNaN(pt)) ? toNum(pt) : 0.25;
      }
    }

    return {
      part1: { max: round2(p1Max), set: p1Set, total: code.part1.count },
      part2: { max: round2(p2Max), set: p2Set, total: code.part2.count, subs: p2Subs, totalSubs: code.part2.count * 4 },
      part3: { max: round2(p3Max), set: p3Set, total: code.part3.count },
      totalMax: round2(p1Max + p2Max + p3Max)
    };
  }

  /* ---------- Render Part I ---------- */
  function renderPart1(code) {
    const { count, answers, points } = code.part1;
    const rows = [];
    for (let i = 1; i <= count; i++) {
      const ans = answers[i] || '';
      const pt = points[i] != null ? points[i] : 0.25;
      const hasAns = !!ans;
      rows.push(`
        <tr data-q="${i}" class="${hasAns ? '' : 'q-unset'}">
          <td class="q-num">${i}</td>
          <td>
            <div class="answer-choices">
              ${['A', 'B', 'C', 'D'].map(opt => `
                <button type="button" class="choice-btn ${ans === opt ? 'active' : ''}"
                        data-part="1" data-q="${i}" data-val="${opt}"
                        title="Chọn ${opt}">${opt}</button>
              `).join('')}
            </div>
          </td>
          <td class="num">
            <input type="number" class="input point-input" data-part="1" data-q="${i}"
                   step="0.05" min="0" value="${pt}">
          </td>
        </tr>
      `);
    }
    return `
      <div class="part-section" data-section="part1">
        <div class="part-header">
          <h3><span class="part-icon">I</span>Phần I – Trắc nghiệm nhiều lựa chọn</h3>
          <div class="part-toolbar">
            <div class="setall-group">
              <label>Set All</label>
              <input type="number" class="input setall-input" data-part="1"
                     step="0.05" min="0" value="0.25" title="Điểm mặc định cho mọi câu">
              <button type="button" class="btn btn-sm apply-setall" data-part="1">Áp dụng</button>
            </div>
            <div class="count-group">
              <label>Số câu</label>
              <input type="number" class="input count-input" data-part="1"
                     step="1" min="1" max="200" value="${count}">
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table answer-table">
            <thead>
              <tr>
                <th style="width:60px">Câu</th>
                <th>Đáp án</th>
                <th style="width:120px" class="num">Điểm</th>
              </tr>
            </thead>
            <tbody>${rows.join('')}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ---------- Render Part II ---------- */
  function renderPart2(code) {
    const { count, answers, scoring } = code.part2;
    const rows = [];
    for (let i = 1; i <= count; i++) {
      const ans = Array.isArray(answers[i]) ? answers[i] : [null, null, null, null];
      const subs = ['a', 'b', 'c', 'd'].map((lbl, idx) => `
        <div class="tb-sub">
          <span class="sub-label">${lbl}</span>
          <button type="button" class="choice-btn small tb-D ${ans[idx] === 'D' ? 'active' : ''}"
                  data-part="2" data-q="${i}" data-sub="${idx}" data-val="D"
                  title="Đúng">Đ</button>
          <button type="button" class="choice-btn small tb-S ${ans[idx] === 'S' ? 'active' : ''}"
                  data-part="2" data-q="${i}" data-sub="${idx}" data-val="S"
                  title="Sai">S</button>
        </div>
      `).join('');
      rows.push(`
        <tr data-q="${i}">
          <td class="q-num">${i}</td>
          <td><div class="tb-subs">${subs}</div></td>
        </tr>
      `);
    }
    const scoringHtml = [1, 2, 3, 4].map(n => `
      <div class="scoring-item">
        <label>${n} ý đúng</label>
        <input type="number" class="input scoring-input" data-n="${n}"
               step="0.05" min="0" value="${scoring[n]}">
      </div>
    `).join('');

    return `
      <div class="part-section" data-section="part2">
        <div class="part-header">
          <h3><span class="part-icon">II</span>Phần II – Trắc nghiệm Đúng / Sai</h3>
          <div class="part-toolbar">
            <div class="count-group">
              <label>Số câu</label>
              <input type="number" class="input count-input" data-part="2"
                     step="1" min="1" max="50" value="${count}">
            </div>
          </div>
        </div>
        <div class="scoring-grid">
          ${scoringHtml}
        </div>
        <div class="table-wrap">
          <table class="table answer-table">
            <thead>
              <tr>
                <th style="width:60px">Câu</th>
                <th>Đáp án (a · b · c · d)</th>
              </tr>
            </thead>
            <tbody>${rows.join('')}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ---------- Render Part III ---------- */
  function renderPart3(code) {
    const { count, answers, points } = code.part3;
    const rows = [];
    for (let i = 1; i <= count; i++) {
      const ans = answers[i] != null ? answers[i] : '';
      const pt = points[i] != null ? points[i] : 0.25;
      rows.push(`
        <tr data-q="${i}">
          <td class="q-num">${i}</td>
          <td>
            <input type="text" class="input p3-answer" data-q="${i}"
                   placeholder="VD: 125, 3.14, -25" value="${escapeHtml(ans)}"
                   style="max-width:220px">
          </td>
          <td class="num">
            <input type="number" class="input point-input" data-part="3" data-q="${i}"
                   step="0.05" min="0" value="${pt}">
          </td>
        </tr>
      `);
    }
    return `
      <div class="part-section" data-section="part3">
        <div class="part-header">
          <h3><span class="part-icon">III</span>Phần III – Trả lời ngắn</h3>
          <div class="part-toolbar">
            <div class="setall-group">
              <label>Set All</label>
              <input type="number" class="input setall-input" data-part="3"
                     step="0.05" min="0" value="0.25">
              <button type="button" class="btn btn-sm apply-setall" data-part="3">Áp dụng</button>
            </div>
            <div class="count-group">
              <label>Số câu</label>
              <input type="number" class="input count-input" data-part="3"
                     step="1" min="1" max="100" value="${count}">
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table answer-table">
            <thead>
              <tr>
                <th style="width:60px">Câu</th>
                <th>Đáp án</th>
                <th style="width:120px" class="num">Điểm</th>
              </tr>
            </thead>
            <tbody>${rows.join('')}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ---------- Render totals card ---------- */
  function renderTotals(code) {
    const t = computeTotals(code);
    return `
      <div class="total-card" data-totals>
        <div class="tot-item">
          <div class="tot-label">Phần I</div>
          <div class="tot-value">${formatNumber(t.part1.max)}</div>
          <div class="tot-sub">${t.part1.set} / ${t.part1.total} câu</div>
        </div>
        <div class="tot-item">
          <div class="tot-label">Phần II</div>
          <div class="tot-value">${formatNumber(t.part2.max)}</div>
          <div class="tot-sub">${t.part2.set} / ${t.part2.total} câu</div>
        </div>
        <div class="tot-item">
          <div class="tot-label">Phần III</div>
          <div class="tot-value">${formatNumber(t.part3.max)}</div>
          <div class="tot-sub">${t.part3.set} / ${t.part3.total} câu</div>
        </div>
        <div class="tot-item grand">
          <div class="tot-label">Tổng điểm tối đa</div>
          <div class="tot-value">${formatNumber(t.totalMax)}</div>
          <div class="tot-sub">Theo cấu hình hiện tại</div>
        </div>
      </div>
    `;
  }

  /* ---------- Main render ---------- */
  function renderEditor(container, code, options = {}) {
    ensureCodeShape(code);
    let saveTimer = null;
    const onChange = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        if (typeof options.onChange === 'function') options.onChange(code);
      }, 400);
    };

    /* Initial build */
    container.innerHTML = `
      ${renderPart1(code)}
      ${renderPart2(code)}
      ${renderPart3(code)}
      ${renderTotals(code)}
    `;

    /* Helper: chỉ cập nhật totals card */
    function updateTotals() {
      const current = container.querySelector('[data-totals]');
      if (!current) return;
      const temp = document.createElement('div');
      temp.innerHTML = renderTotals(code);
      const next = temp.firstElementChild;
      current.replaceWith(next);
    }

    /* Helper: rebuild 1 part (khi count thay đổi) */
    function rebuildPart(partNum) {
      const sel = `[data-section="part${partNum}"]`;
      const old = container.querySelector(sel);
      if (!old) return;
      const html = partNum === 1 ? renderPart1(code)
                 : partNum === 2 ? renderPart2(code)
                 : renderPart3(code);
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      old.replaceWith(tmp.firstElementChild);
      updateTotals();
    }

    /* ---------- Event delegation ---------- */
    const handler = (ev) => {
      const tgt = ev.target;

      /* Choice buttons (A/B/C/D or Đ/S) */
      const choiceBtn = tgt.closest('.choice-btn');
      if (choiceBtn && !choiceBtn.classList.contains('tb-D') && !choiceBtn.classList.contains('tb-S')) {
        const part = parseInt(choiceBtn.dataset.part, 10);
        const q = parseInt(choiceBtn.dataset.q, 10);
        const val = choiceBtn.dataset.val;
        if (part === 1) {
          if (code.part1.answers[q] === val) delete code.part1.answers[q];
          else code.part1.answers[q] = val;
          // Update UI in this row
          const row = choiceBtn.closest('tr');
          row.querySelectorAll('.choice-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.val === code.part1.answers[q]);
          });
          row.classList.toggle('q-unset', !code.part1.answers[q]);
          updateTotals();
          onChange();
        }
        return;
      }

      /* True/False sub buttons */
      if (choiceBtn && (choiceBtn.classList.contains('tb-D') || choiceBtn.classList.contains('tb-S'))) {
        const q = parseInt(choiceBtn.dataset.q, 10);
        const sub = parseInt(choiceBtn.dataset.sub, 10);
        const val = choiceBtn.dataset.val;
        const cur = Array.isArray(code.part2.answers[q]) ? code.part2.answers[q].slice() : [null, null, null, null];
        cur[sub] = (cur[sub] === val) ? null : val;
        // Nếu tất cả null, xoá hẳn
        if (cur.every(x => x === null)) delete code.part2.answers[q];
        else code.part2.answers[q] = cur;
        // Update UI
        const row = choiceBtn.closest('tr');
        row.querySelectorAll('.tb-sub').forEach((subEl, idx) => {
          subEl.querySelectorAll('.choice-btn').forEach(b => {
            b.classList.toggle('active', cur[idx] === b.dataset.val);
          });
        });
        updateTotals();
        onChange();
        return;
      }

      /* Set All buttons */
      const setAllBtn = tgt.closest('.apply-setall');
      if (setAllBtn) {
        const part = parseInt(setAllBtn.dataset.part, 10);
        const group = setAllBtn.closest('.setall-group');
        const inputVal = group.querySelector('.setall-input').value;
        const val = Math.max(0, toNum(inputVal));
        const store = part === 1 ? code.part1 : code.part3;
        for (let i = 1; i <= store.count; i++) {
          store.points[i] = val;
        }
        // Update all point inputs in this part
        container.querySelectorAll(`.point-input[data-part="${part}"]`).forEach(inp => {
          inp.value = val;
        });
        updateTotals();
        onChange();
        if (global.FastMarkUI?.toast) {
          global.FastMarkUI.toast(
            `Đã đặt ${val} điểm/câu cho ${part === 1 ? 'Phần I' : 'Phần III'}`,
            'success', 2000
          );
        }
        return;
      }
    };

    const inputHandler = (ev) => {
      const tgt = ev.target;

      /* Point input (Part I or III) */
      if (tgt.classList.contains('point-input')) {
        const part = parseInt(tgt.dataset.part, 10);
        const q = parseInt(tgt.dataset.q, 10);
        const raw = tgt.value;
        const val = raw === '' ? 0 : parseFloat(raw);
        if (isNaN(val) || val < 0) {
          // Revert
          const store = part === 1 ? code.part1 : code.part3;
          tgt.value = store.points[q] != null ? store.points[q] : 0.25;
          return;
        }
        const store = part === 1 ? code.part1 : code.part3;
        store.points[q] = val;
        updateTotals();
        onChange();
        return;
      }

      /* Part III text answer */
      if (tgt.classList.contains('p3-answer')) {
        const q = parseInt(tgt.dataset.q, 10);
        const val = tgt.value.trim();
        if (val === '') delete code.part3.answers[q];
        else code.part3.answers[q] = val;
        updateTotals();
        onChange();
        return;
      }

      /* Part II scoring */
      if (tgt.classList.contains('scoring-input')) {
        const n = parseInt(tgt.dataset.n, 10);
        const raw = tgt.value;
        const val = raw === '' ? 0 : parseFloat(raw);
        if (isNaN(val) || val < 0) { tgt.value = code.part2.scoring[n]; return; }
        code.part2.scoring[n] = val;
        updateTotals();
        onChange();
        return;
      }
    };

    const changeHandler = (ev) => {
      const tgt = ev.target;
      if (!tgt.classList.contains('count-input')) return;
      const part = parseInt(tgt.dataset.part, 10);
      const newCount = Math.max(1, Math.min(200, parseInt(tgt.value, 10) || 1));
      tgt.value = newCount;
      if (part === 1) code.part1.count = newCount;
      else if (part === 2) code.part2.count = newCount;
      else code.part3.count = newCount;
      rebuildPart(part);
      onChange();
    };

    container.addEventListener('click', handler);
    container.addEventListener('input', inputHandler);
    container.addEventListener('change', changeHandler);

    /* Public control */
    return {
      flush() {
        if (saveTimer) {
          clearTimeout(saveTimer);
          saveTimer = null;
          if (typeof options.onChange === 'function') options.onChange(code);
        }
      },
      refresh() {
        container.innerHTML = '';
        renderEditor(container, code, options);
      },
      destroy() {
        container.removeEventListener('click', handler);
        container.removeEventListener('input', inputHandler);
        container.removeEventListener('change', changeHandler);
      }
    };
  }

  /* ---------- Public API ---------- */
  global.FastMarkAnswerKey = {
    renderEditor,
    computeTotals,
    ensureCodeShape
  };
})(window);