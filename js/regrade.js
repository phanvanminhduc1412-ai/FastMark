/* =========================================================
   FASTMARK REGRADE & DUPLICATES
   - Chấm lại toàn bộ bài khi đáp án thay đổi
   - Phát hiện & xử lý SBD trùng
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const GR = global.FastMarkGrading;
  const { escapeHtml, formatDate, formatNumber, toast, confirmDialog, openModal } = global.FastMarkUI;

  /* =========================================================
     REGRADE ONE RESULT
     - Giữ nguyên `studentAnswer` (từ OMR)
     - Giữ nguyên status 'uncertain'/'multi' nếu OMR đã không chắc
     - Chỉ tính lại keyAnswer + score
     ========================================================= */
  function regradeOneResult(result, code) {
    const oldTotal = result.scores?.total ?? 0;
    const newDetails = { part1: [], part2: [], part3: [] };

    /* ---------- Part I ---------- */
    const p1Key = code.part1?.answers || {};
    const p1Pts = code.part1?.points || {};
    const p1Count = code.part1?.count || 40;
    const oldP1 = result.details?.part1 || [];
    for (let i = 1; i <= p1Count; i++) {
      const keyAns = p1Key[i];
      const old = oldP1.find(d => d.q === i);
      const studentAns = old?.studentAnswer || null;
      const oldStatus = old?.status || 'blank';
      const pt = p1Pts[i] != null ? parseFloat(p1Pts[i]) : 0.25;

      if (!keyAns || !['A', 'B', 'C', 'D'].includes(keyAns)) {
        newDetails.part1.push({ q: i, status: 'no_key', score: 0, max: 0, studentAnswer: studentAns, keyAnswer: null });
        continue;
      }
      if (oldStatus === 'review' || oldStatus === 'uncertain' || oldStatus === 'multi') {
        newDetails.part1.push({
          q: i, studentAnswer: studentAns, keyAnswer: keyAns,
          status: 'review', reason: old.reason || oldStatus,
          score: 0, max: pt, confidence: old.confidence
        });
        continue;
      }
      if (!studentAns) {
        newDetails.part1.push({ q: i, studentAnswer: null, keyAnswer: keyAns, status: 'blank', score: 0, max: pt });
        continue;
      }
      const ok = studentAns === keyAns;
      newDetails.part1.push({
        q: i, studentAnswer: studentAns, keyAnswer: keyAns,
        status: ok ? 'correct' : 'wrong',
        score: ok ? pt : 0, max: pt
      });
    }

    /* ---------- Part II ---------- */
    const p2Key = code.part2?.answers || {};
    const p2Scoring = code.part2?.scoring || { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };
    const p2Count = code.part2?.count || 8;
    const oldP2 = result.details?.part2 || [];
    for (let i = 1; i <= p2Count; i++) {
      const keySubs = p2Key[i];
      const old = oldP2.find(d => d.q === i);
      const oldSubs = old?.subs || [];
      if (!Array.isArray(keySubs) || !keySubs.some(x => x === 'D' || x === 'S')) {
        newDetails.part2.push({ q: i, status: 'no_key', score: 0, max: 0, subs: [] });
        continue;
      }
      const validCount = keySubs.filter(x => x === 'D' || x === 'S').length;
      const maxScore = parseFloat(p2Scoring[validCount] ?? p2Scoring[4] ?? 1);
      let correct = 0, hasReview = false;
      const subDetails = [];
      for (let s = 0; s < 4; s++) {
        const keyVal = keySubs[s];
        const os = oldSubs[s];
        const studentAns = os?.studentAnswer || null;
        const oldSubStatus = os?.status || 'blank';
        const label = ['a', 'b', 'c', 'd'][s];
        if (!keyVal || (keyVal !== 'D' && keyVal !== 'S')) {
          subDetails.push({ sub: s, label, status: 'no_key' });
          continue;
        }
        if (oldSubStatus === 'review' || oldSubStatus === 'uncertain' || oldSubStatus === 'multi') {
          subDetails.push({ sub: s, label, studentAnswer: studentAns, keyAnswer: keyVal, status: 'review', reason: os.reason || oldSubStatus });
          hasReview = true;
          continue;
        }
        if (!studentAns) {
          subDetails.push({ sub: s, label, studentAnswer: null, keyAnswer: keyVal, status: 'blank' });
          continue;
        }
        const ok = studentAns === keyVal;
        if (ok) correct++;
        subDetails.push({ sub: s, label, studentAnswer: studentAns, keyAnswer: keyVal, status: ok ? 'correct' : 'wrong' });
      }
      if (hasReview) {
        newDetails.part2.push({ q: i, subs: subDetails, status: 'review', score: 0, max: maxScore, correctSubs: correct });
      } else {
        const earned = parseFloat(p2Scoring[correct] ?? 0);
        newDetails.part2.push({
          q: i, subs: subDetails,
          status: correct === validCount ? 'correct' : (correct > 0 ? 'partial' : 'wrong'),
          score: earned, max: maxScore, correctSubs: correct
        });
      }
    }

    /* ---------- Part III ---------- */
    const p3Key = code.part3?.answers || {};
    const p3Pts = code.part3?.points || {};
    const p3Count = code.part3?.count || 12;
    const oldP3 = result.details?.part3 || [];
    for (let i = 1; i <= p3Count; i++) {
      const keyRaw = p3Key[i];
      const old = oldP3.find(d => d.q === i);
      const studentAns = old?.studentAnswer || null;
      const oldStatus = old?.status || 'blank';
      const pt = p3Pts[i] != null ? parseFloat(p3Pts[i]) : 0.25;

      if (keyRaw == null || String(keyRaw).trim() === '') {
        newDetails.part3.push({ q: i, status: 'no_key', score: 0, max: 0, studentAnswer: studentAns, keyAnswer: null });
        continue;
      }
      if (oldStatus === 'review' || oldStatus === 'uncertain' || oldStatus === 'multi') {
        newDetails.part3.push({
          q: i, studentAnswer: studentAns, keyAnswer: String(keyRaw),
          status: 'review', reason: old.reason || oldStatus, score: 0, max: pt
        });
        continue;
      }
      if (!studentAns) {
        newDetails.part3.push({ q: i, studentAnswer: null, keyAnswer: String(keyRaw), status: 'blank', score: 0, max: pt });
        continue;
      }
      const a = GR.normalizeShortAnswer(studentAns);
      const b = GR.normalizeShortAnswer(keyRaw);
      const ok = a === b;
      newDetails.part3.push({
        q: i, studentAnswer: studentAns, keyAnswer: String(keyRaw),
        status: ok ? 'correct' : 'wrong', score: ok ? pt : 0, max: pt
      });
    }

    /* ---------- Recompute ---------- */
    const fresh = {
      part1: { details: newDetails.part1, correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0 },
      part2: { details: newDetails.part2, correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0, correctSubs: 0 },
      part3: { details: newDetails.part3, correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0 },
      total: { score: 0, max: 0 }, needsReview: false
    };
    GR.recomputeTotals(fresh);

    result.details = newDetails;
    result.scores = {
      part1: fresh.part1.score, part1Max: fresh.part1.max, part1Correct: fresh.part1.correct,
      part2: fresh.part2.score, part2Max: fresh.part2.max, part2CorrectSubs: fresh.part2.correctSubs,
      part3: fresh.part3.score, part3Max: fresh.part3.max, part3Correct: fresh.part3.correct,
      total: fresh.total.score, max: fresh.total.max
    };
    result.status = fresh.needsReview ? 'needs_review' : 'graded';
    result.regradedAt = new Date().toISOString();
    result.regradeHistory = result.regradeHistory || [];
    result.regradeHistory.push({
      at: result.regradedAt, oldTotal, newTotal: fresh.total.score
    });
    return result;
  }

  /* =========================================================
     REGRADE ENTIRE EXAM
     ========================================================= */
  async function regradeExam(examId) {
    const exam = await DB.get('exams', examId);
    if (!exam) { toast('Không tìm thấy đề thi', 'danger'); return; }
    const results = await DB.getByIndex('results', 'examId', examId);
    if (!results.length) {
      toast('Đề này chưa có bài chấm nào để chấm lại', 'info', 2500);
      return;
    }
    const editedCount = results.filter(r => r.edited).length;

    const ok = await confirmDialog({
      title: '🔄 Chấm lại toàn bộ bài',
      message: `Chấm lại ${results.length} bài của "${exam.name}" theo đáp án HIỆN TẠI?\n\n` +
        `✓ Ảnh phiếu gốc KHÔNG thay đổi\n` +
        `✓ Đáp án nhận diện OMR KHÔNG thay đổi\n` +
        `✓ Chỉ tính lại điểm theo đáp án chuẩn mới\n` +
        `✓ Lưu lịch sử điểm cũ/mới\n` +
        (editedCount > 0 ? `\n⚠️ Có ${editedCount} bài đã được sửa tay — sẽ bị tính lại theo đáp án mới.\n` : ''),
      confirmText: 'Chấm lại',
      danger: false
    });
    if (!ok) return { cancelled: true };

    let changed = 0, unchanged = 0;
    for (const r of results) {
      const code = exam.codes.find(c => c.id === r.codeId)
        || exam.codes.find(c => c.name === r.codeName)
        || exam.codes[0];
      if (!code) continue;
      const oldTotal = r.scores?.total ?? 0;
      regradeOneResult(r, code);
      if (Math.abs((r.scores.total ?? 0) - oldTotal) > 0.001) changed++;
      else unchanged++;
      await DB.put('results', r);
    }

    await DB.logHistory('exam.regrade', {
      examId, name: exam.name, changed, unchanged, total: results.length
    });
    toast(
      `✅ Chấm lại ${results.length} bài · ${changed} đổi điểm · ${unchanged} giữ nguyên`,
      'success', 4500
    );
    return { changed, unchanged, total: results.length };
  }

  /* =========================================================
     DUPLICATE SBD MANAGEMENT
     ========================================================= */
  async function findDuplicateGroups(examId) {
    const results = await DB.getByIndex('results', 'examId', examId);
    const groups = new Map();
    results.forEach(r => {
      if (!r.sbd || r.sbd === '(chưa rõ)') return;
      if (!groups.has(r.sbd)) groups.set(r.sbd, []);
      groups.get(r.sbd).push(r);
    });
    return [...groups.entries()]
      .filter(([, list]) => list.length > 1)
      .map(([sbd, list]) => ({ sbd, results: list }));
  }

  async function renderDuplicateManager(examId) {
    const exam = await DB.get('exams', examId);
    if (!exam) { toast('Không tìm thấy đề', 'danger'); return; }
    const dups = await findDuplicateGroups(examId);

    if (!dups.length) {
      openModal({
        title: '✅ Không có SBD trùng',
        body: `<p>Đề <strong>${escapeHtml(exam.name)}</strong> không có SBD trùng lặp.</p>`,
        actions: [{ label: 'Đóng', variant: 'primary', onClick: () => true }]
      });
      return;
    }

    let currentIdx = 0;

    openModal({
      title: `⚠️ ${dups.length} nhóm SBD trùng`,
      body: '<div id="dupModalContent"></div>',
      width: 780,
      actions: [{ label: 'Đóng', onClick: () => true }]
    });

    const render = () => {
      const host = document.getElementById('dupModalContent');
      if (!host) return;
      const g = dups[currentIdx];
      host.innerHTML = `
        <div class="flex justify-between items-center mb-2">
          <div>
            <strong>Nhóm ${currentIdx + 1}/${dups.length}</strong>
            · SBD <strong style="color:var(--danger)">${escapeHtml(g.sbd)}</strong>
            (${g.results.length} bài)
          </div>
          <div class="flex gap-1">
            <button class="btn btn-sm" id="dupPrev" ${currentIdx === 0 ? 'disabled' : ''}>←</button>
            <button class="btn btn-sm" id="dupNext" ${currentIdx === dups.length - 1 ? 'disabled' : ''}>→</button>
          </div>
        </div>
        <div class="dup-compare">
          ${g.results.map((r, i) => `
            <div class="dup-card">
              <div class="dup-card-head">
                <div><strong>Bài #${i + 1}</strong>
                  <span class="muted" style="font-size:11px"> · ${formatDate(r.gradedAt)}</span></div>
                <div class="dup-score">${formatNumber(r.scores?.total ?? 0, 2)}</div>
              </div>
              <div class="dup-img">
                ${r.imageData
                  ? `<img src="${r.imageData}" alt="Phiếu">`
                  : `<div class="muted" style="padding:30px;text-align:center">Không có ảnh</div>`}
              </div>
              <div class="dup-meta">
                <div>Mã đề: <strong>${escapeHtml(r.codeName || '—')}</strong></div>
                <div>Trạng thái: ${r.status === 'needs_review' ? '<span class="badge badge-warning">Cần KT</span>' : '<span class="badge badge-success">OK</span>'}</div>
                <div>File: <span class="mono" style="font-size:11px">${escapeHtml(r.sourceFile || r.id.slice(-8))}</span></div>
              </div>
              <div class="dup-actions">
                <button class="btn btn-sm btn-primary" data-keep="${r.id}">Giữ bài này</button>
                <button class="btn btn-sm" data-rename="${r.id}">Sửa SBD</button>
              </div>
            </div>
          `).join('')}
        </div>
        <p class="muted mt-2" style="font-size:12px">
          💡 <strong>Giữ bài này</strong>: xoá ${g.results.length - 1} bài còn lại trong nhóm.
          <strong>Sửa SBD</strong>: đổi SBD của bài đó.
        </p>
      `;

      host.querySelector('#dupPrev')?.addEventListener('click', () => { currentIdx--; render(); });
      host.querySelector('#dupNext')?.addEventListener('click', () => { currentIdx++; render(); });

      host.querySelectorAll('[data-keep]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const keepId = btn.dataset.keep;
          const ok = await confirmDialog({
            title: 'Giữ bài này',
            message: `Giữ bài này và xoá ${g.results.length - 1} bài còn lại cùng SBD "${g.sbd}"?`,
            confirmText: 'Xoá các bài khác', danger: true
          });
          if (!ok) return;
          for (const r of g.results) {
            if (r.id !== keepId) await DB.delete('results', r.id);
          }
          toast(`Đã giữ 1 bài và xoá ${g.results.length - 1} bài trùng`, 'success');
          global.FastMarkUI.closeModal();
          setTimeout(() => location.reload(), 500);
        });
      });

      host.querySelectorAll('[data-rename]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const rid = btn.dataset.rename;
          const r = await DB.get('results', rid);
          const newSbd = prompt(`Nhập SBD mới (hiện tại: ${r.sbd}):`);
          if (!newSbd || !newSbd.trim()) return;
          r.sbd = newSbd.trim();
          await DB.put('results', r);
          toast(`Đã đổi SBD thành ${r.sbd}`, 'success');
          global.FastMarkUI.closeModal();
          setTimeout(() => location.reload(), 500);
        });
      });
    };
    render();
  }

  global.FastMarkRegrade = {
    regradeOneResult, regradeExam,
    findDuplicateGroups, renderDuplicateManager
  };
})(window);