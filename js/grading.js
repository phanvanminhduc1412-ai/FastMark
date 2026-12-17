/* =========================================================
   FASTMARK GRADING
   - So khớp kết quả OMR với đáp án chuẩn (mã đề)
   - Tính điểm từng câu, từng phần, tổng
   - Không tự kết luận cho câu 'uncertain'/'multi'
   - Reuse scoring rules: Part II theo số ý đúng
   ========================================================= */
(function (global) {
  'use strict';

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const toNum = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

  function normalizeShortAnswer(s) {
  if (s == null) return '';
  let t = String(s).trim();
  t = t.replace(/−/g, '-');         // Unicode minus U+2212 → ASCII minus
  t = t.replace(/,/g, '.');         // comma → dot
  t = t.replace(/\s+/g, '');
  // Strip leading zeros nhưng giữ "0" đơn lẻ hoặc "0.xxx"
  if (/^-?0+\./.test(t)) t = t.replace(/^(-?)0+\./, '$1.');
  else t = t.replace(/^(-?)0+(?=\d)/, '$1');
  return t;
}

  /* ---------- Grade a single submission ---------- */
  function gradeSubmission(submission, code) {
    const result = {
      part1: { details: [], correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0 },
      part2: { details: [], correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0, correctSubs: 0 },
      part3: { details: [], correct: 0, wrong: 0, blank: 0, review: 0, score: 0, max: 0, total: 0 },
      total: { score: 0, max: 0 },
      needsReview: false
    };

    /* ---------- PART I ---------- */
    const p1Key = code.part1?.answers || {};
    const p1Pts = code.part1?.points || {};
    const p1Count = code.part1?.count || 40;
    const p1Sub = submission.part1 || [];
    for (let i = 1; i <= p1Count; i++) {
      const keyAns = p1Key[i];
      result.part1.total++;
      if (!keyAns || !['A','B','C','D'].includes(keyAns)) {
        result.part1.details.push({ q: i, status: 'no_key', score: 0, max: 0 });
        continue;
      }
      const pt = p1Pts[i] != null ? toNum(p1Pts[i]) : 0.25;
      result.part1.max += pt;

      const sub = p1Sub[i - 1];
      const studentAns = sub?.answer || null;
      const status = sub?.status || 'blank';

      if (status === 'uncertain' || status === 'multi') {
        result.part1.details.push({
          q: i, studentAnswer: studentAns, keyAnswer: keyAns,
          status: 'review', reason: status,
          score: 0, max: pt, confidence: sub?.confidence
        });
        result.part1.review++;
        result.needsReview = true;
        continue;
      }
      if (status === 'blank' || !studentAns) {
        result.part1.details.push({
          q: i, studentAnswer: null, keyAnswer: keyAns,
          status: 'blank', score: 0, max: pt
        });
        result.part1.blank++;
        continue;
      }
      if (studentAns === keyAns) {
        result.part1.details.push({
          q: i, studentAnswer: studentAns, keyAnswer: keyAns,
          status: 'correct', score: pt, max: pt
        });
        result.part1.correct++;
        result.part1.score += pt;
      } else {
        result.part1.details.push({
          q: i, studentAnswer: studentAns, keyAnswer: keyAns,
          status: 'wrong', score: 0, max: pt
        });
        result.part1.wrong++;
      }
    }

    /* ---------- PART II ---------- */
    const p2Key = code.part2?.answers || {};
    const p2Scoring = code.part2?.scoring || { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };
    const p2Count = code.part2?.count || 8;
    const p2Sub = submission.part2 || [];
    for (let i = 1; i <= p2Count; i++) {
      const keySubs = p2Key[i]; // array of 'D'/'S' or undefined
      result.part2.total++;
      if (!Array.isArray(keySubs) || !keySubs.some(x => x === 'D' || x === 'S')) {
        result.part2.details.push({ q: i, status: 'no_key', score: 0, max: 0, subs: [] });
        continue;
      }
      const validSubCount = keySubs.filter(x => x === 'D' || x === 'S').length;
      const maxScore = toNum(p2Scoring[validSubCount] || p2Scoring[4] || 1);
      result.part2.max += maxScore;

      const studentSubs = p2Sub[i - 1]?.subs || [];
      let correctCount = 0;
      let hasReview = false;
      const subDetails = [];

      for (let s = 0; s < 4; s++) {
        const keyVal = keySubs[s];
        const st = studentSubs[s];
        if (!keyVal || (keyVal !== 'D' && keyVal !== 'S')) {
          subDetails.push({ sub: s, label: ['a','b','c','d'][s], status: 'no_key' });
          continue;
        }
        if (!st || st.status === 'uncertain' || st.status === 'multi') {
          subDetails.push({
            sub: s, label: ['a','b','c','d'][s],
            studentAnswer: st?.answer || null, keyAnswer: keyVal,
            status: 'review', reason: st?.status
          });
          hasReview = true;
          result.needsReview = true;
          continue;
        }
        if (st.status === 'blank' || !st.answer) {
          subDetails.push({
            sub: s, label: ['a','b','c','d'][s],
            studentAnswer: null, keyAnswer: keyVal,
            status: 'blank'
          });
          continue;
        }
        if (st.answer === keyVal) {
          correctCount++;
          subDetails.push({
            sub: s, label: ['a','b','c','d'][s],
            studentAnswer: st.answer, keyAnswer: keyVal,
            status: 'correct'
          });
        } else {
          subDetails.push({
            sub: s, label: ['a','b','c','d'][s],
            studentAnswer: st.answer, keyAnswer: keyVal,
            status: 'wrong'
          });
        }
      }

      if (hasReview) {
        result.part2.details.push({
          q: i, subs: subDetails, status: 'review',
          score: 0, max: maxScore, correctSubs: correctCount
        });
        result.part2.review++;
      } else {
        const earned = toNum(p2Scoring[correctCount] || 0);
        result.part2.score += earned;
        result.part2.correctSubs += correctCount;
        result.part2.details.push({
          q: i, subs: subDetails,
          status: correctCount === validSubCount ? 'correct' : (correctCount > 0 ? 'partial' : 'wrong'),
          score: earned, max: maxScore, correctSubs: correctCount
        });
        if (correctCount === validSubCount) result.part2.correct++;
        else if (correctCount > 0) result.part2.correct++; // partial = có ý đúng
        else result.part2.wrong++;
      }
    }

    /* ---------- PART III ---------- */
    const p3Key = code.part3?.answers || {};
    const p3Pts = code.part3?.points || {};
    const p3Count = code.part3?.count || 12;
    const p3Sub = submission.part3 || [];
    for (let i = 1; i <= p3Count; i++) {
      const keyRaw = p3Key[i];
      result.part3.total++;
      if (keyRaw == null || String(keyRaw).trim() === '') {
        result.part3.details.push({ q: i, status: 'no_key', score: 0, max: 0 });
        continue;
      }
      const pt = p3Pts[i] != null ? toNum(p3Pts[i]) : 0.25;
      result.part3.max += pt;

      const sub = p3Sub[i - 1];
      const status = sub?.status || 'blank';
      const studentAns = sub?.answer != null ? String(sub.answer) : null;

      if (status === 'uncertain') {
        result.part3.details.push({
          q: i, studentAnswer: studentAns, keyAnswer: String(keyRaw),
          status: 'review', reason: 'uncertain',
          score: 0, max: pt
        });
        result.part3.review++;
        result.needsReview = true;
        continue;
      }
      if (status === 'blank' || studentAns == null || studentAns === '') {
        result.part3.details.push({
          q: i, studentAnswer: null, keyAnswer: String(keyRaw),
          status: 'blank', score: 0, max: pt
        });
        result.part3.blank++;
        continue;
      }
      const a = normalizeShortAnswer(studentAns);
      const b = normalizeShortAnswer(keyRaw);
      if (a === b) {
        result.part3.details.push({
          q: i, studentAnswer: studentAns, keyAnswer: String(keyRaw),
          status: 'correct', score: pt, max: pt
        });
        result.part3.correct++;
        result.part3.score += pt;
      } else {
        result.part3.details.push({
          q: i, studentAnswer: studentAns, keyAnswer: String(keyRaw),
          status: 'wrong', score: 0, max: pt
        });
        result.part3.wrong++;
      }
    }

    /* ---------- TOTALS ---------- */
    result.part1.score = round2(result.part1.score);
    result.part1.max = round2(result.part1.max);
    result.part2.score = round2(result.part2.score);
    result.part2.max = round2(result.part2.max);
    result.part3.score = round2(result.part3.score);
    result.part3.max = round2(result.part3.max);
    result.total.score = round2(result.part1.score + result.part2.score + result.part3.score);
    result.total.max = round2(result.part1.max + result.part2.max + result.part3.max);

    return result;
  }

  /* ---------- Recalculate a single question (for manual edits) ---------- */
  function recalculateQuestion(detail, code, part) {
    // After user edits a detail entry, recompute its score
    if (part === 1) {
      if (!detail.keyAnswer) return detail;
      const pt = toNum(code.part1.points[detail.q] ?? 0.25);
      const ok = detail.studentAnswer === detail.keyAnswer;
      detail.status = ok ? 'correct' : (detail.studentAnswer ? 'wrong' : 'blank');
      detail.score = ok ? pt : 0;
      detail.max = pt;
      return detail;
    }
    if (part === 3) {
      if (detail.keyAnswer == null || detail.keyAnswer === '') return detail;
      const pt = toNum(code.part3.points[detail.q] ?? 0.25);
      const a = normalizeShortAnswer(detail.studentAnswer);
      const b = normalizeShortAnswer(detail.keyAnswer);
      const ok = a === b && a !== '';
      detail.status = ok ? 'correct' : (detail.studentAnswer ? 'wrong' : 'blank');
      detail.score = ok ? pt : 0;
      detail.max = pt;
      return detail;
    }
    if (part === 2) {
      // Recalculate from subs
      const keySubs = code.part2.answers[detail.q] || [];
      const scoring = code.part2.scoring;
      let correct = 0;
      detail.subs.forEach(sd => {
        if (sd.keyAnswer == null) return;
        const ok = sd.studentAnswer === sd.keyAnswer;
        sd.status = ok ? 'correct' : (sd.studentAnswer ? 'wrong' : 'blank');
        if (ok) correct++;
      });
      const validCount = keySubs.filter(x => x === 'D' || x === 'S').length;
      detail.max = toNum(scoring[validCount] || scoring[4] || 1);
      detail.score = toNum(scoring[correct] || 0);
      detail.correctSubs = correct;
      detail.status = correct === validCount ? 'correct' : (correct > 0 ? 'partial' : 'wrong');
      return detail;
    }
    return detail;
  }

  /* ---------- Recompute totals from details (sau khi user sửa) ---------- */
  function recomputeTotals(result) {
    ['part1', 'part2', 'part3'].forEach(p => {
      const d = result[p];
      d.score = 0;
      d.max = 0;
      d.correct = 0; d.wrong = 0; d.blank = 0; d.review = 0;
      if (p === 2) d.correctSubs = 0;
      d.details.forEach(det => {
        d.max += toNum(det.max);
        d.score += toNum(det.score);
        if (det.status === 'correct') d.correct++;
        else if (det.status === 'partial') d.correct++;
        else if (det.status === 'wrong') d.wrong++;
        else if (det.status === 'blank') d.blank++;
        else if (det.status === 'review') d.review++;
        if (p === 2 && det.correctSubs != null) d.correctSubs += det.correctSubs;
      });
      d.score = round2(d.score);
      d.max = round2(d.max);
    });
    result.total.score = round2(result.part1.score + result.part2.score + result.part3.score);
    result.total.max = round2(result.part1.max + result.part2.max + result.part3.max);
    result.needsReview = result.part1.review > 0 || result.part2.review > 0 || result.part3.review > 0;
    return result;
  }

  global.FastMarkGrading = { gradeSubmission, recalculateQuestion, recomputeTotals, normalizeShortAnswer };
})(window);