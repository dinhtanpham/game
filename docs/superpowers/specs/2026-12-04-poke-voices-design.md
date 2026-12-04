# Kadoma Stories: Poke cho mọi nhân vật lên tiếng, hai nút Normal / Phá cách

Ngày: 2026-12-04. Phạm vi: chế độ đi bộ (`src/explore`), các tình huống trong ca ở FamilyMart Furukawachō.
Chế độ xe đạp (`/?mode=bike`) không đổi.

## 1. Ý định và lý do

Tác giả muốn các tình huống trong ca **không còn cố định**. Thay cho thẻ liệt kê sẵn 2–3 cách làm, người chơi chỉ chọn
**Normal** hoặc **Phá cách**; còn cụ thể nói gì, làm trò gì thì **Poke** nghĩ ra, mỗi lần một khác. Mọi nhân vật trong tình
huống (cô ấy, khách, quản lý, đồng nghiệp) đều **nói thành tiếng bằng tiếng Nhật**, theo giọng sất xược, láo lỉnh của Poke,
con bot tác giả đã tạo trên Devin.

Poke trên Devin không gọi trực tiếp được trong lúc chơi (webhook một chiều, trả lời mất hàng chục giây tới vài phút; khóa
bí mật không được nằm trong trang web tĩnh). Vì vậy "Poke trong game" là **một mô hình AI được dặn đóng vai Poke**, chạy
qua một máy chủ nhỏ, cộng với **kho lời thoại viết sẵn theo giọng Poke** để game không bao giờ im lặng.

## 2. Mục tiêu, ngoài phạm vi, điều cấm kỵ

### Mục tiêu

1. Thẻ tình huống có đúng hai nút: **Normal** (làm đúng, nhịn) và **Phá cách** (làm bậy).
2. Mỗi lần một tình huống xảy ra, lời thoại và trò quậy là mới, do AI đóng vai Poke tạo ra khi có mạng.
3. Mọi lời thoại trong tình huống được đọc to bằng tiếng Nhật, mỗi nhân vật một giọng khác nhau.
4. Mất mạng, AI chậm hoặc máy chủ lỗi thì game dùng kho câu viết sẵn, không chờ, không báo lỗi.
5. Luật cũ vẫn giữ: Normal làm thanh Uất ức tăng, Phá cách làm giảm và thêm sao, không bao giờ trừ lương.

### Ngoài phạm vi

- Trò chuyện tự do bằng giọng nói (người chơi nói vào micro). Chỉ có hai nút.
- Nhúng thẳng con bot Poke trên app.devin.ai vào game.
- Giọng đọc trả phí (ElevenLabs và các dịch vụ tương tự). Dùng giọng đọc có sẵn của trình duyệt.
- Lời thoại của khách đi đường, hàng xóm, cửa hàng khác ngoài FamilyMart Furukawachō.

### Điều cấm kỵ

- **Không bao giờ bán rượu bia, thuốc lá cho trẻ chưa đủ 20 tuổi**, kể cả khi AI "nghĩ ra" như thế. Game kiểm tra lại kết
  quả của AI và bỏ những gì vi phạm.
- Không bạo lực thật, không tục tĩu nặng, không tên người thật. Quản lý vẫn chỉ là 店長.
- Không phạt cô ấy: AI không quyết định tiền lương hay mất việc. Con số Uất ức và sao do game giới hạn trong khoảng cho phép.
- Không để người chơi phải chờ: quá 4 giây thì dùng câu viết sẵn.
- Không để lộ khóa API trong trang web.

## 3. Ràng buộc

- TypeScript strict, Vite. Không thêm thư viện vào game. Máy chủ gọi AI bằng `fetch`, cũng không thêm thư viện.
- Giọng đọc: Web Speech API (`speechSynthesis`, giọng `ja-JP`). Mỗi trình duyệt, mỗi điện thoại có giọng khác nhau; máy
  không có giọng tiếng Nhật thì chỉ hiện chữ.
- Logic tách khỏi DOM để test bằng `node --test`. `npm test` và `npm run build` phải sạch.
- Nút tắt tiếng hiện có tắt luôn giọng đọc.

## 4. Các cách đã cân nhắc

| Cách | Mô tả | Được | Mất |
|---|---|---|---|
| A | Chỉ dùng AI thật qua máy chủ | Luôn mới | Mất mạng là im lặng; chờ mỗi lần |
| B | Chỉ dùng kho câu Poke viết sẵn | Không máy chủ, tức thì | Lặp lại khi chơi lâu |
| **C (đã chọn)** | AI khi có mạng, kho câu khi không | Mới mà không bao giờ hỏng nhịp | Nhiều việc nhất |

Tác giả chọn **C**, và chọn **Poke đóng tất cả nhân vật** (không chỉ cô ấy, không phải giọng nói trong đầu).

## 5. Cách hoạt động

### 5.1 Luồng một tình huống

1. Tình huống xảy ra (dấu "!" như hiện tại). Ngay lúc đó game gửi một yêu cầu tới máy chủ Poke, trong lúc cô ấy còn đi tới.
2. Poke trả về **một lần cho cả hai nhánh**: câu mở đầu của nhân vật, nhánh Normal và nhánh Phá cách. Mỗi nhánh là vài câu
   thoại qua lại (cô ấy, người kia, có thể thêm người thứ ba như quản lý chen vào) và một hành động trong danh sách cho phép.
3. Cô ấy bấm F: nhân vật đọc câu mở đầu, thẻ hiện hai nút **Normal / Phá cách**.
4. Bấm một nút: các câu của nhánh đó được đọc lần lượt, mỗi câu hiện phụ đề; cô ấy làm động tác tương ứng; thanh Uất ức và
   sao thay đổi như hiện tại.
