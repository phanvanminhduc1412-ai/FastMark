/* =========================================================
   FASTMARK REPORTS
   - Excel (XLSX nếu có SheetJS, fallback CSV)
   - PDF (jsPDF nếu có, fallback HTML → print)
   - Copy TSV cho Google Sheets
   - Ghép SBD → tên HS từ Lớp học
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, formatDate, formatNumber, toast } = global.FastMarkUI;

  const hasXLSX = () => !!global.XLSX;
  const hasJsPDF = () => !!(global.jspdf && global.jspdf.jsPDF);

  /* ---------- Student lookup ---------- */
  async function getStudentLookup() {
    const classes = await DB.getAll('classes');
    const map = new Map();
    classes.forEach(c => {
      (c.students || []).forEach(s => {
        if (!s.sbd) return;
        if (!map.has(s.sbd)) {
          map.set(s.sbd, { name: s.name, className: c.name, classId: c.id, ambiguous: false });
        } else {
          const prev = map.get(s.sbd);
          if (!prev.ambiguous) map.set(s.sbd, { ...prev, ambiguous: true });
        }
      });
    });
    return map;
  }

  /* ---------- Build class table ---------- */
  async function buildClassTable(examId) {
    const exam = await DB.get('exams', examId);
    if (!exam) return null;
    const results = await DB.getByIndex('results', 'examId', examId);
    const lookup = await getStudentLookup();
    results.sort((a, b) => (a.sbd || '').localeCompare(b.sbd || ''));
    const rows = results.map((r, i) => {
      const stu = lookup.get(r.sbd);
      return {
        stt: i + 1,
        name: stu?.name || '',
        className: stu?.className || '',
        ambiguous: stu?.ambiguous || false,
        sbd: r.sbd || '',
        code: r.codeName || '',
        p1Score: r.scores?.part1 ?? 0, p1Correct: r.scores?.part1Correct ?? 0,
        p2Score: r.scores?.part2 ?? 0, p2Correct: r.scores?.part2CorrectSubs ?? 0,
        p3Score: r.scores?.part3 ?? 0, p3Correct: r.scores?.part3Correct ?? 0,
        total: r.scores?.total ?? 0, max: r.scores?.max ?? 0,
        status: r.status, gradedAt: r.gradedAt, resultId: r.id, _raw: r
      };
    });
    return { exam, results, rows };
  }

  /* ---------- CSV export ---------- */
  function csvCell(v) {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  async function exportClassCSV(examId) {
    const data = await buildClassTable(examId);
    if (!data) { toast('Không tìm thấy đề', 'danger'); return; }
    const { exam, rows } = data;
    const headers = ['STT', 'Họ tên', 'Lớp', 'SBD', 'Mã đề',
      'Điểm I', 'Đúng I', 'Điểm II', 'Ý đúng II',
      'Điểm III', 'Đúng III', 'Tổng', 'Trạng thái'];
    const lines = [headers.map(csvCell).join(',')];
    rows.forEach(row => {
      const st = row.status === 'needs_review' ? 'Cần KT' : (row.status === 'graded' ? 'OK' : row.status);
      lines.push([
        row.stt, row.name, row.className, row.sbd, row.code,
        row.p1Score.toFixed(2), row.p1Correct,
        row.p2Score.toFixed(2), row.p2Correct,
        row.p3Score.toFixed(2), row.p3Correct,
        row.total.toFixed(2), st
      ].map(csvCell).join(','));
    });
    const csv = '\uFEFF' + lines.join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `BangDiem_${sanitize(exam.name)}_${today()}.csv`);
    toast(`Đã xuất CSV (${rows.length} bài)`, 'success');
  }

  /* ---------- XLSX export (needs SheetJS) ---------- */
  async function exportClassXLSX(examId) {
    if (!hasXLSX()) {
      toast('Chưa cài thư viện Excel — đang xuất CSV thay thế', 'info', 2500);
      return exportClassCSV(examId);
    }
    const data = await buildClassTable(examId);
    if (!data) return;
    const { exam, rows } = data;
    const aoa = [
      ['BẢNG ĐIỂM — ' + exam.name],
      [`Môn: ${exam.subject || '—'} · Khối: ${exam.grade || '—'} · Năm: ${exam.year || '—'}`],
      [`Xuất lúc: ${new Date().toLocaleString('vi-VN')}`],
      [],
      ['STT', 'Họ tên', 'Lớp', 'SBD', 'Mã đề',
       'Điểm I', 'Đúng I', 'Điểm II', 'Ý đúng II',
       'Điểm III', 'Đúng III', 'Tổng', 'Trạng thái']
    ];
    rows.forEach(row => {
      const st = row.status === 'needs_review' ? 'Cần KT' : (row.status === 'graded' ? 'OK' : row.status);
      aoa.push([
        row.stt, row.name, row.className, row.sbd, row.code,
        round2(row.p1Score), row.p1Correct, round2(row.p2Score), row.p2Correct,
        round2(row.p3Score), row.p3Correct, round2(row.total), st
      ]);
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 6 }, { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 8 },
      { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 },
      { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'BangDiem');
    XLSX.writeFile(wb, `BangDiem_${sanitize(exam.name)}_${today()}.xlsx`);
    toast(`Đã xuất Excel (${rows.length} bài)`, 'success');
  }

  /* ---------- Copy TSV ---------- */
  async function copyClassTable(examId) {
    const data = await buildClassTable(examId);
    if (!data) return;
    const lines = ['STT\tHọ tên\tSBD\tMã đề\tĐiểm I\tĐiểm II\tĐiểm III\tTổng'];
    data.rows.forEach(r => {
      lines.push([r.stt, r.name, r.sbd, r.code,
        r.p1Score.toFixed(2), r.p2Score.toFixed(2),
        r.p3Score.toFixed(2), r.total.toFixed(2)].join('\t'));
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('Đã sao chép — dán trực tiếp vào Excel / Google Sheets', 'success', 2200);
    } catch { toast('Không thể sao chép', 'danger'); }
  }

  /* ---------- Print helper (PDF via print dialog) ---------- */
  function printHTML(html) {
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open(); doc.write(html); doc.close();
    const trigger = () => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) { console.error(e); }
      setTimeout(() => iframe.remove(), 3000);
    };
    if (doc.readyState === 'complete') setTimeout(trigger, 500);
    else iframe.onload = () => setTimeout(trigger, 500);
  }

  /* ---------- Individual report ---------- */
  async function printIndividualReport(resultId) {
    const r = await DB.get('results', resultId);
    if (!r) { toast('Không tìm thấy bài chấm', 'danger'); return; }
    const lookup = await getStudentLookup();
    const stu = lookup.get(r.sbd);
    const exam = await DB.get('exams', r.examId);
    printHTML(buildIndividualHTML(r, exam, stu));
  }

  function buildIndividualHTML(r, exam, stu) {
    const s = r.scores || {};
    const pct = s.max > 0 ? (s.total / s.max) * 100 : 0;
    const passed = s.total >= s.max * 0.5;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Phiếu điểm ${escapeHtml(r.sbd)}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"Segoe UI",Arial,sans-serif;color:#111;padding:18mm;font-size:11.5pt}
.header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #2563eb;padding-bottom:12px;margin-bottom:20px}
.logo{display:flex;align-items:center;gap:10px}
.logo-mark{width:40px;height:40px;background:#2563eb;color:#fff;border-radius:9px;display:grid;place-items:center;font-weight:800;font-size:20pt}
.logo h1{font-size:16pt;color:#2563eb;line-height:1.1}
.logo small{font-size:9pt;color:#666}
.title{text-align:center;font-size:17pt;font-weight:700;margin:18px 0 6px}
.subtitle{text-align:center;font-size:12pt;color:#555;margin-bottom:22px}
.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px;padding:14px;background:#f6f8fb;border-radius:8px}
.info-item{display:flex;gap:8px;font-size:11pt}
.info-label{font-weight:700;color:#555;min-width:88px}
.score-hero{text-align:center;padding:22px;background:linear-gradient(135deg,#eff6ff,#f6f8fb);border:2px solid #2563eb;border-radius:12px;margin-bottom:18px}
.score-hero .label{font-size:10.5pt;font-weight:700;color:#555;text-transform:uppercase;letter-spacing:1px}
.score-hero .value{font-size:46pt;font-weight:800;color:#2563eb;line-height:1;margin:6px 0}
.score-hero .max{font-size:15pt;color:#888;font-weight:600}
.score-hero .pct{font-size:11pt;color:#666;margin-top:4px}
.score-hero .pct strong{color:${passed ? '#16a34a' : '#dc2626'}}
table{width:100%;border-collapse:collapse;margin-bottom:14px}
th,td{padding:8px 12px;border:1px solid #ddd;text-align:left}
th{background:#f6f8fb;font-weight:700;font-size:10pt}
td.num{text-align:right;font-variant-numeric:tabular-nums}
tr.total-row td{background:#eff6ff;font-weight:700;font-size:12pt;color:#2563eb}
.section-title{font-size:12.5pt;font-weight:700;margin:16px 0 8px;padding-left:10px;border-left:4px solid #2563eb}
.footer{margin-top:26px;padding-top:10px;border-top:1px solid #ddd;font-size:8.5pt;color:#888;display:flex;justify-content:space-between}
@media print{body{padding:15mm}@page{margin:0;size:A4}}
</style></head><body>

<div class="header">
  <div class="logo">
    <div class="logo-mark">✓</div>
    <div><h1>FastMark</h1><small>Fast grading. Accurate results.</small></div>
  </div>
  <div style="text-align:right;font-size:9pt;color:#666">
    <div>Ngày chấm: ${formatDate(r.gradedAt)}</div>
    <div>Mã bài: ${escapeHtml(r.id.slice(-8))}</div>
  </div>
</div>

<div class="title">PHIẾU KẾT QUẢ BÀI THI</div>
<div class="subtitle">${escapeHtml(exam?.name || r.examName || '')}</div>

<div class="info-grid">
  <div class="info-item"><span class="info-label">Số báo danh:</span><span>${escapeHtml(r.sbd || '—')}</span></div>
  <div class="info-item"><span class="info-label">Mã đề:</span><span>${escapeHtml(r.codeName || '—')}</span></div>
  <div class="info-item"><span class="info-label">Họ tên:</span><span>${escapeHtml(stu?.name || '—')}</span></div>
  <div class="info-item"><span class="info-label">Lớp:</span><span>${escapeHtml(stu?.className || '—')}</span></div>
</div>

<div class="score-hero">
  <div class="label">Tổng điểm</div>
  <div class="value">${formatNumber(s.total ?? 0, 2)}<span class="max"> / ${formatNumber(s.max ?? 0, 2)}</span></div>
  <div class="pct">${pct.toFixed(1)}% · <strong>${passed ? 'Đạt yêu cầu' : 'Chưa đạt yêu cầu'}</strong></div>
</div>

<div class="section-title">Điểm từng phần</div>
<table>
  <thead><tr><th>Phần thi</th><th class="num">Điểm</th><th class="num">Tối đa</th><th class="num">Chi tiết</th></tr></thead>
  <tbody>
    <tr><td>Phần I — Trắc nghiệm nhiều lựa chọn</td><td class="num">${formatNumber(s.part1 ?? 0, 2)}</td><td class="num">${formatNumber(s.part1Max ?? 0, 2)}</td><td class="num">${s.part1Correct ?? 0} câu đúng</td></tr>
    <tr><td>Phần II — Trắc nghiệm Đúng/Sai</td><td class="num">${formatNumber(s.part2 ?? 0, 2)}</td><td class="num">${formatNumber(s.part2Max ?? 0, 2)}</td><td class="num">${s.part2CorrectSubs ?? 0} ý đúng</td></tr>
    <tr><td>Phần III — Trả lời ngắn</td><td class="num">${formatNumber(s.part3 ?? 0, 2)}</td><td class="num">${formatNumber(s.part3Max ?? 0, 2)}</td><td class="num">${s.part3Correct ?? 0} câu đúng</td></tr>
    <tr class="total-row"><td>TỔNG CỘNG</td><td class="num">${formatNumber(s.total ?? 0, 2)}</td><td class="num">${formatNumber(s.max ?? 0, 2)}</td><td class="num">${pct.toFixed(1)}%</td></tr>
  </tbody>
</table>

<div class="footer">
  <span>FastMark v1.0 · Personal Exam Grading System</span>
  <span>Phần mềm chấm thi cá nhân · Hoạt động offline</span>
</div>
</body></html>`;
  }

  /* ---------- Statistics report ---------- */
  async function printStatisticsReport(examId) {
    const exam = await DB.get('exams', examId);
    const results = await DB.getByIndex('results', 'examId', examId);
    if (!results.length) { toast('Chưa có bài chấm', 'warning'); return; }
    const scores = results.map(r => r.scores?.total ?? 0);
    const max = results[0]?.scores?.max ?? 10;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const passCount = scores.filter(x => x >= max * 0.5).length;
    const bins = [0, 0, 0, 0, 0];
    scores.forEach(s => {
      const pct = max > 0 ? (s / max) * 10 : 0;
      bins[Math.min(4, Math.floor(pct / 2))]++;
    });
    const qStats = (partNum) => {
      const map = new Map();
      results.forEach(r => (r.details?.[`part${partNum}`] || []).forEach(d => {
        if (d.status === 'no_key') return;
        if (!map.has(d.q)) map.set(d.q, { c: 0, t: 0 });
        const row = map.get(d.q); row.t++;
        if (d.status === 'correct') row.c++;
      }));
      return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([q, s]) => ({
        q, pct: s.t ? (s.c / s.t) * 100 : 0, c: s.c, t: s.t
      }));
    };
    const q1 = qStats(1);
    const hardest = q1.filter(q => q.pct < 30).sort((a, b) => a.pct - b.pct).slice(0, 5);

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Báo cáo thống kê</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"Segoe UI",Arial,sans-serif;color:#111;padding:15mm;font-size:11pt}
.header{display:flex;justify-content:space-between;border-bottom:3px solid #2563eb;padding-bottom:10px;margin-bottom:18px}
.brand{display:flex;align-items:center;gap:10px}
.brand-mark{width:36px;height:36px;background:#2563eb;color:#fff;border-radius:8px;display:grid;place-items:center;font-weight:800;font-size:18pt}
h1{font-size:16pt;color:#2563eb}
.title{text-align:center;font-size:15pt;font-weight:700;margin:16px 0 6px}
.subtitle{text-align:center;color:#555;margin-bottom:18px;font-size:12pt}
.section{margin-bottom:18px;page-break-inside:avoid}
.section-title{font-size:12.5pt;font-weight:700;margin-bottom:8px;padding-left:10px;border-left:4px solid #2563eb}
.stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px}
.stat{padding:12px;background:#f6f8fb;border-radius:8px;text-align:center}
.stat-label{font-size:8.5pt;color:#666;text-transform:uppercase;letter-spacing:.5px}
.stat-value{font-size:19pt;font-weight:800;color:#2563eb;line-height:1.1}
table{width:100%;border-collapse:collapse}
th,td{padding:6px 10px;border:1px solid #ddd;text-align:left;font-size:9.5pt}
th{background:#f6f8fb;font-weight:700}
td.num{text-align:right;font-variant-numeric:tabular-nums}
.bar{height:7px;background:#e2e8f0;border-radius:4px;overflow:hidden;display:block;width:100%}
.bar-fill{height:100%;background:#2563eb}
.bar-fill.hard{background:#dc2626}
.bar-fill.easy{background:#16a34a}
.footer{margin-top:24px;padding-top:10px;border-top:1px solid #ddd;font-size:8.5pt;color:#888;text-align:center}
@media print{@page{margin:0;size:A4}}
</style></head><body>

<div class="header">
  <div class="brand"><div class="brand-mark">✓</div><div><h1>FastMark</h1><div style="font-size:8.5pt;color:#666">Fast grading. Accurate results.</div></div></div>
  <div style="text-align:right;font-size:8.5pt;color:#666">Xuất lúc: ${new Date().toLocaleString('vi-VN')}</div>
</div>
<div class="title">BÁO CÁO THỐNG KÊ KẾT QUẢ</div>
<div class="subtitle">${escapeHtml(exam?.name || '')}</div>

<div class="section">
  <div class="section-title">Tổng quan</div>
  <div class="stats-grid">
    <div class="stat"><div class="stat-label">Tổng bài</div><div class="stat-value">${results.length}</div></div>
    <div class="stat"><div class="stat-label">Điểm TB</div><div class="stat-value">${formatNumber(avg, 2)}</div></div>
    <div class="stat"><div class="stat-label">Cao nhất</div><div class="stat-value">${formatNumber(Math.max(...scores), 2)}</div></div>
    <div class="stat"><div class="stat-label">Thấp nhất</div><div class="stat-value">${formatNumber(Math.min(...scores), 2)}</div></div>
  </div>
  <p style="font-size:10pt;color:#555">Đạt yêu cầu (≥ 50%): <strong>${passCount}/${results.length}</strong> (${((passCount / results.length) * 100).toFixed(1)}%)</p>
</div>

<div class="section">
  <div class="section-title">Phổ điểm</div>
  <table>
    <thead><tr><th>Khoảng điểm</th><th class="num">Số HS</th><th class="num">Tỷ lệ</th><th style="width:44%">Phân bố</th></tr></thead>
    <tbody>
      ${bins.map((v, i) => {
        const pct = results.length ? (v / results.length) * 100 : 0;
        return `<tr><td>${i * 2}–${(i + 1) * 2} điểm</td><td class="num">${v}</td><td class="num">${pct.toFixed(1)}%</td>
          <td><div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div></td></tr>`;
      }).join('')}
    </tbody>
  </table>
</div>

${hardest.length ? `<div class="section">
  <div class="section-title">5 câu khó nhất (Phần I)</div>
  <table>
    <thead><tr><th>Câu</th><th class="num">Tỷ lệ đúng</th><th class="num">Số đúng</th><th style="width:44%">Mức độ</th></tr></thead>
    <tbody>
      ${hardest.map(q => `<tr><td>Câu ${q.q}</td><td class="num">${q.pct.toFixed(1)}%</td>
        <td class="num">${q.c} / ${q.t}</td><td><div class="bar"><div class="bar-fill hard" style="width:${q.pct}%"></div></div></td></tr>`).join('')}
    </tbody>
  </table>
</div>` : ''}

<div class="section">
  <div class="section-title">Phần I — Tỷ lệ đúng từng câu</div>
  <table>
    <thead><tr><th>Câu</th><th class="num">Đúng</th><th>Câu</th><th class="num">Đúng</th><th>Câu</th><th class="num">Đúng</th><th>Câu</th><th class="num">Đúng</th></tr></thead>
    <tbody>
      ${(() => {
        const rows = [];
        for (let i = 0; i < q1.length; i += 4) {
          const cells = [0, 1, 2, 3].map(o => {
            const q = q1[i + o];
            if (!q) return '<td></td><td></td>';
            const color = q.pct < 30 ? '#dc2626' : (q.pct > 80 ? '#16a34a' : '#111');
            return `<td>${q.q}</td><td class="num" style="color:${color};font-weight:600">${q.pct.toFixed(0)}%</td>`;
          }).join('');
          rows.push(`<tr>${cells}</tr>`);
        }
        return rows.join('');
      })()}
    </tbody>
  </table>
</div>

<div class="footer">FastMark v1.0 — Personal Exam Grading System · ${escapeHtml(exam?.name || '')}</div>
</body></html>`;
    printHTML(html);
  }

  /* ---------- Utils ---------- */
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function sanitize(s) { return String(s || 'x').replace(/[^\w\-_.]+/g, '_').slice(0, 40); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  global.FastMarkReports = {
    getStudentLookup, buildClassTable,
    exportClassCSV, exportClassXLSX, copyClassTable,
    printIndividualReport, printStatisticsReport,
    printHTML, hasXLSX, hasJsPDF
  };
})(window);