/* =========================================================
   FASTMARK CLASSES
   Tạo lớp · import CSV học sinh · ghép SBD
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, toast, confirmDialog } = global.FastMarkUI;

  async function renderClasses({ content, params }) {
    if (params[0] === 'view' && params[1]) return renderClassDetail(content, params[1]);
    const classes = await DB.getAll('classes');
    content.innerHTML = `
      <div class="exam-toolbar">
        <input type="search" class="input search-input" id="clSearch" placeholder="🔍 Tìm lớp…">
        <button class="btn btn-primary" id="clNew">+ Tạo lớp học</button>
      </div>
      <div id="clList"></div>
    `;

    const listEl = document.getElementById('clList');
    document.getElementById('clSearch').addEventListener('input', () => renderList());
    document.getElementById('clNew').addEventListener('click', () => openClassModal());

    function renderList() {
      const q = (document.getElementById('clSearch').value || '').toLowerCase().trim();
      const filtered = classes.filter(c => !q || (c.name + ' ' + c.grade + ' ' + c.year).toLowerCase().includes(q));
      if (!filtered.length) {
        listEl.innerHTML = `<div class="card"><div class="card-body"><div class="empty-state">
          <div class="empty-icon" style="font-size:26px">👥</div>
          <h3>${classes.length ? 'Không có lớp phù hợp' : 'Chưa có lớp nào'}</h3>
          <p>${classes.length ? 'Thử từ khoá khác.' : 'Tạo lớp đầu tiên để quản lý học sinh.'}</p>
          ${!classes.length ? '<button class="btn btn-primary" id="clNew2">+ Tạo lớp học</button>' : ''}
        </div></div></div>`;
        document.getElementById('clNew2')?.addEventListener('click', () => openClassModal());
        return;
      }
      listEl.innerHTML = `<div class="exam-grid">${filtered.map(c => `
        <div class="card exam-card" data-id="${c.id}">
          <div class="exam-name">${escapeHtml(c.name)}</div>
          <div class="exam-meta">
            ${c.grade ? `<span class="badge">Khối ${escapeHtml(c.grade)}</span>` : ''}
            ${c.year ? `<span class="badge badge-info">${escapeHtml(c.year)}</span>` : ''}
          </div>
          <div class="exam-stats">
            <div class="exam-stat"><strong>${c.students?.length || 0}</strong><span>Học sinh</span></div>
          </div>
          <div class="exam-actions">
            <button class="btn btn-sm btn-primary" data-open="${c.id}">Mở</button>
            <button class="btn btn-sm" data-edit="${c.id}">Sửa</button>
            <button class="btn btn-sm btn-danger" data-del="${c.id}">Xoá</button>
          </div>
        </div>
      `).join('')}</div>`;
      listEl.addEventListener('click', async (ev) => {
        const card = ev.target.closest('.exam-card'); if (!card) return;
        const id = card.dataset.id;
        const btn = ev.target.closest('[data-open],[data-edit],[data-del]');
        if (btn) {
          ev.stopPropagation();
          if (btn.dataset.open) location.hash = `#/classes/view/${id}`;
          else if (btn.dataset.edit) openClassModal(classes.find(x => x.id === id));
          else if (btn.dataset.del) {
            const c = classes.find(x => x.id === id);
            const ok = await confirmDialog({ title: 'Xoá lớp', message: `Xoá lớp "${c.name}"?`, confirmText: 'Xoá', danger: true });
            if (!ok) return;
            await DB.delete('classes', id);
            toast('Đã xoá lớp', 'success');
            location.hash = '#/classes'; location.reload();
          }
        } else {
          location.hash = `#/classes/view/${id}`;
        }
      });
    }
    renderList();
  }

  async function openClassModal(existing) {
    const isEdit = !!existing;
    const c = existing || { name: '', grade: '', year: '', note: '' };
    const body = `
      <div class="field mb-2"><label>Tên lớp *</label>
        <input class="input" id="clName" value="${escapeHtml(c.name)}" placeholder="VD: 11A1"></div>
      <div class="grid grid-2">
        <div class="field"><label>Khối</label>
          <input class="input" id="clGrade" value="${escapeHtml(c.grade)}" placeholder="VD: 11"></div>
        <div class="field"><label>Năm học</label>
          <input class="input" id="clYear" value="${escapeHtml(c.year)}" placeholder="VD: 2024-2025"></div>
      </div>
      <div class="field mt-2"><label>Ghi chú</label>
        <input class="input" id="clNote" value="${escapeHtml(c.note)}"></div>
    `;
    await global.FastMarkUI.openModal({
      title: isEdit ? 'Sửa lớp học' : 'Tạo lớp học', body,
      actions: [
        { label: 'Huỷ', onClick: () => false },
        { label: isEdit ? 'Lưu' : 'Tạo', variant: 'primary', onClick: async () => {
          const name = document.getElementById('clName').value.trim();
          if (!name) { toast('Vui lòng nhập tên lớp', 'warning'); return false; }
          const data = {
            id: c.id, name,
            grade: document.getElementById('clGrade').value.trim(),
            year: document.getElementById('clYear').value.trim(),
            note: document.getElementById('clNote').value.trim(),
            students: c.students || [],
            createdAt: c.createdAt
          };
          await DB.saveClass(data);
          toast(isEdit ? 'Đã lưu lớp' : 'Đã tạo lớp', 'success');
          global.FastMarkApp.renderRoute();
          return true;
        } }
      ]
    });
  }

  async function renderClassDetail(content, classId) {
    const cls = await DB.get('classes', classId);
    if (!cls) {
      content.innerHTML = `<div class="empty-state"><h3>Không tìm thấy lớp</h3><a href="#/classes" class="btn btn-primary">← Danh sách lớp</a></div>`;
      return;
    }

    content.innerHTML = `
      <div class="flex justify-between items-center mb-2">
        <button class="btn btn-ghost" id="cdBack">← Danh sách lớp</button>
      </div>
      <div class="card mb-2">
        <div class="card-body">
          <div class="flex justify-between items-center flex-wrap gap-2">
            <div>
              <h2>${escapeHtml(cls.name)}</h2>
              <div class="muted mt-1" style="font-size:13px">
                ${cls.grade ? `Khối ${escapeHtml(cls.grade)} · ` : ''}
                ${cls.year ? `${escapeHtml(cls.year)} · ` : ''}
                ${cls.students?.length || 0} học sinh
              </div>
            </div>
            <div class="flex gap-1">
              <button class="btn btn-sm" id="cdImport">📥 Import CSV</button>
              <button class="btn btn-sm" id="cdExport">📤 Export CSV</button>
              <button class="btn btn-sm btn-primary" id="cdAdd">+ Thêm HS</button>
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title">👥 Danh sách học sinh</div>
          <input type="search" class="input" id="cdSearch" placeholder="🔍 Tìm tên hoặc SBD…" style="max-width:240px">
        </div>
        <div id="cdList"></div>
      </div>
    `;

    document.getElementById('cdBack').addEventListener('click', () => location.hash = '#/classes');
    document.getElementById('cdAdd').addEventListener('click', () => openStudentModal(cls));
    document.getElementById('cdImport').addEventListener('click', () => importCSV(cls));
    document.getElementById('cdExport').addEventListener('click', () => exportCSV(cls));
    document.getElementById('cdSearch').addEventListener('input', () => renderStudents(cls));
    renderStudents(cls);
  }

  function renderStudents(cls) {
    const q = (document.getElementById('cdSearch').value || '').toLowerCase().trim();
    const list = (cls.students || []).filter(s => !q || (s.name + ' ' + s.sbd).toLowerCase().includes(q));

    const host = document.getElementById('cdList');
    if (!list.length) {
      host.innerHTML = `<div class="empty-state">
        <div class="empty-icon" style="font-size:26px">👥</div>
        <h3>Chưa có học sinh</h3>
        <p>Thêm từng học sinh hoặc import CSV.</p>
      </div>`;
      return;
    }
    host.innerHTML = `
      <div class="table-wrap" style="border:none;border-radius:0">
        <table class="table">
          <thead><tr>
            <th style="width:40px">#</th>
            <th>SBD</th>
            <th>Họ tên</th>
            <th style="width:80px"></th>
          </tr></thead>
          <tbody>
            ${list.map((s, i) => `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(s.sbd || '—')}</strong></td>
                <td>${escapeHtml(s.name)}</td>
                <td><button class="btn-link" data-del-sbd="${escapeHtml(s.sbd || '')}" data-del-name="${escapeHtml(s.name)}">🗑</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    host.querySelectorAll('[data-del-sbd]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.delName;
        const ok = await confirmDialog({ title: 'Xoá học sinh', message: `Xoá "${name}" khỏi lớp?`, confirmText: 'Xoá', danger: true });
        if (!ok) return;
        cls.students = cls.students.filter(s => !(s.sbd === btn.dataset.delSbd && s.name === name));
        await DB.saveClass(cls);
        renderStudents(cls);
      });
    });
  }

  async function openStudentModal(cls) {
    const body = `
      <div class="field mb-2"><label>SBD *</label>
        <input class="input" id="stSbd" placeholder="VD: 001"></div>
      <div class="field"><label>Họ tên *</label>
        <input class="input" id="stName" placeholder="VD: Nguyễn Văn A"></div>
    `;
    await global.FastMarkUI.openModal({
      title: 'Thêm học sinh', body,
      actions: [
        { label: 'Huỷ', onClick: () => false },
        { label: 'Thêm', variant: 'primary', onClick: async () => {
          const sbd = document.getElementById('stSbd').value.trim();
          const name = document.getElementById('stName').value.trim();
          if (!sbd || !name) { toast('Vui lòng nhập SBD và họ tên', 'warning'); return false; }
          if ((cls.students || []).some(s => s.sbd === sbd)) { toast('SBD đã tồn tại', 'warning'); return false; }
          cls.students = cls.students || [];
          cls.students.push({ sbd, name });
          await DB.saveClass(cls);
          toast('Đã thêm học sinh', 'success');
          renderStudents(cls);
          return true;
        } }
      ]
    });
  }

  function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(/[,\t;]/).map(x => x.trim().replace(/^"|"$/g, ''));
      if (i === 0 && /họ tên|sbd|name/i.test(lines[i])) continue; // skip header
      if (parts.length < 2) continue;
      const sbd = parts[0];
      const name = parts.slice(1).join(' ');
      if (sbd && name) out.push({ sbd, name });
    }
    return out;
  }

  function importCSV(cls) {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.csv,.txt';
    input.addEventListener('change', async () => {
      const file = input.files[0]; if (!file) return;
      const text = await file.text();
      const rows = parseCSV(text);
      if (!rows.length) { toast('Không đọc được dữ liệu từ CSV', 'danger'); return; }
      const existing = new Set((cls.students || []).map(s => s.sbd));
      const toAdd = rows.filter(r => !existing.has(r.sbd));
      cls.students = [...(cls.students || []), ...toAdd];
      await DB.saveClass(cls);
      toast(`Đã import ${toAdd.length} học sinh`, 'success');
      renderStudents(cls);
    });
    input.click();
  }

  function exportCSV(cls) {
    const lines = ['SBD,Họ tên'];
    (cls.students || []).forEach(s => {
      const safe = (x) => /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
      lines.push([s.sbd, s.name].map(safe).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${cls.name}_hocsinh.csv`.replace(/[^\w\-_.]/g, '_');
    a.click(); URL.revokeObjectURL(url);
    toast('Đã xuất CSV', 'success');
  }

  function register() {
    global.FastMarkApp.registerRoute('classes', { title: 'Quản lý lớp học' }, renderClasses);
  }
  global.FastMarkClasses = { register };
})(window);