# Binance Structure Chart

Biểu đồ nến Binance thời gian thực, tự đánh dấu cấu trúc HH/HL/LH/LL, vẽ hỗ trợ/kháng cự và dự phóng vùng giá tiếp theo bằng nón xác suất. Ứng dụng chạy hoàn toàn trên trình duyệt: không cần backend, không cần API key.

Công nghệ: React, Vite, TypeScript, Tailwind CSS, TradingView Lightweight Charts.

## Chạy dự án

Cần Node.js 22 trở lên.

```bash
npm install
npm run dev       # mở http://localhost:5173
npm test          # kiểm thử module phân tích
npm run build     # kiểm tra kiểu và tạo bản production trong dist/
npm run preview   # xem thử bản production
```

## Deploy miễn phí

`dist/` là trang tĩnh, đặt ở đâu cũng chạy.

- **Vercel, Netlify, Cloudflare Pages:** kết nối repo Git, đặt lệnh build là `npm run build` và thư mục xuất là `dist`.
- **Netlify Drop:** chạy `npm run build` rồi kéo thả thư mục `dist` vào <https://app.netlify.com/drop>.
- **GitHub Pages (đang dùng):** mỗi lần đẩy code lên nhánh `main`, `.github/workflows/deploy.yml` tự chạy kiểm thử, build và cập nhật <https://ducquangle.github.io/chart_binance/>.

## Cấu trúc mã nguồn

| Thư mục | Vai trò |
| --- | --- |
| `src/services/` | Gọi REST và WebSocket của Binance, không biết gì về giao diện |
| `src/analysis/` | Thuật toán phân tích, TypeScript thuần, có kiểm thử |
| `src/config/intervals.ts` | Cấu hình từng khung thời gian |
| `src/analysis/longTerm.ts` | Trung bình 40 tuần và kết quả mua rồi giữ, dùng chung cho app và `research/` |
| `src/hooks/useKlines.ts` | Ghép lịch sử REST với luồng WebSocket thành một danh sách nến |
| `src/services/topCoins.ts` | Danh sách 50 coin giao dịch nhiều nhất 24 giờ (cặp USDT). Mã đuôi "B" bị coi là cổ phiếu token hóa; coin thật có đuôi này phải thêm vào `COINS_ENDING_IN_B` trong `src/config/coins.ts` |
| `src/components/` | Thanh công cụ, biểu đồ, bảng phân tích |
| `research/` | Script backtest và hiệu chỉnh nón trên dữ liệu Binance thật |
| `e2e/` | Kịch bản kiểm thử trên trình duyệt (không bắt buộc) |

## Hai chế độ

- **Ngắn hạn:** mọi khung thời gian, dự đoán hướng và gợi ý giá vào lệnh cả hai chiều mua/bán.
- **Spot dài hạn:** khung 1d, 1 tuần, 1 tháng, dành cho người mua rồi giữ. Không có lệnh bán khống. Có đường dự đoán dài hạn màu tím, xu hướng theo trung bình 40 tuần, kết quả nếu trước đây mua rồi giữ 1, 2, 4 năm (mua một lần hoặc mua đều mỗi tuần), và khoảng cách tới đỉnh cao nhất.

## Khung thời gian

| Khung nến | Dự phóng tới |
| --- | --- |
| 15m, 1h, 4h, 1d | 24 nến (6 giờ, 24 giờ, 4 ngày, 24 ngày) |
| 1 tuần | 24 tuần |
| 1 tháng | 12 tháng |

Khung tháng dùng thang giá log.

Khung tuần và tháng có quá ít dữ liệu để đo độ chính xác riêng cho từng cặp coin. Kiểm tra gộp 10 coin (`research/long-horizon.ts`) cho thấy vùng 50% và 80% chứa giá 50% và 83% sau 24 tuần, 52% và 88% sau 12 tháng.

## Thuật toán

1. **Đỉnh/đáy:** một nến là đỉnh khi giá cao nhất của nó vượt N nến mỗi bên (đáy thì ngược lại). Mặc định N = 5, đổi được trên thanh công cụ. Chỉ xét nến đã đóng, nên một đỉnh/đáy chỉ xuất hiện sau khi có thêm N nến đóng cửa.
2. **Nhãn:** so với đỉnh/đáy liền trước. Đỉnh cao hơn là HH, còn lại là LH. Đáy thấp hơn là LL, còn lại là HL.
3. **Xu hướng:** HH và HL là tăng, LH và LL là giảm, các trường hợp khác là sideway.
4. **Kháng cự, hỗ trợ:** đỉnh gần nhất nằm trên giá hiện tại và đáy gần nhất nằm dưới giá hiện tại, tính theo khoảng cách giá.
5. **Nón xác suất:** tâm là giá hiện tại, độ rộng bằng hệ số × độ lệch chuẩn log-return của 300 nến gần nhất × căn bậc hai số nến. Hệ số 0,50 cho mức 50% và 1,11 cho mức 80%.
6. **Đường dự đoán tăng/giảm theo HH/HL (nét đứt đậm):**
   - Có xu hướng: hướng tới đỉnh/đáy cũ gần nhất cách giá từ 1 đến 5 ATR. Nếu không có, dùng độ dốc trung bình của 2 đỉnh và 2 đáy gần nhất.
   - Sideway: vẽ cả hai kịch bản. Giá chạm biên rồi đi tiếp một đoạn bằng chiều cao vùng giá (tối thiểu 1, tối đa 5 ATR).

