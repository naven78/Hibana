# Hibana

Ứng dụng học tiếng Nhật với giao diện Việt và Anh, luyện kana, kanji, từ vựng, lưu tiến độ JSON và tra cứu nhiều từ điển. Lớp phủ OCR trên Windows và Android dùng chung cửa sổ tra từ.

## Demo giao diện

Ảnh chụp từ giao diện Hibana 3.5.4 đang chạy với dữ liệu công khai. [Tải APK Android tại Releases](https://github.com/naven78/Hibana/releases).

### Trang chủ

![Trang chủ Hibana trên PC](docs/screenshots/home.png)

### Học tập và từ điển

| Bảng chữ Kana | Hán tự theo cấp độ JLPT |
| :---: | :---: |
| ![Bảng chữ Kana](docs/screenshots/kana.png) | ![Bài học Hán tự](docs/screenshots/kanji.png) |
| **Tra từ vựng** | **Tiến độ học tập** |
| ![Cửa sổ tra từ vựng](docs/screenshots/vocabulary-lookup.png) | ![Thống kê và sao lưu](docs/screenshots/progress.png) |

### OCR và cửa sổ tra từ nổi

Chọn model PaddleOCR offline trước khi quét; bấm vào từ được nhận diện để tra cứu. Popup có thể kéo và thay đổi kích thước. Ảnh dưới minh họa lớp phủ thật đang xử lý văn bản mẫu bằng Manga OCR; không phải ảnh chụp màn hình cá nhân.

| Chọn model OCR | Tra từ sau khi nhận diện |
| :---: | :---: |
| ![Chọn model OCR](docs/screenshots/ocr-models.png) | ![OCR tra từ và popup nổi](docs/screenshots/ocr-dictionary-floating.png) |

### Giao diện điện thoại

<p align="center">
  <img src="docs/screenshots/mobile-home.png" width="290" alt="Giao diện Hibana ở kích thước màn hình điện thoại" />
</p>

*Giao diện điện thoại được chụp bằng chế độ mô phỏng kích thước màn hình trong trình duyệt. Bản công khai sử dụng Jitendex và JLPT Level; có thể nhập thêm từ điển tiếng Việt riêng.*


## Chạy web

Dùng Node.js 24 LTS hoặc Node.js 26 cùng npm. Tại thư mục gốc, chạy

```sh
npm ci
npm run dev
```

Mở http://localhost:3000. Trên Windows có thể chạy `Chay-Hibana.bat`. Nút OCR nổi trên ứng dụng khác cần bản native.

## Cài ba từ điển mặc định

Chuẩn bị ba gói Yomitan ZIP của bạn theo thứ tự Mazii (Vietnamese), Jitendex và JLPT Level. Sau khi cài dependencies, chạy lệnh sau trong PowerShell, thay đường dẫn nếu cần.

```powershell
npm run dict:setup -- "$HOME\Downloads\mazii_yomitan.zip" "$HOME\Downloads\jitendex-yomitan.zip" "$HOME\Downloads\yomitan_jlptlevel.zip"
```

Lệnh tạo `.local-dictionary/dictionaries.sqlite` và bổ sung Hán Việt vào dữ liệu Hán tự cục bộ. Khi cập nhật, tắt app trước khi chạy lại. Từ điển nhập qua cửa sổ Quản lý được lưu riêng trong trình duyệt. Nếu chưa có bộ ZIP, bạn vẫn có thể luyện tập và nhập từng từ điển.

Kho mã nguồn không chứa dữ liệu ba từ điển, khóa ký APK, thông tin đăng nhập, lịch sử học hoặc tệp sao lưu. Hãy giữ các tệp đó bên ngoài Git. Dữ liệu Hán tự sinh ra trong thư mục public có thể được đọc qua máy chủ web. Chỉ chạy trên máy cá nhân khi dùng từ điển riêng.

## OCR

- `public/ocr` có PaddleOCR v5 và PP-OCRv6 Manga để chạy offline.
- `npm run overlay:build` biên dịch giao diện tra từ dùng chung. Xem [ghi chú native](native/README.md) để biết các thành phần cần cho bản cài.
- Windows hỗ trợ Chrome ScreenAI cục bộ. Chọn Google Lens và xác nhận sẽ gửi ảnh màn hình hiện tại tới Google. Tính năng này cần cấu hình riêng.

## Nguồn và giấy phép

Hibana được phân phối theo [GNU AGPL v3](LICENSE.md). Xem [ghi công nguồn riêng](NOTICE.md). Xem thông tin nguồn trong [dữ liệu Kanji](public/kanji-details/credits.txt), [kuromoji](public/hibana-reading/NOTICE.md), [PaddleOCR](public/ocr/NOTICE.txt), [PP-OCRv6 Manga](public/ocr/Manga-NOTICE.txt) và [Lens](public/ocr/Lens-NOTICE.txt). Các thành phần bên thứ ba giữ giấy phép riêng.

## Kiểm tra bản nguồn

- Next.js 16.5.2; `npm run build` đã thành công trong bản sao kiểm thử.
- Kiểm tra HTTP cục bộ: trang chủ, healthcheck và tra một từ mẫu qua ba từ điển mặc định đã chạy.
- Bộ test tổng chưa xanh: 1208 đạt, 46 lỗi, 1 bỏ qua (Node.js 26; tắt Web Storage thử nghiệm của Node để chạy jsdom). Không coi đây là bản đã kiểm thử đầy đủ trên Android hoặc Windows native.
- Các gói APK/ZIP chứa từ điển chỉ dùng cục bộ. Không đưa dữ liệu từ điển hoặc thông tin ký APK lên GitHub khi chưa xác minh quyền phân phối.
