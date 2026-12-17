/* =========================================================
   FASTMARK ABOUT PAGE
   Giới thiệu app + tác giả
   ========================================================= */
(function (global) {
  'use strict';

  const { escapeHtml } = global.FastMarkUI;

  function renderAbout({ content }) {
    content.innerHTML = `
      <div class="about-page">
        <!-- Hero -->
        <div class="about-hero">
          <div class="about-logo">✓</div>
          <h1 class="about-title">FastMark</h1>
          <p class="about-tagline">Fast grading. Accurate results.</p>
          <div class="about-badges">
            <span class="badge badge-info">v1.0</span>
            <span class="badge badge-success">Offline</span>
            <span class="badge">Personal</span>
            <span class="badge">Không cần tài khoản</span>
          </div>
        </div>

        <!-- What is -->
        <div class="card about-section">
          <div class="card-body">
            <div class="about-section-title">🎯 FastMark là gì?</div>
            <p class="about-text">
              <strong>FastMark</strong> là phần mềm chấm bài trắc nghiệm cá nhân dành cho giáo viên Việt Nam.
              Toàn bộ hoạt động trên máy tính của bạn — không cần đăng nhập, không cần internet,
              không gửi dữ liệu lên cloud. Mọi thứ được lưu trữ cục bộ trong trình duyệt.
            </p>
            <p class="about-text">
              FastMark được thiết kế đặc biệt cho cấu trúc đề thi của Bộ Giáo dục & Đào tạo:
              Phần I trắc nghiệm nhiều lựa chọn, Phần II Đúng/Sai (điểm theo số ý), Phần III trả lời ngắn.
              Tự nhận diện phiếu trả lời bằng công nghệ OMR (Optical Mark Recognition) xử lý trực tiếp từ ảnh chụp điện thoại.
            </p>
          </div>
        </div>

        <!-- Features -->
        <div class="about-section-title standalone">✨ Tính năng chính</div>
        <div class="about-features">
          ${featureCard('📝', 'Quản lý đề thi', 'Tạo nhiều đề độc lập, nhiều mã đề, đáp án và thang điểm riêng cho từng mã')}
          ${featureCard('🎯', 'OMR Engine', 'Nhận diện phiếu trả lời từ ảnh chụp — SBD, mã đề, đáp án ba phần. Không đoán khi không chắc chắn')}
          ${featureCard('⚡', 'Chấm hàng loạt', 'Upload cả thư mục ảnh, xử lý tuần tự, bảng kết quả tổng hợp, phát hiện SBD trùng')}
          ${featureCard('🎓', 'Quản lý lớp học', 'Lưu danh sách học sinh theo lớp, import CSV, tự ghép SBD → họ tên khi xuất báo cáo')}
          ${featureCard('📊', 'Thống kê chuyên sâu', 'Phổ điểm, câu khó/dễ, tỷ lệ đúng từng câu, phân tích từng phần')}
          ${featureCard('📄', 'Xuất báo cáo', 'Excel (.xlsx), PDF phiếu cá nhân, báo cáo thống kê — có logo FastMark')}
          ${featureCard('🔄', 'Chấm lại toàn bộ', 'Sửa đáp án chuẩn → tính lại điểm tất cả bài mà không mất dữ liệu nhận diện gốc')}
          ${featureCard('💾', 'Sao lưu & Khôi phục', 'File .fastmark chứa toàn bộ đề + bài chấm + ảnh. Backup định kỳ, không mất dữ liệu')}
        </div>

        <!-- How it works -->
        <div class="card about-section">
          <div class="card-body">
            <div class="about-section-title">🔬 Công nghệ</div>
            <div class="about-tech-grid">
              <div class="about-tech-item">
                <strong>Không backend</strong>
                <span>Toàn bộ chạy trong trình duyệt — HTML, CSS, JavaScript thuần</span>
              </div>
              <div class="about-tech-item">
                <strong>IndexedDB</strong>
                <span>Lưu đề thi, bài chấm, lớp học, ảnh phiếu — cục bộ trên máy</span>
              </div>
              <div class="about-tech-item">
                <strong>OMR thuần JS</strong>
                <span>Adaptive threshold, integral image, phân tích fill ratio bubble</span>
              </div>
              <div class="about-tech-item">
                <strong>PWA</strong>
                <span>Service Worker cache offline — cài như app desktop</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Privacy -->
        <div class="card about-section about-privacy">
          <div class="card-body">
            <div class="about-section-title">🛡️ Quyền riêng tư &amp; Dữ liệu</div>
            <ul class="about-list">
              <li>✅ <strong>Không gửi ảnh phiếu</strong> lên máy chủ nào — mọi xử lý OMR diễn ra trên máy bạn</li>
              <li>✅ <strong>Không thu thập thông tin</strong> — không analytics, không tracking</li>
              <li>✅ <strong>Không cần tài khoản</strong> — không đăng ký, không đăng nhập</li>
              <li>✅ <strong>Hoạt động offline</strong> — sau khi tải đầy đủ, không cần internet</li>
              <li>⚠️ <strong>Dữ liệu chỉ lưu trên máy này</strong> — hãy sao lưu định kỳ để tránh mất</li>
            </ul>
          </div>
        </div>

        <!-- Author -->
        <div class="about-author">
          <div class="about-author-avatar">PĐ</div>
          <div class="about-author-body">
            <div class="about-author-label">Tác giả</div>
            <div class="about-author-name">Phan Văn Minh Đức</div>
            <div class="about-author-location">📍 Vinh Phú, Nghệ An</div>
            <p class="about-author-quote">
              "FastMark được xây dựng để giúp giáo viên tiết kiệm thời gian chấm bài,
              tập trung vào việc dạy học thay vì ngồi đếm từng ô trả lời."
            </p>
          </div>
        </div>

        <!-- Credits -->
        <div class="card about-section">
          <div class="card-body">
            <div class="about-section-title">🙏 Ghi công</div>
            <p class="about-text">
              FastMark là sản phẩm cá nhân, phi thương mại.
              Một số thành phần sử dụng ý tưởng hoặc thư viện mã nguồn mở:
            </p>
            <ul class="about-list">
              <li><strong>SheetJS (XLSX)</strong> — xuất Excel (tuỳ chọn)</li>
              <li><strong>jsPDF</strong> — xuất PDF (tuỳ chọn)</li>
              <li>Cảm hứng từ các hệ thống chấm thi OMR thương mại trên thị trường</li>
            </ul>
          </div>
        </div>

        <!-- Footer -->
        <div class="about-footer">
          <div class="about-footer-line">
            <strong>FastMark</strong> · Personal Exam Grading System · v1.0
          </div>
          <div class="about-footer-line muted">
            Made with ❤️ in Nghệ An · © ${new Date().getFullYear()} Phan Văn Minh Đức
          </div>
        </div>
      </div>
    `;
  }

  function featureCard(icon, title, desc) {
    return `
      <div class="about-feature">
        <div class="about-feature-icon">${icon}</div>
        <div class="about-feature-title">${escapeHtml(title)}</div>
        <div class="about-feature-desc">${escapeHtml(desc)}</div>
      </div>
    `;
  }

  function register() {
    global.FastMarkApp.registerRoute('about', { title: 'Giới thiệu' }, renderAbout);
  }

  global.FastMarkAbout = { register };
})(window);