7. **Gợi ý giá vào lệnh:** xu hướng tăng thì chờ mua ở hỗ trợ, giảm thì chờ bán ở kháng cự, sideway thì cả hai. Cắt lỗ cách giá vào 2 ATR. Chốt lời ở mục tiêu dự đoán, hoặc ở đầu kia của vùng giá khi sideway. Chỉ hiện khi lãi/rủi ro sau phí (0,1% mỗi chiều) từ 1 trở lên và cấu trúc chưa bị phá.

> **Quy tắc vào lệnh này lỗ trong quá khứ.** Thử trên 8 coin ở khung 15m, 1h, 4h, 1d (1.926 lệnh khớp): 40% có lãi, trung bình lỗ 0,15 lần số tiền rủi ro mỗi lệnh sau phí (±0,06). Chạy lại bằng `node research/trade-plan.ts`.

ATR là biên độ dao động trung bình của 14 nến gần nhất. Các ngưỡng nằm ở đầu file `src/analysis/marketStructure.ts`.

### Nên tin nón hay đường dự đoán hướng

Backtest trên BTC, ETH, SOL, BNB ở cả 4 khung giờ (3.844 mốc) cho thấy không cách đoán hướng nào khác biệt rõ với 50%. Riêng HH/HL đúng hướng 47,9% ±2,7%. Ngược lại, độ rộng dao động dự báo được: hệ số nón tính từ nửa dữ liệu cũ của 8 coin cho độ phủ 49,9% và 80,7% trên nửa dữ liệu mới. Bảng phân tích đo lại các tỷ lệ này cho từng cặp coin, từ khoảng 3.000 nến gần nhất.

```bash
node research/backtest.ts     # so sánh các cách dự phóng
node research/calibrate.ts    # tính lại hệ số nón
node research/long-horizon.ts # kiểm tra nón ở khung tuần và tháng
```

### Giữ dài hạn: số liệu nói gì

Đo trên nến tuần của 597 coin có cặp USDT, gồm 202 coin đã ngừng giao dịch (`node research/long-term.ts`, tháng 12/2026):

| | Giữ 1 năm có lãi | Mức giữa | Giữ 4 năm có lãi | Mức giữa |
| --- | --- | --- | --- | --- |
| BTC | 63% | +36% | 100% | +256% |
| ETH | 52% | +5% | 87% | +455% |
| 566 coin khác (386 coin với 4 năm) | 28% | -44% | 19% | -80% |

- **Mua đều mỗi tuần** làm lần tệ nhất đỡ tệ hơn, đổi lại mức lãi giữa thấp hơn với BTC và ETH.
- **Trung bình 40 tuần** (giữ khi tuần đóng trên, đứng ngoài khi đóng dưới): vốn sụt ít hơn giữ nguyên ở mọi độ dài đã thử, từ 20 đến 60 tuần. Lời hơn thì không chắc: ETH với 50 và 60 tuần kém hơn giữ nguyên, và chỉ 17% số coin khác có lãi khi theo quy tắc.
- Các khoảng giữ chồng lên nhau và BTC, ETH chỉ trải qua vài chu kỳ, nên đây không phải xác suất cho tương lai.

### Đường dự đoán dài hạn (màu tím)

Đường này đi tiếp từ giá hiện tại với **một nửa tốc độ tăng/giảm trung bình** kể từ khi coin lên Binance. `research/long-forecast.ts` so 8 cách vẽ trên 538 coin, trước 4, 24 và 52 tuần. Không cách nào hơn rõ rệt so với "giá đứng yên". Cách được chọn có sai số thấp ổn định nhất, bằng 0,97 đến 1,05 lần sai số của "đứng yên" tùy nhóm coin và khoảng thời gian.

Trước 24 tuần, đường này đúng hướng 44% (±21) với BTC và ETH, 60% (±11) với các coin khác đang giao dịch. Con số 60% không phải là giỏi: 71% số lần các coin đó giảm giá, nên luôn đoán "giảm" còn đúng nhiều hơn.

Các script này cần Node.js 22.18 trở lên để chạy thẳng TypeScript.

## Khi mất kết nối

- **REST lỗi (CORS, DNS, bị chặn):** lần lượt thử `api.binance.com`, `api-gcp.binance.com`, `data-api.binance.vision`.
- **WebSocket rớt:** tự nối lại với thời gian chờ tăng dần tới 30 giây và đổi host. Trong lúc đó dữ liệu được cập nhật qua REST mỗi 10 giây.
- **Hụt nến:** tự tải lại lịch sử để lấp chỗ trống.
- **Bị giới hạn tần suất:** ngừng gọi 1 phút rồi thử lại.

## Kiểm thử trên trình duyệt

Cần Python và Playwright (`pip install playwright && playwright install chromium`).

```bash
npx vite --port 5199 --strictPort
python3 e2e/live.py e2e/output    # dữ liệu Binance thật, gồm các ca mất mạng
python3 e2e/mock.py e2e/output    # dữ liệu giả lập: sideway, sang nến mới, hụt nến
python3 e2e/topcoins.py e2e/output # danh sách top coin trên máy tính, máy tính bảng, điện thoại
python3 e2e/longterm.py e2e/output # chế độ Spot dài hạn
python3 e2e/retry.py              # tải lịch sử dài lỗi rồi tự thử lại
```

## Miễn trừ trách nhiệm

Kết quả do thuật toán tự động tạo ra, chỉ mang tính tham khảo kỹ thuật và không phải lời khuyên đầu tư.
