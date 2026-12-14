# Hades Race — Đua Tàu Phản Lực 3D Online

Game đua tàu phản lực 3D phong cách cel-shaded viền mực, chạy trực tiếp trên trình duyệt và **chơi Online với bạn bè qua GitHub Pages** (không cần server riêng nhờ WebRTC/PeerJS).

## Tính năng nổi bật

- **Đồ họa Cel-Shaded + Viền Mực 3D**: Tàu Podracer hai động cơ phản lực nối bằng tia năng lượng, khăn choàng đỏ bay theo gió, tượng đá khổng lồ, mái vòm cổ đại, và vòng tròn Sky Halo.
- **4 Chặng Địa Hình Khác Nhau Trên 1 Đường Đua**:
  1. **Hẻm Núi Tượng Đá (Colossus Canyon)**: Cát nén ổn định, tượng cổ khổng lồ.
  2. **Thác Đá Gồ Ghề (Boulder Rapids)**: Mấp mô gợn sóng mạnh — tàu rung lắc dữ dội, dễ nảy lên không trung.
  3. **Hồ Muối Trơn Trượt (Moon Salt Lake)**: Mặt muối nứt cực trơn — dễ văng đuôi khi cua gắt, hỗ trợ **Drift mượt để tích Nitro**.
  4. **Cống Cổ & Vũng Dầu (Dry Canal Ruins)**: Hành lang hẹp nhiều cột đá, tia laser quét định kỳ và vũng dầu trơn.
- **Trang Bị Chiến Đấu Trước Trận**:
  - **Khung & Giáp**: Cản Gai Đâm Húc / Giáp Phản Lực / Khung Siêu Nhẹ.
  - **Vũ Khí (`SPACE` / `F`)**: Pháo Ion Kép / Lưỡi Cưa Plasma Hông / Xung EMP Tầm Gần.
  - **Động Cơ**: Tuabin Quá Tải / Cân Bằng Gyro (giảm rung & tăng bám) / Mag-Drift.
- **Thẻ Thưởng & Bẫy Trên Đường Đua**:
  - Nhặt tối đa 2 Thẻ Thưởng (`1`/`Q` và `2`/`E`): *Siêu Tăng Tốc*, *Khiên Năng Lượng*, *Tên Lửa Tầm Nhiệt*, *Sửa Chữa Nano*, *Thả Bẫy Phía Sau*, *Hút Tốc Độ EMP*.
  - Cẩn thận với **Mìn Xung Điện**, **Vũng Dầu Trơn**, **Tia Laser Cổ**, và **Mạch Phun Nhiệt**.
- **Chơi Online Không Cần Backend**: Tạo phòng lấy mã 5 ký tự hoặc gửi thẳng link `?room=MÃ_PHÒNG` cho bạn bè cùng đua (tối đa 6 tàu, có thể bật thêm AI Bots).

## Điều khiển

- `W` / `↑`: Tăng ga
- `S` / `↓`: Phanh / Hỗ trợ bẻ cua Drift
- `A` / `D` hoặc `←` / `→`: Lái trái / phải
- `Shift`: Đốt Nitro
- `Space` / `F`: Bắn vũ khí trang bị
- `1` / `Q` và `2` / `E` (hoặc bấm trực tiếp vào ô thẻ): Kích hoạt Thẻ Thưởng

## Chạy thử trên máy tính

Mở file `chay-game.bat` (hoặc chạy `python -m http.server 8080` trong thư mục `pod-racer-3d`), sau đó truy cập `http://localhost:8080`.

## Đẩy lên GitHub để chơi Online qua Web

1. Tạo một repository mới trên GitHub (ví dụ `pod-racer-3d`).
2. Đẩy toàn bộ nội dung trong thư mục `pod-racer-3d` lên nhánh `main`:
   ```bash
   cd pod-racer-3d
   git init
   git add .
   git commit -m "Initial Hades Race 3D"
   git branch -M main
   git remote add origin https://github.com/<TEN_GITHUB>/<REPO>.git
   git push -u origin main
   ```
3. Vào **Settings → Pages** trên GitHub repo → chọn **Source: Deploy from a branch** → chọn `main` / `/ (root)` → bấm **Save**.
4. Sau 1–2 phút, mở link `https://<TEN_GITHUB>.github.io/<REPO>/`, bấm **Tạo Phòng Online**, copy link mời gửi bạn bè là chơi chung ngay!
