# FastMark — Personal Exam Grading

> **Fast grading. Accurate results.**

Phần mềm chấm bài trắc nghiệm cá nhân, hoạt động **offline hoàn toàn**, không cần tài khoản, dữ liệu lưu cục bộ trên máy.

---

## 🚀 Chạy FastMark

### Cách 1 — Local server (khuyến nghị)

Mở terminal tại thư mục dự án:

```bash
# Python (có sẵn trên Mac/Linux, tải được trên Windows)
python -m http.server 8080

# Hoặc Node
npx http-server -p 8080
```

Mở trình duyệt: `http://localhost:8080`

### Cách 2 — Mở trực tiếp HTML

Mở `index.html` bằng trình duyệt.

> ⚠️ **Giới hạn**: Service Worker và PWA không hoạt động với `file://`. Dữ liệu IndexedDB vẫn hoạt động nhưng không cài như app được.

### Cách 3 — Cài như app (PWA)

Sau khi chạy bằng local server (Cách 1):
1. Chrome/Edge → menu → **Install FastMark**
2. App xuất hiện trong Start Menu / Applications
3. Mở từ desktop → chạy như app native, offline 100%

---

## 📖 Hướng dẫn nhanh

### Bước 1 — Tạo đề thi

1. Vào **Thư viện đề thi** → **+ Tạo đề thi mới**
2. Nhập tên, môn, khối, năm
3. Tự động chuyển vào editor:
   - **Phần I**: 40 câu trắc nghiệm — chọn A/B/C/D, đặt điểm
   - **Phần II**: Đúng/Sai — chọn Đ/S cho từng ý, đặt thang điểm 1-4
   - **Phần III**: 12 câu trả lời ngắn — nhập đáp án, đặt điểm
4. Có thể tạo nhiều **mã đề** (101, 102, 103…) — mỗi mã có đáp án riêng
5. Auto-save sau mỗi 600ms

### Bước 2 — Căn chỉnh mẫu phiếu (**QUAN TRỌNG**)

1. Đặt ảnh `i1.png` (phiếu trả lời chuẩn) vào thư mục `assets/`
2. Vào **Định dạng phiếu**
3. Nhập tọa độ cho 5 vùng:
   - **SBD**: `x, y, w, h` của khối 6 cột × 10 hàng
   - **Mã đề**: 3 cột × 10 hàng
   - **Phần I**: 2 vùng (cột trái câu 1-20, cột phải câu 21-40)
   - **Phần II**: 2 vùng (hàng trên câu 1-8, hàng dưới câu 9-16)
   - **Phần III**: 2 vùng (hàng trên câu 1-6, hàng dưới câu 7-12)
4. Overlay màu cập nhật realtime → điều chỉnh đến khi khớp bubble thật
5. Nhấn **💾 Lưu**

**💡 Mẹo tìm tọa độ nhanh**:
- Mở `i1.png` bằng Paint/Photoshop
- Đo pixel của vùng bubble (VD: x=350, y=210, w=120, h=200)
- Kích thước ảnh thật: W=620, H=877 (đo bằng Inspect Element)
- Tính: `x = 350/620 = 0.565`, `y = 210/877 = 0.239`…

### Bước 3 — Chấm bài

**Chấm 1 phiếu**: Vào **Chấm online** → chọn đề + mã → upload ảnh → **🚀 Bắt đầu chấm**

**Chấm hàng loạt**: Vào **Chấm hàng loạt** → kéo thả nhiều ảnh → **🚀 Bắt đầu chấm**

Sau khi chấm:
- Xem dashboard với tổng điểm, 3 card phần
- Tab review để xem/sửa từng câu
- Nhập SBD → **💾 Lưu kết quả**

### Bước 4 — Xem kết quả & xuất báo cáo

- **Lịch sử chấm**: xem lại tất cả bài đã chấm, sửa, xoá, in phiếu điểm
- **Thống kê**: phổ điểm, câu khó/dễ, tỷ lệ đúng từng câu
- **Xuất Excel** (.xlsx hoặc CSV)
- **Xuất PDF** (phiếu cá nhân + báo cáo thống kê)

### Bước 5 — Quản lý lớp học (tuỳ chọn)

1. Vào **Quản lý lớp học** → **+ Tạo lớp học**
2. Import CSV: `SBD,Họ tên` (mỗi dòng 1 HS)
3. Khi xuất báo cáo → cột "Họ tên" tự động điền từ danh sách lớp

### Bước 6 — Sao lưu định kỳ (**RẤT QUAN TRỌNG**)

