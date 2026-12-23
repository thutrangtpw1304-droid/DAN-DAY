# 🧵 HƯỚNG DẪN VẬN HÀNH — GAME NGHỆ THUẬT ĐAN DÂY (TIKTOK LIVE)

Thư mục dự án: `D:\UNG DUNG\GAME LIVETREAM TIKTOK\GAME Nghệ thuật Đan Dây`

---

## 1. Cấu trúc các file trong thư mục
* `CHAY_GAME.bat` — **Nháy đúp vào file này để khởi động game** (tự bật server + mở Bảng Điều Khiển).
* `.env` — Lưu sẵn **EulerStream API Key** của bạn và cổng chạy (`PORT=3000`).
* `server.js` — Máy chủ local kết nối TikTok Live, tải ảnh avatar không bị lỗi CORS, và quản lý hàng đợi ưu tiên (VIP → Quà nhỏ → Comment).
* `public/index.html` — **Màn hình Game 9:16** để nhúng lên TikTok LIVE Studio hoặc OBS.
* `public/control.html` — **Bảng Điều Khiển Streamer** để nhập tên kênh, cấu hình luật chơi, và test thử.
* `public/string-art-worker.js` — Thuật toán đan dây String Art chạy đa luồng (Web Worker), giữ 60 FPS mượt mà.

---

## 2. Quy trình vận hành từng bước (Chuẩn Livestream)

### Bước 1: Khởi động Game
1. Vào thư mục `D:\UNG DUNG\GAME LIVETREAM TIKTOK\GAME Nghệ thuật Đan Dây`.
2. Nháy đúp chuột vào file **`CHAY_GAME.bat`**.
3. Một cửa sổ màu đen (Server) sẽ hiện lên — **giữ nguyên cửa sổ này, KHÔNG TẮT** trong suốt buổi Live.
4. Sau 3 giây, máy sẽ tự mở **2 cửa sổ App độc lập** (không có thanh địa chỉ web):
   * **Cửa sổ Game 9:16** (`http://localhost:3000`) — có cuộn chỉ quay, âm thanh kéo chỉ & giọng đọc Tiếng Việt.
   * **Cửa sổ Bảng Điều Khiển** (`http://localhost:3000/control.html`).

### Bước 2: Test thử trước khi lên sóng (Không cần mở Live)
1. Trên Bảng Điều Khiển, bấm nút **📺 Mở Màn Hình Game (9:16)** (mở `http://localhost:3000`).
2. Quay lại Bảng Điều Khiển, bấm thử các nút ở mục **2. Test nhanh**:
   * **💬 Giả lập Comment** → Vẽ chỉ đen cổ điển.
   * **🌹 Giả lập Hoa Hồng** → Chen lên trên Comment thường + vẽ nét hơn.
   * **👑 Giả lập Quà VIP** → Khung vàng + nền đen + đan **Chỉ Vàng Hoàng Gia** siêu nét + pháo hoa.
   * Hoặc chọn 1 ảnh chân dung bất kỳ trên máy tính rồi bấm **Đan ảnh này** để kiểm tra độ sắc nét!
3. Chỉnh tốc độ đan, số cây đinh (mặc định `200 đinh`, muốn nhanh hơn chọn `180`, muốn cực nét chọn `240`) và bấm **💾 Lưu & Áp dụng cấu hình**.

### Bước 3: Đưa Game lên TikTok LIVE Studio (hoặc OBS Studio)
> **Cách tốt nhất là dùng Nguồn Liên kết / Browser Source** để nét 100%, đúng khung dọc 9:16, không bị vướng chuột hay cửa sổ khác.

#### Trên TikTok LIVE Studio:
1. Chọn bố cục khung dọc **9:16 (1080 × 1920)**.
2. Bấm **Thêm nguồn (Add Source)** → chọn **Liên kết (Link / Browser)**.
3. Nhập URL: `http://localhost:3000`
4. Đặt kích thước: **Rộng (Width): `1080`** — **Cao (Height): `1920`**.
5. Kéo vừa khít màn hình Live. *(Nếu muốn nghe tiếng ASMR đan dây, nhớ bật tùy chọn thu âm thanh từ nguồn Link/Browser hoặc bật âm thanh desktop).*

#### Trên OBS Studio:
1. Bấm dấu **`+`** ở mục **Sources** → chọn **Browser**.
2. URL: `http://localhost:3000`
3. Width: `1080`, Height: `1920`, tích chọn **Control audio via OBS** (nếu muốn chỉnh âm lượng ASMR riêng trong OBS).

### Bước 4: Bắt đầu Live và Kết nối TikTok
1. Bấm **Phát LIVE (Go Live)** trên TikTok LIVE Studio / điện thoại trước.
2. Quay lại **Bảng Điều Khiển** (`http://localhost:3000/control.html`):
   * Nhập **ID kênh TikTok** của bạn vào ô **ID Kênh TikTok đang Live** (ví dụ kênh là `@shopveanh` thì chỉ cần gõ `shopveanh`).
   * Ô **EulerStream API Key** đã được nạp sẵn key của bạn (`euler_Dsi0...`).
   * Bấm **🔌 Kết nối TikTok Live**.
3. Khi thấy dòng chữ xanh **`🟢 ĐANG KẾT NỐI LIVE: @tenkenh`** là thành công! Mọi comment và quà tặng sẽ tự động bắt avatar đưa vào hàng đợi đan dây.

---

## 3. Mẹo kéo tương tác & giữ chân người xem trên Live
* **Khi mới mở Live còn ít người:** Tích bật **Tự vẽ Demo khi trống** ở mục 3 để khung tranh luôn có dây đan chuyển động thu hút người lướt ngang dừng lại.
* **Khi phòng đông (nhiều comment quá):** Nhập từ khóa vào ô **Từ khóa Comment** (ví dụ `#ve`) hoặc tăng tốc độ đan (`drawSpeed` từ `28` lên `45`) để vẽ nhanh hơn.
* **Kích thích tặng quà:**
  * Để mốc **Quà tối thiểu = 1 xu** (Hoa hồng) để khán giả dễ dàng tặng quà chen hàng.
  * Để mốc **Quà VIP = 10 xu** (hoặc 20–50 xu tùy kênh) và có thể bật **Quà VIP cắt ngang lượt thường** để ai tặng quà to được lên sóng ngay lập tức bằng **Chỉ Vàng Hoàng Gia**!

---

## 4. Xử lý lỗi thường gặp
* **Báo lỗi "Kênh hiện CHƯA BẬT LIVESTREAM":** Phải bấm Phát Live trên TikTok trước rồi mới bấm Kết nối trong Bảng Điều Khiển.
* **Không nghe thấy tiếng đan dây ASMR:** Trên màn hình Game (`http://localhost:3000`), bấm chuột 1 lần vào nút *"Bấm 1 lần để bật âm thanh"* (do trình duyệt chặn tự phát âm thanh khi chưa click), hoặc bật trong TikTok LIVE Studio.
* **Cổng 3000 bị trùng với phần mềm khác:** Mở file `.env` bằng Notepad, sửa `PORT=3000` thành `PORT=3005`, lưu lại rồi chạy lại `CHAY_GAME.bat` (lúc này link sẽ là `http://localhost:3005`).
