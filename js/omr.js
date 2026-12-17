/* =========================================================
   FASTMARK OMR ENGINE v2 — theo mẫu i1.png (CV 1239-40.16.12)
   - Template hỗ trợ sub-regions (mỗi cột/hàng 1 region riêng)
   - Part III: 12 symbols/cột (−, comma, 0-9)
   - Part II: 2 hàng × 8 câu, mỗi câu 4 ý × 2 options
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const TEMPLATE_KEY = 'omr_template_v2'; // bumped → buộc dùng default mới

  /* ---------- Template mặc định (ESTIMATE — cần calibrate) ---------- */
  const DEFAULT_TEMPLATE = {
    version: 2,
    name: 'Mẫu i1.png (CV 1239-40.16.12)',
    calibrated: false,
    thresholds: { filled: 0.35, empty: 0.18, multiFill: 0.28, lowConf: 0.50 },

    sbd: {
      enabled: true,
      region: { x: 0.565, y: 0.075, w: 0.150, h: 0.185 },
      cols: 6, rows: 10, bubbleFrac: 0.62
    },
    code: {
      enabled: true,
      region: { x: 0.785, y: 0.075, w: 0.085, h: 0.185 },
      cols: 3, rows: 10, bubbleFrac: 0.62
    },
    part1: {
      options: ['A', 'B', 'C', 'D'],
      bubbleFrac: 0.62,
      columns: [
        { region: { x: 0.060, y: 0.318, w: 0.175, h: 0.405 }, questions: 20 },
        { region: { x: 0.305, y: 0.318, w: 0.175, h: 0.405 }, questions: 20 }
      ]
    },
    part2: {
      subCount: 4,
      bubbleFrac: 0.62,
      rows: [
        { region: { x: 0.505, y: 0.318, w: 0.445, h: 0.195 }, questions: 8 },
        { region: { x: 0.505, y: 0.522, w: 0.445, h: 0.195 }, questions: 8 }
      ]
    },
    part3: {
      digitCols: 4,
      bubblesPerDigit: 12,
      digitSymbols: ['−', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
      bubbleFrac: 0.62,
      rows: [
        { region: { x: 0.055, y: 0.765, w: 0.890, h: 0.085 }, questions: 6 },
        { region: { x: 0.055, y: 0.862, w: 0.890, h: 0.085 }, questions: 6 }
      ]
    }
  };

  /* ---------- Template persistence ---------- */
  async function loadTemplate() {
    try {
      const saved = await DB.getSetting(TEMPLATE_KEY);
      if (saved && saved.version === DEFAULT_TEMPLATE.version) return saved;
    } catch {}
    return JSON.parse(JSON.stringify(DEFAULT_TEMPLATE));
  }
  async function saveTemplate(tpl) { return DB.setSetting(TEMPLATE_KEY, tpl); }
  async function resetTemplate() {
    const def = JSON.parse(JSON.stringify(DEFAULT_TEMPLATE));
    await saveTemplate(def);
    return def;
  }

  /* ---------- Load image ---------- */
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(jpeg|jpg|png)$/i.test(file.type))
        return reject(new Error('Chỉ hỗ trợ JPG, JPEG, PNG'));
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh')); };
      img.src = url;
    });
  }

  function imageToImageData(img, maxDim = 1600) {
    let w = img.width, h = img.height;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.round(w * scale); h = Math.round(h * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return { imageData: ctx.getImageData(0, 0, w, h), width: w, height: h };
  }

  /* ---------- Preprocessing ---------- */
  function preprocess(imageData, width, height) {
    const data = imageData.data;
    const gray = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < data.length; i += 4, p++)
      gray[p] = (data[i] * 0.299 + data[i+1] * 0.587 + data[i+2] * 0.114) | 0;

    const integral = new Uint32Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      const rowOff = (y + 1) * (width + 1);
      const prevOff = y * (width + 1);
      for (let x = 0; x < width; x++) {
        rowSum += gray[y * width + x];
        integral[rowOff + x + 1] = integral[prevOff + x + 1] + rowSum;
      }
    }
    const binary = new Uint8Array(width * height);
    const half = 12, C = 10;
    for (let y = 0; y < height; y++) {
      const y1 = Math.max(0, y - half), y2 = Math.min(height - 1, y + half);
      for (let x = 0; x < width; x++) {
        const x1 = Math.max(0, x - half), x2 = Math.min(width - 1, x + half);
        const area = (x2 - x1 + 1) * (y2 - y1 + 1);
        const sum = integral[(y2+1)*(width+1) + (x2+1)]
                  - integral[y1*(width+1) + (x2+1)]
                  - integral[(y2+1)*(width+1) + x1]
                  + integral[y1*(width+1) + x1];
        binary[y * width + x] = gray[y * width + x] < (sum / area - C) ? 1 : 0;
      }
    }
    return binary;
  }

  /* ---------- Bubble utils ---------- */
  function fillRatio(binary, W, H, box) {
    const x1 = Math.max(0, Math.floor(box.x));
    const y1 = Math.max(0, Math.floor(box.y));
    const x2 = Math.min(W, Math.ceil(box.x + box.w));
    const y2 = Math.min(H, Math.ceil(box.y + box.h));
    if (x2 <= x1 || y2 <= y1) return 0;
    let dark = 0, total = 0;
    for (let y = y1; y < y2; y++) {
      const off = y * W;
      for (let x = x1; x < x2; x++) { total++; if (binary[off + x]) dark++; }
    }
    return total ? dark / total : 0;
  }

  function bubbleBox(region, W, H, rows, cols, r, c, frac) {
    const rx = region.x * W, ry = region.y * H;
    const rw = region.w * W, rh = region.h * H;
    const cw = rw / cols, ch = rh / rows;
    const bw = cw * frac, bh = ch * frac;
    return {
      x: rx + c * cw + (cw - bw) / 2,
      y: ry + r * ch + (ch - bh) / 2,
      w: bw, h: bh
    };
  }

  function classify(ratios, th) {
    const filled = [], uncertain = [];
    ratios.forEach((r, i) => {
      if (r > th.filled) filled.push(i);
      else if (r > th.empty) uncertain.push(i);
    });
    const maxR = Math.max(...ratios, 0);
    if (!filled.length && !uncertain.length)
      return { status: 'blank', index: null, confidence: 0 };
    if (filled.length === 1 && !uncertain.length) {
      const i = filled[0], conf = ratios[i];
      if (conf < th.lowConf)
        return { status: 'uncertain', index: i, confidence: conf, reason: 'low_confidence' };
      return { status: 'ok', index: i, confidence: conf };
    }
    if (filled.length > 1)
      return { status: 'multi', index: null, candidates: filled, confidence: maxR };
    return { status: 'uncertain', index: filled[0] ?? null, confidence: maxR, reason: 'ambiguous' };
  }

  /* ---------- SBD / Mã đề ---------- */
  function scanDigitSection(binary, W, H, section, th) {
    if (!section || section.enabled === false) return null;
    const out = { digits: [], status: 'ok', warnings: [] };
    for (let c = 0; c < section.cols; c++) {
      const ratios = [];
      for (let r = 0; r < section.rows; r++) {
        const box = bubbleBox(section.region, W, H, section.rows, section.cols, r, c, section.bubbleFrac);
        ratios.push(fillRatio(binary, W, H, box));
      }
      const res = classify(ratios, th);
      out.digits.push(res.index);
      if (res.status === 'multi') out.warnings.push(`Cột ${c + 1}: tô nhiều ô`);
      if (res.status === 'uncertain') out.warnings.push(`Cột ${c + 1}: không chắc chắn`);
      if (res.status === 'blank') out.warnings.push(`Cột ${c + 1}: bỏ trống`);
    }
    if (out.digits.every(d => d == null)) { out.value = null; out.status = 'blank'; }
    else {
      out.value = out.digits.some(d => d == null)
        ? null
        : out.digits.map(d => String(d)).join('');
      if (out.warnings.length) out.status = 'partial';
    }
    return out;
  }

  /* ---------- PHẦN I — 2 cột × 20 câu ---------- */
  function scanPart1(binary, W, H, section, th) {
    const opts = section.options;
    const answers = [];
    let qNum = 0;
    for (const col of section.columns) {
      const rows = col.questions;
      const cols = opts.length;
      for (let r = 0; r < rows; r++) {
        qNum++;
        const ratios = [];
        for (let o = 0; o < opts.length; o++) {
          const box = bubbleBox(col.region, W, H, rows, cols, r, o, section.bubbleFrac);
          ratios.push(fillRatio(binary, W, H, box));
        }
        const res = classify(ratios, th);
        answers.push({
          q: qNum,
          answer: res.status === 'ok' ? opts[res.index] : null,
          status: res.status,
          confidence: res.confidence,
          candidates: res.candidates ? res.candidates.map(i => opts[i]) : null
        });
      }
    }
    return answers;
  }

  /* ---------- PHẦN II — 2 hàng × 8 câu, mỗi câu 4 ý × 2 option ---------- */
  function scanPart2(binary, W, H, section, th) {
    const subCount = section.subCount;
    const SUB_LABELS = ['D', 'S'];
    const answers = [];
    let qNum = 0;
    for (const row of section.rows) {
      const qPerRow = row.questions;
      const rows = subCount;            // 4 sub-rows (a,b,c,d)
      const cols = qPerRow * 2;         // mỗi câu 2 bubble (Đ, S)
      for (let qc = 0; qc < qPerRow; qc++) {
        qNum++;
        const subs = [];
        for (let s = 0; s < subCount; s++) {
          const ratios = [];
          for (let o = 0; o < 2; o++) {
            const box = bubbleBox(row.region, W, H, rows, cols, s, qc * 2 + o, section.bubbleFrac);
            ratios.push(fillRatio(binary, W, H, box));
          }
          const res = classify(ratios, th);
          subs.push({
            sub: s,
            label: ['a', 'b', 'c', 'd'][s],
            answer: res.status === 'ok' ? SUB_LABELS[res.index] : null,
            status: res.status,
            confidence: res.confidence
          });
        }
        answers.push({ q: qNum, subs });
      }
    }
    return answers;
  }

  /* ---------- PHẦN III — 2 hàng × 6 câu, 4 cột chữ số, 12 symbol/cột ---------- */
  function scanPart3(binary, W, H, section, th) {
    const dCols = section.digitCols;
    const bpd = section.bubblesPerDigit;
    const SYMBOLS = section.digitSymbols ||
      ['−', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const answers = [];
    let qNum = 0;
    for (const row of section.rows) {
      const qPerRow = row.questions;
      const rows = bpd;               // 12 bubble rows
      const cols = qPerRow * dCols;   // 6 × 4 = 24 bubble cols
      for (let qc = 0; qc < qPerRow; qc++) {
        qNum++;
        const symbols = [];
        const warnings = [];
        for (let d = 0; d < dCols; d++) {
          const ratios = [];
          for (let b = 0; b < bpd; b++) {
            const box = bubbleBox(row.region, W, H, rows, cols, b, qc * dCols + d, section.bubbleFrac);
            ratios.push(fillRatio(binary, W, H, box));
          }
          const res = classify(ratios, th);
          symbols.push(res.index != null ? SYMBOLS[res.index] : null);
          if (res.status === 'multi') warnings.push(`Chữ số ${d + 1}: tô nhiều ô`);
          if (res.status === 'uncertain') warnings.push(`Chữ số ${d + 1}: không chắc chắn`);
        }
        const nonNull = symbols.filter(s => s != null);
        const status = warnings.length ? 'uncertain' : (nonNull.length === 0 ? 'blank' : 'ok');
        answers.push({
          q: qNum,
          digits: symbols,
          answer: nonNull.length ? nonNull.join('') : null,
          status,
          warnings
        });
      }
    }
    return answers;
  }

  /* ---------- Pipeline ---------- */
  async function scan(file, template, options = {}) {
    const t0 = performance.now();
    const { onProgress } = options;
    const tpl = template || await loadTemplate();
    const th = tpl.thresholds || DEFAULT_TEMPLATE.thresholds;
    const step = (m) => { if (onProgress) onProgress(m); };

    step('Đang đọc ảnh…');
    const img = await loadImageFromFile(file);

    step('Đang chuẩn bị ảnh…');
    const { imageData, width, height } = imageToImageData(img, 1600);

    step('Đang xử lý ảnh (grayscale + adaptive threshold)…');
    const binary = preprocess(imageData, width, height);

    step('Đang nhận diện SBD…');
    const sbd = scanDigitSection(binary, width, height, tpl.sbd, th);

    step('Đang nhận diện mã đề…');
    const code = scanDigitSection(binary, width, height, tpl.code, th);

    step('Đang nhận diện Phần I (40 câu)…');
    const part1 = scanPart1(binary, width, height, tpl.part1, th);

    step('Đang nhận diện Phần II (16 câu)…');
    const part2 = scanPart2(binary, width, height, tpl.part2, th);

    step('Đang nhận diện Phần III (12 câu)…');
    const part3 = scanPart3(binary, width, height, tpl.part3, th);

    step('Hoàn tất');
    return {
      elapsed: Math.round(performance.now() - t0),
      imageInfo: { width, height, originalWidth: img.width, originalHeight: img.height },
      templateCalibrated: !!tpl.calibrated,
      sbd, code, part1, part2, part3
    };
  }

  global.FastMarkOMR = {
    DEFAULT_TEMPLATE, TEMPLATE_KEY,
    loadTemplate, saveTemplate, resetTemplate,
    scan, loadImageFromFile, imageToImageData,
    _helpers: { bubbleBox, fillRatio, preprocess }
  };
})(window);