5. Nếu tới lúc cô ấy bấm F mà Poke chưa trả lời, hoặc lỗi: dùng kho câu viết sẵn của tình huống đó, chọn ngẫu nhiên.

### 5.2 Poke trả về gì

Một JSON theo khuôn cố định, game kiểm tra từng trường:

```json
{
  "opening": { "speaker": "customer", "tone": "angry", "ja": "早くしてよ！急いでるんだから！", "vi": "Nhanh lên! Tôi đang vội!" },
  "normal":  { "lines": [ { "speaker": "her", "ja": "…", "vi": "…" } ], "gesture": "scan" },
  "wild":    { "lines": [ … ], "gesture": "scan", "effect": null, "handsOver": "nothing" }
}
```

- `speaker` thuộc `her | customer | manager | clerk`; `gesture` thuộc danh sách động tác sẵn có; `effect` thuộc
  `punchOut | freeForAll | null`; `handsOver` (chỉ ở tình huống kiểm tra tuổi) thuộc danh sách hiện có.
- Với khách chưa đủ tuổi, `handsOver` chỉ được là `tea`, `candy` hoặc `nothing`. Sai khuôn hoặc vi phạm thì bỏ cả câu trả
  lời và dùng kho câu viết sẵn.
- Mỗi nhánh tối đa 4 câu, mỗi câu tối đa khoảng 60 ký tự tiếng Nhật, để đọc xong trong vài giây.
- Con số: Normal tăng Uất ức 5–8, Phá cách giảm 10–25 và thêm 1–2 sao, do **game** chọn theo tình huống, không do AI.

### 5.3 Poke biết gì khi nghĩ

Máy chủ gửi cho AI: lời dặn đóng vai Poke (giọng sất xược, láo lỉnh, hài kiểu hoạt hình, nói tiếng Nhật thân mật, kèm
bản dịch tiếng Việt ngắn), các điều cấm kỵ ở mục 2, và về tình huống: số thứ tự, ai gây chuyện, kiểu khách, câu tóm tắt
tình huống (lấy từ `SITUATIONS`), giờ trong game, thanh Uất ức, số sao và 3 trò quậy gần nhất để tránh lặp.

### 5.4 Giọng nói

- **Giọng tùy theo câu** (tác giả chọn): mỗi câu Poke trả về có thêm `tone` thuộc `normal | angry | sarcastic | happy |
  scared | whisper | shout`. Game đổi cao độ, tốc độ, âm lượng theo `tone` (gắt thì nhanh và cao, mỉa thì chậm và kéo dài,
  thì thầm thì nhỏ, hét thì to và nhanh). Nền giọng vẫn theo người nói (cô ấy trong trẻo, quản lý trầm, bà cụ chậm, học
  sinh cao), chọn trong các giọng `ja-JP` máy có; máy có nhiều giọng thì mỗi người một giọng khác.
- Các câu đọc nối nhau. Trong lúc đọc, thẻ đã đóng và game chạy tiếp; câu mới bắt đầu thì câu cũ dừng.
- Phụ đề hiện ở giữa phía dưới màn hình: tên người nói, câu tiếng Nhật, bản dịch tiếng Việt nhỏ hơn.
- Ngoài tình huống, thêm tiếng cho: thẻ bị bắt (quản lý), cuộc gọi lúc 08:30 và tin nhắn thoại khi bỏ ca. Các câu này dùng
  kho câu viết sẵn, không gọi AI.

### 5.5 Kho câu viết sẵn

Với mỗi tình huống trong 18 tình huống: câu mở đầu, ít nhất 3 biến thể Normal và 3 biến thể Phá cách, đều tiếng Nhật kèm
bản dịch, theo giọng Poke. Dùng các trò quậy đang có làm gốc và viết thêm. Thẻ bị bắt, cuộc gọi, tin nhắn thoại: mỗi loại
ít nhất 3 biến thể.

### 5.6 Máy chủ Poke

- Một hàm nhỏ `api/poke` chạy trên Vercel, cùng chỗ với bản build của game, để người chơi chỉ cần một link.
- Gọi Gemini; tên mô hình và khóa API nằm trong biến môi trường của Vercel, không bao giờ trong code.
- Giới hạn mỗi người chơi khoảng 20 yêu cầu mỗi phút, trả về câu lỗi ngắn khi vượt; game coi như lỗi và dùng kho câu.
- Khi chạy trên máy (`npm run dev`) mà không có máy chủ, game dùng kho câu. Có thêm cách chạy máy chủ cục bộ để thử với AI thật.

## 6. Xong khi

- Mọi thẻ tình huống chỉ có hai nút Normal / Phá cách.
- Có mạng: chơi 10 tình huống liền, lời thoại không lặp nguyên văn; mỗi tình huống đọc to bằng tiếng Nhật, có phụ đề.
- Tắt mạng: vẫn chơi được trọn một ngày, vẫn có tiếng và phụ đề từ kho câu.
- Không có đường nào bán rượu bia, thuốc lá cho trẻ chưa đủ tuổi, kể cả khi AI trả về như vậy (có test).
- Tắt tiếng thì không còn giọng đọc.
- `npm test`, `npm run build` sạch; test logic cho: kiểm tra khuôn JSON, chặn vi phạm, chọn kho câu khi lỗi hoặc quá 4 giây,
  không lặp trò gần nhất.

## 7. Để người dựng tự quyết

- Lời dặn đóng vai Poke cụ thể; cách chọn giọng cho từng kiểu nhân vật.
- Nội dung kho câu.
- Bố cục phụ đề trên điện thoại, miễn không che cần gạt, nút và thanh gợi ý.
- Đặt tên file; cách giới hạn số yêu cầu trên Vercel.
