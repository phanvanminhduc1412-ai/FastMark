/* =========================================================
   FASTMARK APP CORE
   Router (hash-based) · Toast · Modal · UI helpers
   ========================================================= */
(function (global) {
  'use strict';

  /* ---------- Route registry ---------- */
  const routes = new Map();
  let currentRoute = null;

  function registerRoute(path, meta, renderFn) {
    routes.set(path, { meta, render: renderFn });
  }

  function parseHash() {
    let hash = location.hash.replace(/^#\/?/, '') || 'dashboard';
    const [path, ...rest] = hash.split('/');
    return { path: path || 'dashboard', params: rest };
  }

  function setActiveNav(path) {
    document.querySelectorAll('.nav-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.route === path);
    });
  }

  async function renderRoute() {
    const { path, params } = parseHash();
    const route = routes.get(path);
    const content = document.getElementById('content');
    const topbarTitle = document.getElementById('topbarTitle');
    const topbarActions = document.getElementById('topbarActions');

    if (!route) {
      content.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <h3>Không tìm thấy trang</h3>
          <p>Đường dẫn <code>#/${path}</code> không tồn tại.</p>
          <a href="#/dashboard" class="btn btn-primary">Về Tổng quan</a>
        </div>`;
      topbarTitle.textContent = 'Không tìm thấy';
      topbarActions.innerHTML = '';
      return;
    }

    currentRoute = { path, params, meta: route.meta };
    setActiveNav(path);
    topbarTitle.textContent = route.meta.title || path;
    topbarActions.innerHTML = '';

    try {
      content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Đang tải…</p></div>`;
      await route.render({ content, params, topbarActions, meta: route.meta });
    } catch (err) {
      console.error('[FastMark] Render error:', err);
      content.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">⚠️</div>
          <h3>Lỗi khi tải trang</h3>
          <p>${escapeHtml(err.message || 'Không xác định')}</p>
          <button class="btn" onclick="location.reload()">Tải lại</button>
        </div>`;
    }
    content.scrollTop = 0;
  }

  function navigate(path) {
    if (location.hash === `#/${path}`) return renderRoute();
    location.hash = `#/${path}`;
  }

  /* ---------- Toast ---------- */
  const toastContainer = () => document.getElementById('toastContainer');

  function toast(message, type = 'info', duration = 3200) {
    const container = toastContainer();
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span class="toast-msg"></span><button class="toast-close" aria-label="Đóng">×</button>`;
    el.querySelector('.toast-msg').textContent = message;
    const remove = () => {
      el.classList.add('toast-out');
      setTimeout(() => el.remove(), 220);
    };
    el.querySelector('.toast-close').addEventListener('click', remove);
    container.appendChild(el);
    if (duration > 0) setTimeout(remove, duration);
  }

  /* ---------- Modal ---------- */
  let modalResolver = null;

  function openModal({ title = '', body = '', actions = [], width = 520, dismissable = true }) {
    const overlay = document.getElementById('modalOverlay');
    const modal = document.getElementById('modal');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    const footerEl = document.getElementById('modalFooter');

    titleEl.textContent = title;
    if (typeof body === 'string') bodyEl.innerHTML = body;
    else { bodyEl.innerHTML = ''; bodyEl.appendChild(body); }

    footerEl.innerHTML = '';
    actions.forEach((a) => {
      const btn = document.createElement('button');
      btn.className = `btn ${a.variant ? 'btn-' + a.variant : ''}`;
      btn.textContent = a.label;
      btn.addEventListener('click', async () => {
        if (a.onClick) {
          const result = await a.onClick();
          if (result === false) return;
        }
        closeModal();
      });
      footerEl.appendChild(btn);
    });

    modal.style.maxWidth = width + 'px';
    overlay.hidden = false;

    return new Promise((resolve) => { modalResolver = resolve; });
  }

  function closeModal(result = null) {
    const overlay = document.getElementById('modalOverlay');
    if (overlay) overlay.hidden = true;
    if (modalResolver) { modalResolver(result); modalResolver = null; }
  }

  function confirmDialog({ title = 'Xác nhận', message = '', confirmText = 'Xác nhận', cancelText = 'Huỷ', danger = false }) {
    return new Promise((resolve) => {
      openModal({
        title,
        body: `<p style="line-height:1.6">${escapeHtml(message)}</p>`,
        actions: [
          { label: cancelText, onClick: () => { resolve(false); return true; } },
          { label: confirmText, variant: danger ? 'danger' : 'primary', onClick: () => { resolve(true); return true; } }
        ]
      });
    });
  }

  function bindModalEvents() {
    const overlay = document.getElementById('modalOverlay');
    const closeBtn = document.getElementById('modalClose');
    if (closeBtn) closeBtn.addEventListener('click', () => closeModal());
    if (overlay) overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
  }

  /* ---------- Helpers ---------- */
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatNumber(n, decimals = 2) {
    if (n == null || isNaN(n)) return '0';
    return Number(n).toFixed(decimals);
  }

  function debounce(fn, ms = 200) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  /* ---------- Route defaults (sẽ được ghi đè bởi module) ---------- */
  function registerPlaceholderRoutes() {
    const placeholders = [
      { path: 'dashboard', title: 'Tổng quan', icon: '📊', desc: 'Dashboard tổng quan sẽ được xây dựng ở giai đoạn tiếp theo.' },
      { path: 'grade',     title: 'Chấm online', icon: '✅', desc: 'Thiết lập đáp án + OMR + chấm điểm.' },
      { path: 'batch',     title: 'Chấm hàng loạt', icon: '⚡', desc: 'Batch grading nhiều phiếu cùng lúc.' },
      { path: 'exams',     title: 'Thư viện đề thi', icon: '📚', desc: 'Quản lý đề thi và nhiều mã đề.' },
      { path: 'classes',   title: 'Quản lý lớp học', icon: '👥', desc: 'Danh sách lớp và học sinh.' },
      { path: 'history',   title: 'Lịch sử chấm', icon: '🕘', desc: 'Lịch sử các bài đã chấm.' },
      { path: 'statistics', title: 'Thống kê', icon: '📈', desc: 'Phổ điểm + phân tích câu hỏi.' },
      { path: 'format',    title: 'Định dạng phiếu', icon: '📄', desc: 'Xem mẫu phiếu i1.png.' },
      { path: 'settings',  title: 'Cài đặt', icon: '⚙️', desc: 'Cấu hình + sao lưu/khôi phục.' }
    ];
    placeholders.forEach((p) => {
      if (!routes.has(p.path)) {
        registerRoute(p.path, { title: p.title }, async ({ content }) => {
          content.innerHTML = `
            <div class="card">
              <div class="card-body">
                <div class="empty-state">
                  <div class="empty-icon" style="font-size:26px">${p.icon}</div>
                  <h3>${p.title}</h3>
                  <p>${p.desc}</p>
                  <span class="badge badge-info">Sẽ được triển khai ở giai đoạn tiếp theo</span>
                </div>
              </div>
            </div>`;
        });
      }
    });
  }

  /* ---------- Bootstrap ---------- */
  async function boot() {
    // 1. Settings (theme + sidebar)
    if (global.FastMarkSettings) global.FastMarkSettings.init();

    // 2. Modal events
    bindModalEvents();

    // 3. Routes
    registerPlaceholderRoutes();

    // 4. Hash change
    window.addEventListener('hashchange', renderRoute);

    // 5. Open DB (nếu lỗi vẫn cho vào app nhưng cảnh báo)
    try {
      await global.FastMarkDB.open();
    } catch (err) {
      console.warn('[FastMark] DB open failed:', err);
      toast('Không mở được cơ sở dữ liệu cục bộ. Dữ liệu sẽ không được lưu.', 'danger', 6000);
    }

    // 6. Render first route
    if (!location.hash) location.hash = '#/dashboard';
    renderRoute();
  }

  /* ---------- Public API ---------- */
  global.FastMarkApp = {
    registerRoute,
    navigate,
    renderRoute,
    getCurrentRoute: () => currentRoute,
    routes
  };
  global.FastMarkUI = {
    toast,
    openModal,
    closeModal,
    confirmDialog,
    escapeHtml,
    formatDate,
    formatNumber,
    debounce
  };

  // Alias tắt cho module khác dùng nhanh
  global.FM = {
    registerRoute,
    navigate,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    escapeHtml,
    formatDate,
    formatNumber,
    debounce,
    DB: global.FastMarkDB
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);