1. Vào **Cài đặt** → **💾 Tạo file backup**
2. File `.fastmark` tải về → **lưu vào USB / Google Drive / OneDrive**
3. Khi cần khôi phục → **📥 Chọn file backup**

> ⚠️ **Dữ liệu chỉ lưu trên máy này.** Nếu xoá cache trình duyệt / đổi máy, dữ liệu sẽ mất. **Hãy backup định kỳ!**

---

## ⌨️ Phím tắt

| Phím | Chức năng |
|---|---|
| `Ctrl + K` | Mở tìm kiếm toàn cục |
| `Ctrl + B` | Thu gọn/mở sidebar |
| `Ctrl + Shift + L` | Đổi giao diện Sáng/Tối |
| `ESC` | Đóng modal / search |

---

## 📁 Cấu trúc dự án

```
FastMark/
├── index.html
├── manifest.json
├── sw.js
├── README.md
├── assets/
│   ├── i1.png                 ← Ảnh phiếu mẫu
│   ├── icon-192.svg
│   ├── icon-512.svg
│   └── icon-maskable.svg
├── css/
│   ├── style.css              ← Design system
│   ├── modules.css            ← Answer key + Exam library
│   ├── modules2.css           ← Grade + Format
│   ├── modules3.css           ← Batch + History + Classes
│   ├── modules4.css           ← Reports + Regrade
│   └── modules5.css           ← Search + Check + Tests
└── js/
    ├── database.js            ← IndexedDB layer
    ├── settings.js            ← Theme + shortcuts
    ├── app.js                 ← Router + UI kit
    ├── answer-key.js          ← Editor đáp án + Set All
    ├── exam.js                ← Thư viện đề + mã đề
    ├── dashboard.js           ← Tổng quan
    ├── omr.js                 ← OMR engine (theo i1.png)
    ├── grading.js             ← Tính điểm
    ├── grade.js               ← Chấm đơn
    ├── format.js              ← Calibration
    ├── batch.js               ← Chấm hàng loạt
    ├── history.js             ← Lịch sử
    ├── classes.js             ← Lớp học
    ├── statistics.js          ← Thống kê
    ├── backup.js              ← Sao lưu + Settings
    ├── reports.js             ← Excel + PDF
    ├── regrade.js             ← Chấm lại + SBD trùng
    ├── app-check.js           ← Chẩn đoán
    ├── search.js              ← Global search
    └── test-suite.js          ← Test tự động
```

---

## 🧪 Test Suite

Vào route `#/test` (sidebar → **Test Suite**) → bấm **▶ Chạy tất cả test**.

Kiểm tra:
- Normalize đáp án số ngắn (âm, thập phân, leading zero)
- Tính điểm Phần I, II (scoring 1-4), III
- Xử lý uncertain/multi/blank
- Câu không có đáp án
- Template shape
- IndexedDB CRUD
- Backup export

---

## 🔧 Yêu cầu hệ thống

- **Trình duyệt**: Chrome 90+, Edge 90+, Firefox 88+, Safari 15+
- **Dung lượng**: ~50 MB (không tính ảnh phiếu đã chấm)
- **Hệ điều hành**: Windows, macOS, Linux

---

## ❓ FAQ

**Q: Dữ liệu lưu ở đâu?**
A: IndexedDB của trình duyệt. Mỗi trình duyệt có 1 DB riêng. Không upload cloud.

**Q: Chấm bao nhiêu phiếu thì nên backup?**
A: Sau mỗi buổi chấm (20-50 phiếu). File backup `.fastmark` có thể nặng vài chục MB nếu có nhiều ảnh.

**Q: Nhận diện sai nhiều, phải làm sao?**
A: 90% trường hợp là do **chưa calibrate** hoặc calibrate sai. Vào **Định dạng phiếu**, điều chỉnh overlay cho khớp bubble. Nếu ảnh chụp bị nghiêng/mờ → chụp lại.

**Q: Có thể sửa đáp án sau khi chấm xong không?**
A: Có. Trong **Lịch sử chấm** → mở bài → click câu → sửa. Hoặc sửa đáp án chuẩn trong editor → **🔄 Chấm lại** toàn bộ.

**Q: Làm sao để có Excel .xlsx thực thụ?**
A: Tải SheetJS về `vendor/xlsx.full.min.js`, thêm `<script>` vào `index.html`. Không có thì vẫn xuất được CSV (Excel mở bình thường).

---

## 📝 License

Personal use · Free to modify