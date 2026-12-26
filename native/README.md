# Mã nguồn native

Bản phát hành cá nhân sử dụng các thành phần cục bộ sau. Kho Git chỉ chứa mã nguồn cùng mô hình OCR công khai. Cần chuẩn bị runtime và dữ liệu riêng để đóng gói.

1. Cài dependencies và tạo từ điển theo README. Chạy `npm run overlay:build` tại thư mục gốc.
2. Dùng `native/windows/public/overlay.html` và `hibana-overlay/overlay.js`. Ghép CSS toàn cục của bản web với `hibana-overlay/overlay.css` theo thứ tự đó thành `overlay.css`. Đặt ba tệp cùng thư mục với `ocr`, `hibana-reading` và `kanji-details` trong vùng public của từng bản.
3. Tùy chọn Google Lens dùng tệp riêng `lens-client.json` với các trường LENS_CRUPLOAD_ENDPOINT, DEFAULT_USER_AGENT và DEFAULT_API_KEY. Sử dụng thông tin cấu hình của bạn, không commit khóa. Không có tệp này thì ưu tiên các bộ nhận diện offline.

## Windows x64

Dùng Electron 40.10.6, đặt nội dung `native/windows` trong `resources/app` cùng `dictionaries.sqlite` và cấu hình Lens nếu có. Đặt tài nguyên Chrome ScreenAI cho Windows x64 trong thư mục `screenai` bên cạnh main.cjs. Biên dịch `hibana-overlay/ScreenReader.cs` bằng csc.exe với `/platform:x64`, đặt ScreenReader.exe cạnh chrome_screen_ai.dll. Chạy Electron từ thư mục bản cài.

## Android

Dùng SDK 35, minSdk 26. Mã Java, manifest và res ở `native/android`. Tiến trình build tĩnh dùng `node native/android/capture.mjs <thư-mục-dự-án> <assets/site> <địa-chỉ-web-cục-bộ> <thư-mục-.next>` với máy chủ web production đang chạy. Kiểm tra capture-report.json, thêm facts.json vào site và chép lớp phủ vào site/public. Đặt mobile-bridge.js, dictionaries.sqlite và cấu hình Lens nếu có ở gốc assets. Đóng gói với aapt2, javac, D8, zipalign và apksigner. Dùng khóa ký riêng và giữ bản sao an toàn cho các lần cập nhật.

## Public Android package
Generate the open Jitendex and JLPT database with node scripts/setup-public-dictionaries.mjs jitendex.zip jlpt.zip assets/dictionaries.sqlite. Include public/dictionary-notices.txt; do not package Mazii, any Lens API configuration, or private keys. Preserve the existing application ID for compatibility. The manifest version is 3.5.2.

## OCR toolbar (3.5.2)
For the public Android build, set HIBANA_PUBLIC_APK=1, run npm run overlay:build, then run node scripts/test-android-ocr-toolbar.cjs from the project root. This DOM smoke test mocks frame acquisition and the worker; a real Android device test is still required.

## WebView MIME regression (3.5.3)
Compile AssetMime.java with tests/AssetMimeTest.java and run its main method. Then build the public overlay and run node scripts/test-android-ocr-browser.cjs from the project root (Playwright/Chromium or installed Edge, and Japanese fonts required; HIBANA_TEST_BROWSER can override the executable). Synthetic text only: reproduces the former octet-stream document download and checks HTML, native-ready, real progress and both OCR models on one image. This is not a phone MediaProjection test.

## OCR preloading and floating dictionary (3.5.4)
Select the OCR engine before scanning. Android keeps a hidden WebView and one ONNX model resident until OCR is stopped, clears the selected frame on dismissal, and does not capture during preload. The desktop runtime reuses its overlay window; the new ScreenReader helper can keep ScreenAI initialized, with fallback for the previous one-shot helper. Recompile ScreenReader.cs for Windows x64 before packaging ScreenAI. Run node scripts/test-ocr-warm-cache.cjs and node scripts/test-desktop-ocr-lifecycle.cjs from the project root. The dictionary popup can be dragged/resized with the header and resize handle; coordinates are constrained to the viewport.
