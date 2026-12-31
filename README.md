# InterpoolSMP Wiki (GitHub Pages)

Trang Wiki tĩnh thuần **HTML5 / CSS3 / Vanilla JS** (không cần backend), phản ánh chính xác cấu hình **InterpoolSMP — PaperMC 1.21.11**.

## Đồng bộ dữ liệu từ cấu hình server

Chạy lệnh sau tại thư mục gốc dự án sau mỗi lần chỉnh sửa `server/plugins/` hoặc `server/commands.yml`:

```powershell
python scripts/sync_wiki_v2.py
```

Script chỉ dùng thư viện chuẩn Python và tự cập nhật 6 file JSON trong `wiki/data/`:
- `server-info.json`
- `skills.json`
- `quests.json`
- `minechests.json`
- `features.json`
- `commands.json`

## Cấu hình địa chỉ IP trực tiếp

Chỉnh giá trị `WIKI_CONFIG.SERVER_IP` (và `BEDROCK_PORT` nếu mở Crossplay) trong `wiki/js/app.js`.

## Lưu ý tách biệt Deploy

Thư mục `wiki/` **chỉ** dùng để triển khai lên **GitHub Pages**, tuyệt đối không tải lên hosting PikaMC (`scripts/pack_pikamc_deploy.py` đã tự động loại trừ).
