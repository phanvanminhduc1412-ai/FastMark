/* =========================================================
   FASTMARK FORMAT PAGE v2
   Calibrate sub-regions cho mẫu i1.png
   ========================================================= */
(function (global) {
  'use strict';

  const OMR = global.FastMarkOMR;
  const { escapeHtml, toast, confirmDialog } = global.FastMarkUI;

  let tpl = null;
  let imgEl = null;

  async function renderFormat({ content }) {
    tpl = await OMR.loadTemplate();

    content.innerHTML = `
      <div class="format-layout">
        <div class="card">
          <div class="card-header">
            <div class="card-title">📄 Mẫu phiếu — i1.png</div>
            <div class="format-tools">
              <button class="btn btn-sm" id="btnZoomOut">−</button>
              <span id="zoomVal" class="mono">100%</span>
              <button class="btn btn-sm" id="btnZoomIn">+</button>
              <button class="btn btn-sm" id="btnFullscreen">⛶</button>
              <button class="btn btn-sm" id="btnDownload">⬇</button>
            </div>
          </div>
          <div class="card-body" style="padding:0;overflow:auto;max-height:75vh;background:var(--bg-hover)">
            <div class="img-wrap" id="imgWrap">
              <img id="formatImg" src="assets/i1.png" alt="i1.png"
                   onerror="this.parentElement.innerHTML='<div style=&quot;padding:40px;text-align:center;color:var(--text-muted)&quot;>Không tìm thấy <code>assets/i1.png</code></div>';">
              <div class="overlay-host" id="overlayHost"></div>
            </div>
          </div>
        </div>

        <div class="card mt-2">
          <div class="card-header">
            <div class="card-title">🎯 Hiệu chỉnh tọa độ (tỉ lệ 0–1)</div>
            <div>
              <button class="btn btn-sm" id="btnResetTpl">↺ Mặc định</button>
              <button class="btn btn-primary btn-sm" id="btnSaveTpl">💾 Lưu</button>
            </div>
          </div>
          <div class="card-body">
            <div class="cal-hint">
              <b>Cấu trúc i1.png:</b> SBD 6 cột · Mã đề 3 cột · Phần I 2×20 · Phần II 2×8 (4 ý) · Phần III 2×6 (4 chữ số, 12 bubble: − , 0-9).
              <br><b>Cách căn:</b> Nhập <code>x, y, w, h</code> sao cho overlay khớp <b>vùng bubble</b> (không tính số câu/header).
              Xem overlay cập nhật ngay khi gõ.
            </div>
            <div id="calForm"></div>
          </div>
        </div>
      </div>
    `;

    imgEl = document.getElementById('formatImg');
    imgEl.addEventListener('load', drawOverlay);
    if (imgEl.complete) drawOverlay();

    let zoom = 1;
    const applyZoom = () => {
      imgEl.style.width = (zoom * 100) + '%';
      document.getElementById('zoomVal').textContent = Math.round(zoom * 100) + '%';
      drawOverlay();
    };
    document.getElementById('btnZoomIn').addEventListener('click', () => { zoom = Math.min(3, zoom + 0.2); applyZoom(); });
    document.getElementById('btnZoomOut').addEventListener('click', () => { zoom = Math.max(0.3, zoom - 0.2); applyZoom(); });
    document.getElementById('btnFullscreen').addEventListener('click', () => imgEl.requestFullscreen?.());
    document.getElementById('btnDownload').addEventListener('click', () => {
      const a = document.createElement('a'); a.href = 'assets/i1.png'; a.download = 'i1.png'; a.click();
    });

    document.getElementById('btnResetTpl').addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Khôi phục mặc định', message: 'Khôi phục template về ước lượng mặc định?',
        confirmText: 'Khôi phục', danger: true
      });
      if (!ok) return;
      tpl = await OMR.resetTemplate();
      renderCalForm(); drawOverlay();
      toast('Đã khôi phục mặc định', 'success');
    });

    document.getElementById('btnSaveTpl').addEventListener('click', async () => {
      tpl.calibrated = true;
      await OMR.saveTemplate(tpl);
      toast('✅ Đã lưu template. Grade page sẽ dùng mẫu này.', 'success', 3000);
    });

    renderCalForm();
  }

  /* ---------- Calibration form ---------- */
  function renderCalForm() {
    const host = document.getElementById('calForm');
    let html = '';

    /* SBD + Code (single region) */
    html += renderSingleSection('sbd', '🔢 Số báo danh', tpl.sbd, { cols: true, rows: true });
    html += renderSingleSection('code', '🆔 Mã đề', tpl.code, { cols: true, rows: true });

    /* Part I */
    html += `
      <div class="cal-section" data-key="part1">
        <div class="cal-head"><span class="cal-icon">📝</span><strong>Phần I — 40 câu (2 cột × 20)</strong></div>
        ${tpl.part1.columns.map((col, i) => renderSubRegion('part1', i, `Cột ${i + 1} (câu ${i * col.questions + 1}–${(i + 1) * col.questions})`, col)).join('')}
        <div class="cal-extra">
          <label>bubbleFrac</label>
          <input type="number" step="0.02" data-path="part1.bubbleFrac" value="${tpl.part1.bubbleFrac}">
        </div>
      </div>
    `;

    /* Part II */
    html += `
      <div class="cal-section" data-key="part2">
        <div class="cal-head"><span class="cal-icon">✅</span><strong>Phần II — Đúng/Sai (2 hàng × 8)</strong></div>
        ${tpl.part2.rows.map((row, i) => renderSubRegion('part2', i, `Hàng ${i + 1} (câu ${i * row.questions + 1}–${(i + 1) * row.questions})`, row)).join('')}
        <div class="cal-extra">
          <label>bubbleFrac</label>
          <input type="number" step="0.02" data-path="part2.bubbleFrac" value="${tpl.part2.bubbleFrac}">
        </div>
      </div>
    `;

    /* Part III */
    html += `
      <div class="cal-section" data-key="part3">
        <div class="cal-head"><span class="cal-icon">🔤</span><strong>Phần III — Trả lời ngắn (2 hàng × 6, 4 cột chữ số, 12 bubble)</strong></div>
        ${tpl.part3.rows.map((row, i) => renderSubRegion('part3', i, `Hàng ${i + 1} (câu ${i * row.questions + 1}–${(i + 1) * row.questions})`, row)).join('')}
        <div class="cal-extra">
          <label>bubbleFrac</label>
          <input type="number" step="0.02" data-path="part3.bubbleFrac" value="${tpl.part3.bubbleFrac}">
        </div>
      </div>
    `;

    host.innerHTML = html;

    /* Bind inputs */
    host.querySelectorAll('input[data-path]').forEach(inp => {
      inp.addEventListener('input', () => {
        const path = inp.dataset.path;               // "part1.columns.0.region.x"
        const val = parseFloat(inp.value);
        if (!isNaN(val)) setByPath(tpl, path, val);
        drawOverlay();
      });
    });
  }

  function renderSingleSection(key, title, sec, opts) {
    const r = sec.region;
    return `
      <div class="cal-section" data-key="${key}">
        <div class="cal-head"><strong>${title}</strong></div>
        <div class="cal-grid">
          <div><label>x</label><input type="number" step="0.005" data-path="${key}.region.x" value="${r.x}"></div>
          <div><label>y</label><input type="number" step="0.005" data-path="${key}.region.y" value="${r.y}"></div>
          <div><label>w</label><input type="number" step="0.005" data-path="${key}.region.w" value="${r.w}"></div>
          <div><label>h</label><input type="number" step="0.005" data-path="${key}.region.h" value="${r.h}"></div>
          ${opts.cols ? `<div><label>cols</label><input type="number" step="1" data-path="${key}.cols" value="${sec.cols}"></div>` : ''}
          ${opts.rows ? `<div><label>rows</label><input type="number" step="1" data-path="${key}.rows" value="${sec.rows}"></div>` : ''}
          <div><label>bubbleFrac</label><input type="number" step="0.02" data-path="${key}.bubbleFrac" value="${sec.bubbleFrac}"></div>
        </div>
      </div>
    `;
  }

  function renderSubRegion(sectionKey, idx, title, sub) {
    const r = sub.region;
    return `
      <div class="cal-subregion">
        <div class="sub-title">${escapeHtml(title)}</div>
        <div class="cal-grid">
          <div><label>x</label><input type="number" step="0.005" data-path="${sectionKey}.${sectionKey === 'part1' ? 'columns' : 'rows'}.${idx}.region.x" value="${r.x}"></div>
          <div><label>y</label><input type="number" step="0.005" data-path="${sectionKey}.${sectionKey === 'part1' ? 'columns' : 'rows'}.${idx}.region.y" value="${r.y}"></div>
          <div><label>w</label><input type="number" step="0.005" data-path="${sectionKey}.${sectionKey === 'part1' ? 'columns' : 'rows'}.${idx}.region.w" value="${r.w}"></div>
          <div><label>h</label><input type="number" step="0.005" data-path="${sectionKey}.${sectionKey === 'part1' ? 'columns' : 'rows'}.${idx}.region.h" value="${r.h}"></div>
          <div><label>questions</label><input type="number" step="1" data-path="${sectionKey}.${sectionKey === 'part1' ? 'columns' : 'rows'}.${idx}.questions" value="${sub.questions}"></div>
        </div>
      </div>
    `;
  }

  function setByPath(obj, path, val) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
    cur[parts[parts.length - 1]] = val;
  }

  /* ---------- Overlay drawing ---------- */
  function drawOverlay() {
    const host = document.getElementById('overlayHost');
    if (!host || !imgEl) return;
    const W = imgEl.clientWidth, H = imgEl.clientHeight;
    host.style.width = W + 'px';
    host.style.height = H + 'px';

    const colors = {
      sbd: '#3b82f6', code: '#16a34a',
      part1: '#a855f7', part2: '#f59e0b', part3: '#ef4444'
    };
    const labels = { sbd: 'SBD', code: 'Mã đề', part1: 'I', part2: 'II', part3: 'III' };

    let html = '';
    function drawRect(reg, color, label) {
      const x = reg.x * W, y = reg.y * H, w = reg.w * W, h = reg.h * H;
      html += `<div class="ov-region" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-color:${color}">
        ${label ? `<span class="ov-label" style="background:${color}">${label}</span>` : ''}
      </div>`;
    }

    if (tpl.sbd?.region) drawRect(tpl.sbd.region, colors.sbd, 'SBD');
    if (tpl.code?.region) drawRect(tpl.code.region, colors.code, 'Mã đề');

    (tpl.part1?.columns || []).forEach((c, i) => drawRect(c.region, colors.part1, i === 0 ? 'I' : ''));
    (tpl.part2?.rows || []).forEach((r, i) => drawRect(r.region, colors.part2, i === 0 ? 'II' : ''));
    (tpl.part3?.rows || []).forEach((r, i) => drawRect(r.region, colors.part3, i === 0 ? 'III' : ''));

    host.innerHTML = html;
  }

  function register() {
    global.FastMarkApp.registerRoute('format', { title: 'Định dạng phiếu' }, renderFormat);
  }
  global.FastMarkFormat = { register };
})(window);