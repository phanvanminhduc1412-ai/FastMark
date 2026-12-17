/* =========================================================
   FASTMARK STATISTICS
   Tổng quan · Phổ điểm · Tỷ lệ đúng từng câu
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, formatNumber, toast } = global.FastMarkUI;

  let state = { exams: [], examId: null, results: [] };

  async function renderStatistics({ content }) {
    state.exams = await DB.getAll('exams');
    const saved = await DB.getSetting('last_graded_exam_id');
    if (saved && state.exams.find(e => e.id === saved)) state.examId = saved;
    else if (state.exams.length) state.examId = state.exams[0].id;

    const examOpts = state.exams.length
      ? state.exams.map(e => `<option value="${e.id}" ${e.id === state.examId ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')
      : `<option value="">— Chưa có đề —</option>`;

    content.innerHTML = `
      <div class="card mb-2">
        <div class="card-header">
          <div class="card-title">📈 Thống kê kết quả</div>
          <div class="card-actions">
            <button class="btn btn-sm" id="stExportXLSX">📊 Excel</button>
            <button class="btn btn-sm btn-primary" id="stExportPDF">📄 Báo cáo PDF</button>
          </div>
        </div>
        <div class="card-body">
          <div class="field" style="max-width:400px">
            <label>Đề thi</label>
            <select class="select" id="stExam">${examOpts}</select>
          </div>
        </div>
      </div>
      <div id="stHost"></div>
    `;

    // Bind select — khi đổi đề thì render lại
    document.getElementById('stExam').addEventListener('change', (e) => {
      state.examId = e.target.value;
      DB.setSetting('last_graded_exam_id', state.examId);
      loadAndRender();
    });

    // ✅ Bind nút Xuất — CHỈ 1 LẦN, sau khi HTML đã render
    document.getElementById('stExportXLSX').addEventListener('click', () => {
      if (!state.examId) { toast('Chọn đề thi trước khi xuất', 'warning'); return; }
      global.FastMarkReports.exportClassXLSX(state.examId);
    });

    document.getElementById('stExportPDF').addEventListener('click', () => {
      if (!state.examId) { toast('Chọn đề thi trước khi xuất', 'warning'); return; }
      global.FastMarkReports.printStatisticsReport(state.examId);
    });

    await loadAndRender();
  }

  async function loadAndRender() {
    const host = document.getElementById('stHost');
    if (!state.examId) {
      host.innerHTML = `<div class="empty-state"><h3>Chọn đề thi để xem thống kê</h3></div>`;
      return;
    }
    const exam = state.exams.find(e => e.id === state.examId);
    state.results = await DB.getByIndex('results', 'examId', state.examId);

    if (!state.results.length) {
      host.innerHTML = `<div class="card"><div class="card-body"><div class="empty-state">
        <div class="empty-icon" style="font-size:26px">📊</div>
        <h3>Chưa có bài chấm</h3>
        <p>Chấm ít nhất 1 bài cho đề "${escapeHtml(exam.name)}" để xem thống kê.</p>
      </div></div></div>`;
      return;
    }

    const withScore = state.results.filter(r => r.scores?.total != null);
    const scores = withScore.map(r => r.scores.total);
    const max = state.results[0]?.scores?.max ?? 10;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const maxScore = Math.max(...scores);
    const minScore = Math.min(...scores);
    const passRate = scores.filter(s => s >= max * 0.5).length;

    /* Histogram bins 0-2, 2-4, 4-6, 6-8, 8-10 */
    const bins = [0, 0, 0, 0, 0];
    scores.forEach(s => {
      const pct = max > 0 ? (s / max) * 10 : 0;
      const idx = Math.min(4, Math.floor(pct / 2));
      bins[idx]++;
    });
    const maxBin = Math.max(...bins, 1);

    /* Per-question analysis */
    const q1 = analyzePart1(state.results);
    const q2 = analyzePart2(state.results);
    const q3 = analyzePart3(state.results);

    host.innerHTML = `
      <div class="grid grid-4 mb-2">
        ${statCard('Tổng số bài', state.results.length, '📄', '')}
        ${statCard('Điểm trung bình', formatNumber(avg, 2), '📊', `/ ${formatNumber(max, 2)}`)}
        ${statCard('Cao nhất', formatNumber(maxScore, 2), '🏆', '')}
        ${statCard('Thấp nhất', formatNumber(minScore, 2), '📉', '')}
      </div>

      <div class="grid grid-2 mb-2">
        <div class="card">
          <div class="card-header"><div class="card-title">📊 Phổ điểm</div></div>
          <div class="card-body">
            <div class="hist">
              ${bins.map((v, i) => {
                const label = `${i * 2}–${(i + 1) * 2}`;
                const h = maxBin > 0 ? (v / maxBin) * 100 : 0;
                return `
                  <div class="hist-col">
                    <div class="hist-count">${v}</div>
                    <div class="hist-bar-wrap"><div class="hist-bar" style="height:${h}%"></div></div>
                    <div class="hist-label">${label}</div>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="muted mt-2" style="font-size:12px;text-align:center">
              Đạt (≥ 50%): ${passRate}/${scores.length} (${((passRate / scores.length) * 100).toFixed(1)}%)
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">📋 Tổng quan</div></div>
          <div class="card-body">
            <table class="table">
              <tbody>
                <tr><td>Tổng số bài</td><td class="num"><strong>${state.results.length}</strong></td></tr>
                <tr><td>Đã chấm</td><td class="num">${state.results.filter(r => r.status === 'graded').length}</td></tr>
                <tr><td>Cần kiểm tra</td><td class="num">${state.results.filter(r => r.status === 'needs_review').length}</td></tr>
                <tr><td>Điểm TB</td><td class="num"><strong style="color:var(--brand)">${formatNumber(avg, 2)}</strong></td></tr>
                <tr><td>Đạt yêu cầu</td><td class="num">${passRate} / ${scores.length}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card mb-2">
        <div class="card-header"><div class="card-title">📝 Phần I — Tỷ lệ đúng từng câu</div></div>
        <div class="card-body">
          <div class="q-stats-grid">
            ${q1.map(q => `
              <div class="q-stat ${q.pct < 30 ? 'qs-hard' : (q.pct > 80 ? 'qs-easy' : '')}">
                <div class="qs-num">${q.q}</div>
                <div class="qs-bar"><div class="qs-fill" style="width:${q.pct.toFixed(0)}%"></div></div>
                <div class="qs-pct">${q.pct.toFixed(0)}%</div>
              </div>
            `).join('')}
          </div>
          <p class="muted mt-2" style="font-size:12px">
            Đỏ = câu khó (dưới 30% đúng) · Xanh = câu dễ (trên 80% đúng)
          </p>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header"><div class="card-title">✅ Phần II — Tỷ lệ ý đúng</div></div>
          <div class="card-body">
            ${q2.length ? q2.map(q => `
              <div class="qs-row">
                <div class="qs-row-label">Câu ${q.q}</div>
                <div class="qs-row-bar"><div class="qs-fill" style="width:${q.pct.toFixed(0)}%"></div></div>
                <div class="qs-row-pct">${q.pct.toFixed(0)}% (${q.correct}/${q.total})</div>
              </div>
            `).join('') : '<p class="muted">Không có dữ liệu Phần II</p>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">🔤 Phần III — Tỷ lệ đúng</div></div>
          <div class="card-body">
            ${q3.length ? q3.map(q => `
              <div class="qs-row">
                <div class="qs-row-label">Câu ${q.q}</div>
                <div class="qs-row-bar"><div class="qs-fill" style="width:${q.pct.toFixed(0)}%"></div></div>
                <div class="qs-row-pct">${q.pct.toFixed(0)}% (${q.correct}/${q.total})</div>
              </div>
            `).join('') : '<p class="muted">Không có dữ liệu Phần III</p>'}
          </div>
        </div>
      </div>
    `;
  }

  function statCard(label, value, icon, sub) {
    return `<div class="card stat-card">
      <div class="stat-icon">${icon}</div>
      <div class="stat-label">${label}</div>
      <div class="stat-value">${value}</div>
      ${sub ? `<div style="font-size:11.5px;color:var(--text-muted)">${sub}</div>` : ''}
    </div>`;
  }

  function analyzePart1(results) {
    const byQ = new Map();
    results.forEach(r => {
      (r.details?.part1 || []).forEach(d => {
        if (d.status === 'no_key') return;
        if (!byQ.has(d.q)) byQ.set(d.q, { correct: 0, total: 0 });
        const row = byQ.get(d.q);
        row.total++;
        if (d.status === 'correct') row.correct++;
      });
    });
    return [...byQ.entries()].sort((a, b) => a[0] - b[0]).map(([q, s]) => ({
      q, correct: s.correct, total: s.total,
      pct: s.total ? (s.correct / s.total) * 100 : 0
    }));
  }

  function analyzePart2(results) {
    const byQ = new Map();
    results.forEach(r => {
      (r.details?.part2 || []).forEach(d => {
        if (d.status === 'no_key') return;
        if (!byQ.has(d.q)) byQ.set(d.q, { correct: 0, total: 0 });
        const row = byQ.get(d.q);
        row.total++;
        if (d.status === 'correct') row.correct++;
      });
    });
    return [...byQ.entries()].sort((a, b) => a[0] - b[0]).map(([q, s]) => ({
      q, correct: s.correct, total: s.total,
      pct: s.total ? (s.correct / s.total) * 100 : 0
    }));
  }

  function analyzePart3(results) {
    const byQ = new Map();
    results.forEach(r => {
      (r.details?.part3 || []).forEach(d => {
        if (d.status === 'no_key') return;
        if (!byQ.has(d.q)) byQ.set(d.q, { correct: 0, total: 0 });
        const row = byQ.get(d.q);
        row.total++;
        if (d.status === 'correct') row.correct++;
      });
    });
    return [...byQ.entries()].sort((a, b) => a[0] - b[0]).map(([q, s]) => ({
      q, correct: s.correct, total: s.total,
      pct: s.total ? (s.correct / s.total) * 100 : 0
    }));
  }

  function register() {
    global.FastMarkApp.registerRoute('statistics', { title: 'Thống kê' }, renderStatistics);
  }
  global.FastMarkStatistics = { register };
})(window);