/* =========================================================
   FASTMARK BACKUP & SETTINGS
   - Export/import .fastmark (JSON)
   - Settings page
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, formatDate, toast, confirmDialog } = global.FastMarkUI;

  /* ---------- Export ---------- */
  async function exportBackup() {
    try {
      const data = await DB.exportBackup();
      data.meta.app = 'FastMark';
      data.meta.format = 'fastmark-backup-v1';
      // Stats cho UI
      const stats = {
        exams: data.stores.exams?.length || 0,
        results: data.stores.results?.length || 0,
        classes: data.stores.classes?.length || 0,
        history: data.stores.history?.length || 0
      };
      const json = JSON.stringify(data);
      const blob = new Blob([json], { type: 'application/json' });
      const sizeMB = (blob.size / 1024 / 1024).toFixed(2);
      const filename = `FastMark_backup_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.fastmark`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
      await DB.setSetting('last_backup_at', new Date().toISOString());
      toast(`Đã tạo file backup (${sizeMB} MB) · ${stats.exams} đề · ${stats.results} bài`, 'success', 4000);
      return true;
    } catch (err) {
      console.error(err);
      toast('Lỗi khi tạo backup: ' + err.message, 'danger', 5000);
      return false;
    }
  }

  /* ---------- Import ---------- */
  function importBackup() {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.fastmark,.json';
    input.addEventListener('change', async () => {
      const file = input.files[0]; if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data.stores) throw new Error('File không đúng định dạng');
        const stats = {
          exams: data.stores.exams?.length || 0,
          results: data.stores.results?.length || 0,
          classes: data.stores.classes?.length || 0,
          history: data.stores.history?.length || 0,
          exportedAt: data.meta?.exportedAt
        };
        const body = `
          <p><strong>Thông tin backup:</strong></p>
          <table class="table mt-2">
            <tbody>
              <tr><td>Ngày tạo</td><td class="num">${stats.exportedAt ? formatDate(stats.exportedAt) : '—'}</td></tr>
              <tr><td>Đề thi</td><td class="num">${stats.exams}</td></tr>
              <tr><td>Bài chấm</td><td class="num">${stats.results}</td></tr>
              <tr><td>Lớp học</td><td class="num">${stats.classes}</td></tr>
            </tbody>
          </table>
          <p class="mt-2 text-danger" style="font-size:13px">
            ⚠️ <strong>Khôi phục sẽ GHI ĐÈ toàn bộ dữ liệu hiện tại.</strong>
            Hãy chắc chắn bạn đã backup dữ liệu hiện tại trước.
          </p>
        `;
        const ok = await global.FastMarkUI.openModal({
          title: 'Khôi phục từ backup', body,
          actions: [
            { label: 'Huỷ', onClick: () => false },
            { label: 'Khôi phục', variant: 'danger', onClick: async () => {
              try {
                await DB.importBackup(data, { mode: 'replace' });
                toast('Đã khôi phục thành công. Đang tải lại…', 'success', 3000);
                setTimeout(() => location.reload(), 1500);
              } catch (err) {
                toast('Lỗi khôi phục: ' + err.message, 'danger', 5000);
              }
              return true;
            } }
          ]
        });
      } catch (err) {
        console.error(err);
        toast('Không đọc được file: ' + err.message, 'danger', 5000);
      }
    });
    input.click();
  }

  /* ---------- Settings page ---------- */
  async function renderSettings({ content }) {
    const lastBackup = await DB.getSetting('last_backup_at');
    const examCount = await DB.count('exams');
    const resultCount = await DB.count('results');
    const classCount = await DB.count('classes');
    const settings = global.FastMarkSettings.read();

    // Ước lượng dung lượng
    let storageInfo = null;
    if (navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        storageInfo = { used: est.usage || 0, quota: est.quota || 0 };
      } catch {}
    }

    content.innerHTML = `
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header"><div class="card-title">🎨 Giao diện</div></div>
          <div class="card-body">
            <div class="field">
              <label>Chế độ hiển thị</label>
              <div class="radio-row">
                <label class="radio-card ${settings.theme === 'light' ? 'active' : ''}">
                  <input type="radio" name="theme" value="light" ${settings.theme === 'light' ? 'checked' : ''}>
                  <span>☀️ Sáng</span>
                </label>
                <label class="radio-card ${settings.theme === 'dark' ? 'active' : ''}">
                  <input type="radio" name="theme" value="dark" ${settings.theme === 'dark' ? 'checked' : ''}>
                  <span>🌙 Tối</span>
                </label>
              </div>
            </div>
            <div class="field mt-2">
              <label>Sidebar</label>
              <div class="radio-row">
                <label class="radio-card ${!settings.sidebarCollapsed ? 'active' : ''}">
                  <input type="radio" name="sidebar" value="expanded" ${!settings.sidebarCollapsed ? 'checked' : ''}>
                  <span>Mở rộng</span>
                </label>
                <label class="radio-card ${settings.sidebarCollapsed ? 'active' : ''}">
                  <input type="radio" name="sidebar" value="collapsed" ${settings.sidebarCollapsed ? 'checked' : ''}>
                  <span>Thu gọn</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">💾 Dữ liệu</div></div>
          <div class="card-body">
            <table class="table">
              <tbody>
                <tr><td>Đề thi</td><td class="num"><strong>${examCount}</strong></td></tr>
                <tr><td>Bài đã chấm</td><td class="num"><strong>${resultCount}</strong></td></tr>
                <tr><td>Lớp học</td><td class="num"><strong>${classCount}</strong></td></tr>
                ${storageInfo ? `<tr><td>Dung lượng đã dùng</td><td class="num">${(storageInfo.used/1024/1024).toFixed(2)} MB / ${(storageInfo.quota/1024/1024/1024).toFixed(1)} GB</td></tr>` : ''}
                <tr><td>Backup gần nhất</td><td class="num">${lastBackup ? formatDate(lastBackup) : '—'}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card mt-2">
        <div class="card-header"><div class="card-title">🛡️ Sao lưu & khôi phục</div></div>
        <div class="card-body">
          <div class="backup-grid">
            <div class="backup-action">
              <div class="ba-icon">💾</div>
              <div class="ba-body">
                <div class="ba-title">Sao lưu dữ liệu</div>
                <div class="ba-desc">Xuất toàn bộ đề thi, bài chấm, lớp học và cấu hình ra file <code>.fastmark</code>. Nên sao lưu định kỳ.</div>
                <button class="btn btn-primary mt-2" id="btnExport">💾 Tạo file backup</button>
              </div>
            </div>
            <div class="backup-action">
              <div class="ba-icon">📥</div>
              <div class="ba-body">
                <div class="ba-title">Khôi phục từ backup</div>
                <div class="ba-desc">Đọc file <code>.fastmark</code> để khôi phục dữ liệu. <strong class="text-danger">Sẽ ghi đè toàn bộ dữ liệu hiện tại.</strong></div>
                <button class="btn mt-2" id="btnImport">📥 Chọn file backup</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card mt-2">
        <div class="card-header"><div class="card-title">⚠️ Vùng nguy hiểm</div></div>
        <div class="card-body">
          <div class="danger-action">
            <div>
              <div class="ba-title">Xoá toàn bộ dữ liệu</div>
              <div class="ba-desc">Xoá tất cả đề thi, bài chấm, lớp học, lịch sử. Không thể hoàn tác.</div>
            </div>
            <button class="btn btn-danger" id="btnNuke">🗑 Xoá toàn bộ</button>
          </div>
        </div>
      </div>

      <div class="card mt-2">
        <div class="card-header"><div class="card-title">ℹ️ Về FastMark</div></div>
        <div class="card-body">
          <p><strong>FastMark v1.0</strong> — Personal Exam Grading</p>
          <p class="muted mt-1" style="font-size:12.5px">
            Phần mềm chấm bài trắc nghiệm cá nhân, hoạt động offline, lưu dữ liệu cục bộ.<br>
            Không gửi ảnh lên cloud. Không yêu cầu tài khoản.
          </p>
          <p class="muted mt-1" style="font-size:12.5px">
            Slogan: <em>Fast grading. Accurate results.</em><br>
            Phím tắt: <code>Ctrl+B</code> thu gọn sidebar · <code>Ctrl+Shift+L</code> đổi theme · <code>ESC</code> đóng modal
          </p>
        </div>
      </div>
    `;

    /* Bind */
    document.querySelectorAll('input[name="theme"]').forEach(r => {
      r.addEventListener('change', () => {
        global.FastMarkSettings.write({ theme: r.value });
        global.FastMarkSettings.applyTheme(r.value);
        document.querySelectorAll('input[name="theme"]').forEach(x => {
          x.closest('.radio-card').classList.toggle('active', x.checked);
        });
      });
    });
    document.querySelectorAll('input[name="sidebar"]').forEach(r => {
      r.addEventListener('change', () => {
        const collapsed = r.value === 'collapsed';
        global.FastMarkSettings.write({ sidebarCollapsed: collapsed });
        document.getElementById('app').classList.toggle('sidebar-collapsed', collapsed);
        document.querySelectorAll('input[name="sidebar"]').forEach(x => {
          x.closest('.radio-card').classList.toggle('active', x.checked);
        });
      });
    });

    document.getElementById('btnExport').addEventListener('click', exportBackup);
    document.getElementById('btnImport').addEventListener('click', importBackup);
    document.getElementById('btnNuke').addEventListener('click', async () => {
      const ok = await global.FastMarkUI.openModal({
        title: '⚠️ Xoá toàn bộ dữ liệu',
        body: `<p>Bạn có chắc chắn muốn xoá <strong>toàn bộ</strong> dữ liệu?</p>
               <p class="text-danger mt-2">Đề thi, bài chấm, lớp học, lịch sử sẽ bị xoá vĩnh viễn. Không thể hoàn tác!</p>
               <p class="mt-2" style="font-size:12.5px">Gõ <strong>XOA</strong> để xác nhận:</p>
               <input class="input mt-2" id="nukeConfirm" placeholder="XOA">`,
        actions: [
          { label: 'Huỷ', onClick: () => false },
          { label: 'Xoá vĩnh viễn', variant: 'danger', onClick: async () => {
            if (document.getElementById('nukeConfirm').value.trim() !== 'XOA') {
              toast('Vui lòng gõ đúng "XOA" để xác nhận', 'warning');
              return false;
            }
            const stores = ['exams', 'results', 'classes', 'history', 'settings'];
            for (const s of stores) await DB.clear(s);
            toast('Đã xoá toàn bộ dữ liệu', 'success', 2000);
            setTimeout(() => location.reload(), 1000);
            return true;
          } }
        ]
      });
    });
  }

  function register() {
    global.FastMarkApp.registerRoute('settings', { title: 'Cài đặt' }, renderSettings);
  }
  global.FastMarkBackup = { register, exportBackup, importBackup };
})(window);