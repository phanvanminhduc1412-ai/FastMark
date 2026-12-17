/* =========================================================
   FASTMARK APP CHECK
   Chẩn đoán: IndexedDB · OMR · Ảnh mẫu · Storage · Vendor
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const OMR = global.FastMarkOMR;
  const { escapeHtml, formatNumber, toast } = global.FastMarkUI;

  async function runChecks() {
    const checks = [];
    const add = (name, status, detail) => checks.push({ name, status, detail });

    /* 1. IndexedDB */
    try {
      await DB.open();
      const count = await DB.count('exams');
      add('IndexedDB', 'ok', `Mở thành công · ${count} đề thi`);
    } catch (err) {
      add('IndexedDB', 'fail', err.message);
    }

    /* 2. Storage API */
    if (navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usedMB = ((est.usage || 0) / 1024 / 1024).toFixed(2);
        const quotaGB = ((est.quota || 0) / 1024 / 1024 / 1024).toFixed(1);
        add('Storage', 'ok', `Đã dùng ${usedMB} MB / ${quotaGB} GB`);
      } catch (err) {
        add('Storage', 'warn', 'Không đọc được thông tin: ' + err.message);
      }
    } else {
      add('Storage', 'warn', 'Trình duyệt không hỗ trợ Storage API');
    }

    /* 3. Service Worker */
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) add('Service Worker', 'ok', `Đã đăng ký · ${reg.scope}`);
      else add('Service Worker', 'warn', 'Chưa đăng ký (cần mở qua http:// hoặc https://)');
    } else {
      add('Service Worker', 'warn', 'Trình duyệt không hỗ trợ');
    }

    /* 4. Ảnh mẫu i1.png */
    try {
      const res = await fetch('assets/i1.png', { method: 'HEAD' });
      if (res.ok) add('Ảnh mẫu i1.png', 'ok', `Có sẵn (${(res.headers.get('content-length') / 1024 || 0).toFixed(1)} KB)`);
      else add('Ảnh mẫu i1.png', 'warn', 'Không tìm thấy — hãy đặt i1.png vào assets/');
    } catch (err) {
      add('Ảnh mẫu i1.png', 'warn', 'Không đọc được: ' + err.message);
    }

    /* 5. OMR template */
    try {
      const tpl = await OMR.loadTemplate();
      if (tpl?.calibrated) {
        add('OMR template', 'ok', `Đã hiệu chỉnh · ${tpl.name}`);
      } else {
        add('OMR template', 'warn', 'CHƯA hiệu chỉnh — hãy vào Định dạng phiếu để căn chỉnh');
      }
    } catch (err) {
      add('OMR template', 'fail', err.message);
    }

    /* 6. Vendor libs */
    const xlsx = !!global.XLSX;
    add('SheetJS (Excel)', xlsx ? 'ok' : 'warn',
      xlsx ? 'Đã nạp — xuất .xlsx' : 'Chưa có — sẽ xuất CSV (vẫn dùng được)');
    const jspdf = !!(global.jspdf && global.jspdf.jsPDF);
    add('jsPDF', jspdf ? 'ok' : 'info',
      jspdf ? 'Đã nạp' : 'Không dùng — PDF xuất qua print dialog');

    /* 7. Giao diện */
    add('Chế độ màu', 'info',
      document.documentElement.getAttribute('data-theme') === 'dark' ? 'Tối' : 'Sáng');

    /* 8. Kích thước màn hình */
    add('Trình duyệt', 'info',
      `${navigator.userAgentData?.brands?.[0]?.brand || navigator.userAgent.split(' ').slice(-2, -1)[0] || 'Unknown'} · ${window.innerWidth}×${window.innerHeight}`);

    return checks;
  }

  async function renderCheck({ content }) {
    content.innerHTML = `
      <div class="card mb-2">
        <div class="card-header">
          <div class="card-title">🔍 Chẩn đoán hệ thống</div>
          <div class="card-actions">
            <button class="btn btn-sm btn-primary" id="acRun">🔄 Chạy lại</button>
          </div>
        </div>
        <div class="card-body" id="acResult">
          <div class="loading-state"><div class="spinner"></div><p>Đang chẩn đoán…</p></div>
        </div>
      </div>

      <div class="card mb-2">
        <div class="card-header"><div class="card-title">⚙️ Nâng cao</div></div>
        <div class="card-body">
          <div class="grid grid-2">
            <button class="btn" id="acUpdateSW">🔄 Cập nhật Service Worker</button>
            <button class="btn" id="acClearCache">🗑 Xoá cache trình duyệt</button>
            <button class="btn" id="acReload">♻️ Tải lại ứng dụng</button>
            <button class="btn" id="acInstall" style="display:none">📥 Cài đặt FastMark</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">📖 Hướng dẫn nhanh</div></div>
        <div class="card-body">
          <ol style="padding-left:20px;line-height:1.9;font-size:13.5px">
            <li><strong>Tạo đề thi</strong>: <a href="#/exams/new" style="color:var(--brand)">Thư viện đề thi → + Tạo đề thi mới</a></li>
            <li><strong>Thiết lập đáp án</strong>: trong editor, nhập đáp án + điểm cho từng câu</li>
            <li><strong>Căn chỉnh mẫu phiếu</strong>: <a href="#/format" style="color:var(--brand)">Định dạng phiếu</a> → nhập tọa độ sao cho overlay khớp <code>i1.png</code> → Lưu</li>
            <li><strong>Chấm bài</strong>: <a href="#/grade" style="color:var(--brand)">Chấm online</a> (1 phiếu) hoặc <a href="#/batch" style="color:var(--brand)">Chấm hàng loạt</a> (nhiều phiếu)</li>
            <li><strong>Xuất kết quả</strong>: <a href="#/statistics" style="color:var(--brand)">Thống kê</a> → Excel / PDF</li>
            <li><strong>Sao lưu định kỳ</strong>: <a href="#/settings" style="color:var(--brand)">Cài đặt</a> → Tạo file backup</li>
          </ol>
        </div>
      </div>
    `;

    runAndRender();
    document.getElementById('acRun').addEventListener('click', runAndRender);

    document.getElementById('acUpdateSW').addEventListener('click', async () => {
      if (!('serviceWorker' in navigator)) { toast('Không hỗ trợ SW', 'warning'); return; }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) { toast('Chưa có SW', 'warning'); return; }
      reg.active?.postMessage('SKIP_WAITING');
      await reg.update();
      toast('Đã yêu cầu cập nhật SW. Tải lại trang để áp dụng.', 'success');
    });

    document.getElementById('acClearCache').addEventListener('click', async () => {
      const ok = await global.FastMarkUI.confirmDialog({
        title: 'Xoá cache trình duyệt',
        message: 'Xoá toàn bộ cache của Service Worker (KHÔNG xoá dữ liệu IndexedDB)?',
        confirmText: 'Xoá cache', danger: true
      });
      if (!ok) return;
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
        toast(`Đã xoá ${keys.length} cache. Tải lại để cache lại.`, 'success');
      }
    });

    document.getElementById('acReload').addEventListener('click', () => location.reload());

    /* Install prompt */
    if (global.__fmInstallPrompt) {
      const btn = document.getElementById('acInstall');
      btn.style.display = '';
      btn.addEventListener('click', async () => {
        const p = global.__fmInstallPrompt;
        global.__fmInstallPrompt = null;
        p.prompt();
        const { outcome } = await p.userChoice;
        toast(outcome === 'accepted' ? 'Đang cài đặt FastMark…' : 'Đã huỷ', 'info');
        btn.style.display = 'none';
      });
    }
  }

  async function runAndRender() {
    const host = document.getElementById('acResult');
    if (!host) return;
    host.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Đang chẩn đoán…</p></div>';
    const checks = await runChecks();
    host.innerHTML = `
      <div class="ac-list">
        ${checks.map(c => `
          <div class="ac-item ac-${c.status}">
            <div class="ac-icon">${statusIcon(c.status)}</div>
            <div class="ac-body">
              <div class="ac-name">${escapeHtml(c.name)}</div>
              <div class="ac-detail">${escapeHtml(c.detail)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function statusIcon(s) {
    return ({ ok: '✓', warn: '⚠', fail: '✗', info: 'ℹ' })[s] || '•';
  }

  function register() {
    global.FastMarkApp.registerRoute('check', { title: 'Chẩn đoán' }, renderCheck);
  }
  global.FastMarkAppCheck = { register, runChecks };
})(window);