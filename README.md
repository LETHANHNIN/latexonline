# LatexRenderer (Windows Desktop - Tauri v2 + Rust + React)

Ứng dụng biên dịch LaTeX giao diện 3 cột (Cây thư mục | Code Editor | PDF Preview), nhúng sẵn **Tectonic** để không cần cài MiKTeX.

## Hướng dẫn chạy & đóng gói (.exe / .msi)

1. Cài đặt môi trường trên Windows:
   - Rust (`rustup-init.exe`)
   - Node.js (LTS)
   - Visual Studio Build Tools (chọn *Desktop development with C++*)
2. Đặt file `tectonic-x86_64-pc-windows-msvc.exe` vào thư mục `src-tauri/binaries/` (xem `src-tauri/binaries/README.txt`).
3. Mở terminal tại thư mục dự án và chạy:
   ```bash
   npm install
   npm run tauri dev
   ```
4. Đóng gói file cài đặt Windows:
   ```bash
   npm run tauri build
   ```
   File cài đặt `.exe` và `.msi` sẽ nằm trong `src-tauri/target/release/bundle/`.
