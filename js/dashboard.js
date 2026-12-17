/* =========================================================
   FASTMARK DASHBOARD
   Tổng quan thống kê + hoạt động gần đây + truy cập nhanh
   ========================================================= */
(function (global) {
  'use strict';

  const DB = global.FastMarkDB;
  const { escapeHtml, formatDate, formatNumber } = global.FastMarkUI;

  async function renderDashboard({ content }) {
    /* Fetch dữ liệu song song */
    const [exams, results, classes, history] = await Promise.all([
      DB.getAll('exams'),
      DB.getAll('results'),
      DB.getAll('classes'),
      DB.getRecentHistory(12)
    ]);

    /* Đếm */
    const totalExams = exams.length;
    const totalResults = results.length;
    const totalClasses = classes.length;
    const needsReview = results.filter(r => r.status === 'needs_review').length;
    const failed = results.filter(r => r.status === 'failed').length;
    const graded = results.filter(r => r.status === 'graded' || !r.status).length;

    /* Chấm trung bình (nếu có) */
    const withScore = results.filter(r => r.scores && r.scores.total != null);
    const avgScore = withScore.length
      ? withScore.reduce((s, r) => s + r.scores.total, 0) / withScore.length
      : null;

    content.innerHTML = `
      <!-- Stat cards -->
      <div class="grid grid-4 mb-2">
        ${statCard('Tổng số đề thi', totalExams, '📚', '')}
        ${statCard('Tổng bài đã chấm', totalResults, '✅', `${graded} bài thành công`)}
        ${statCard('Lớp học', totalClasses, '👥', '')}
        ${statCard('Cần kiểm tra', needsReview + failed, '⚠️', `${failed} bài lỗi`, needsReview + failed > 0 ? 'warning' : '')}
      </div>

      <!-- Chấm trung bình + truy cập nhanh -->
      <div class="grid grid-2 mb-2">
        <div class="card">
          <div class="card-header">
            <div class="card-title">📊 Tổng quan điểm</div>
          </div>
          <div class="card-body">
            ${avgScore != null ? `
              <div style="text-align:center; padding: 8px 0;">
                <div class="tot-label" style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em">Điểm trung bình toàn bộ</div>
                <div style="font-size:44px;font-weight:700;color:var(--brand);line-height:1.1;margin-top:6px">
                  ${formatNumber(avgScore)}
                </div>
                <div style="font-size:12px;color:var(--text-muted);margin-top:4px">
                  Dựa trên ${withScore.length} bài chấm
                </div>
              </div>
            ` : `
              <div class="empty-state" style="padding: 30px 12px;">
                <div class="empty-icon" style="font-size:22px">📊</div>
                <h3 style="font-size:14px">Chưa có dữ liệu</h3>
                <p style="font-size:12px">Chấm bài đầu tiên để xem thống kê</p>
              </div>
            `}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">⚡ Truy cập nhanh</div>
          </div>
          <div class="card-body">
            <div class="quick-actions">
              <button class="quick-action" data-nav="exams/new">
                <span class="qa-icon">📝</span>
                <span>
                  <div class="qa-label">Tạo đề thi</div>
                  <div class="qa-sub">Tạo đề và thiết lập đáp án</div>
                </span>
              </button>
              <button class="quick-action" data-nav="grade">
                <span class="qa-icon">✅</span>
                <span>
                  <div class="qa-label">Chấm bài mới</div>
                  <div class="qa-sub">Quét 1 phiếu trả lời</div>
                </span>
              </button>
              <button class="quick-action" data-nav="batch">
                <span class="qa-icon">📸</span>
                <span>
                  <div class="qa-label">Chấm hàng loạt</div>
                  <div class="qa-sub">Quét nhiều phiếu cùng lúc</div>
                </span>
              </button>
              <button class="quick-action" data-nav="classes">
                <span class="qa-icon">👥</span>
                <span>
                  <div class="qa-label">Tạo lớp học</div>
                  <div class="qa-sub">Quản lý học sinh theo lớp</div>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Activity -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">🕘 Hoạt động gần đây</div>
        </div>
        <div class="card-body">
          ${history.length
            ? `<div class="activity-list">${history.map(renderActivity).join('')}</div>`
            : `
              <div class="empty-state" style="padding: 30px 12px;">
                <div class="empty-icon" style="font-size:22px">🕘</div>
                <h3 style="font-size:14px">Chưa có hoạt động</h3>
                <p style="font-size:12px">Các thao tác của bạn sẽ xuất hiện ở đây</p>
              </div>
            `}
        </div>
      </div>
    `;

    /* Bind */
    content.addEventListener('click', (ev) => {
      const qa = ev.target.closest('[data-nav]');
      if (qa) {
        location.hash = `#/${qa.dataset.nav}`;
        return;
      }
      const act = ev.target.closest('.activity-item');
      if (act) handleActivityClick(act.dataset.histId);
    });
  }

  function statCard(label, value, icon, sub, variant = '') {
    return `
      <div class="card stat-card">
        <div class="stat-icon" ${variant === 'warning' && value > 0 ? 'style="background:var(--warning-soft);color:var(--warning)"' : ''}>${icon}</div>
        <div class="stat-label">${label}</div>
        <div class="stat-value" ${variant === 'warning' && value > 0 ? 'style="color:var(--warning)"' : ''}>${value}</div>
        ${sub ? `<div style="font-size:11.5px;color:var(--text-muted)">${sub}</div>` : ''}
      </div>
    `;
  }

  function renderActivity(entry) {
    const meta = ACTIVITY_META[entry.type] || { icon: '•', label: entry.type };
    return `
      <div class="activity-item" data-hist-id="${entry.id}" data-type="${entry.type}">
        <div class="activity-icon">${meta.icon}</div>
        <div class="activity-body">
          <div class="activity-title">${escapeHtml(meta.label)}${entry.payload?.name ? ': ' + escapeHtml(entry.payload.name) : ''}</div>
          <div class="activity-time">${formatDate(entry.timestamp)}</div>
        </div>
      </div>
    `;
  }

  const ACTIVITY_META = {
    'exam.create':    { icon: '📝', label: 'Tạo đề thi' },
    'exam.update':    { icon: '✏️', label: 'Cập nhật đề thi' },
    'exam.delete':    { icon: '🗑️', label: 'Xoá đề thi' },
    'exam.duplicate': { icon: '📋', label: 'Nhân bản đề thi' },
    'result.save':    { icon: '✅', label: 'Chấm bài' },
    'class.create':   { icon: '👥', label: 'Tạo lớp học' },
    'class.update':   { icon: '✏️', label: 'Cập nhật lớp' }
  };

  async function handleActivityClick(histId) {
    const entry = await DB.get('history', histId);
    if (!entry) return;
    const p = entry.payload || {};
    if (p.examId) location.hash = `#/exams/edit/${p.examId}`;
    else if (entry.type === 'result.save' && p.resultId) location.hash = `#/history`;
  }

  /* ---------- Register ---------- */
  function register() {
    global.FastMarkApp.registerRoute(
      'dashboard',
      { title: 'Tổng quan' },
      renderDashboard
    );
  }

  global.FastMarkDashboard = { register };
})(window);