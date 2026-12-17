/* =========================================================
   FASTMARK SETTINGS
   Theme, sidebar state, keyboard shortcuts
   ========================================================= */
(function (global) {
  'use strict';

  const LS_KEY = 'fastmark.settings.v1';

  const DEFAULTS = {
    theme: 'light',
    sidebarCollapsed: false,
    recentExamId: null,
    lastGradedExamId: null
  };

  function read() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return { ...DEFAULTS };
      return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch { return { ...DEFAULTS }; }
  }

  function write(patch) {
    const next = { ...read(), ...patch };
    try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    // Cập nhật icon trong nút theme (nếu có)
    const tgl = document.getElementById('themeToggle');
    if (tgl) {
      tgl.querySelectorAll('.theme-icon').forEach((el) => {
        el.hidden = el.dataset.theme !== theme;
      });
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b1220' : '#ffffff');
  }

  function initTheme() {
    const s = read();
    applyTheme(s.theme || DEFAULTS.theme);
    return s.theme;
  }

  function toggleTheme() {
    const cur = read().theme || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    write({ theme: next });
    applyTheme(next);
    return next;
  }

  function initSidebarState() {
    const s = read();
    const app = document.getElementById('app');
    if (app && s.sidebarCollapsed) app.classList.add('sidebar-collapsed');
    return s.sidebarCollapsed;
  }

  function toggleSidebarCollapsed() {
    const app = document.getElementById('app');
    if (!app) return false;
    const next = !app.classList.contains('sidebar-collapsed');
    app.classList.toggle('sidebar-collapsed', next);
    write({ sidebarCollapsed: next });
    return next;
  }

  function bindThemeToggle() {
    const tgl = document.getElementById('themeToggle');
    if (!tgl) return;
    tgl.addEventListener('click', () => {
      const next = toggleTheme();
      // Thông báo nhỏ nếu có toast
      if (global.FastMarkUI && global.FastMarkUI.toast) {
        global.FastMarkUI.toast(`Đã chuyển sang giao diện ${next === 'dark' ? 'tối' : 'sáng'}`, 'info', 1800);
      }
    });
  }

  function bindSidebarCollapse() {
    const btn = document.getElementById('sidebarCollapse');
    if (btn) btn.addEventListener('click', toggleSidebarCollapsed);

    const mobileBtn = document.getElementById('mobileMenu');
    if (mobileBtn) {
      mobileBtn.addEventListener('click', () => {
        const app = document.getElementById('app');
        app.classList.toggle('sidebar-open');
      });
    }
    // Đóng sidebar mobile khi click nav item
    document.getElementById('sidebarNav')?.addEventListener('click', (e) => {
      if (e.target.closest('.nav-item')) {
        document.getElementById('app')?.classList.remove('sidebar-open');
      }
    });
  }

  function bindKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Ctrl+B: thu gọn sidebar
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebarCollapsed();
      }
      // Ctrl+Shift+L: toggle theme
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        toggleTheme();
      }
      // ESC: đóng modal
      if (e.key === 'Escape') {
        if (global.FastMarkUI && global.FastMarkUI.closeModal) {
          global.FastMarkUI.closeModal();
        }
      }
    });
  }

  function init() {
    initTheme();
    initSidebarState();
    bindThemeToggle();
    bindSidebarCollapse();
    bindKeyboardShortcuts();
  }

  global.FastMarkSettings = {
    DEFAULTS,
    read, write,
    initTheme, toggleTheme, applyTheme,
    initSidebarState, toggleSidebarCollapsed,
    init
  };
})(window);