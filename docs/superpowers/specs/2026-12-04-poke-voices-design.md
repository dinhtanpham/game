# Kadoma Stories: Poke cho mọi nhân vật lên tiếng, hai nút Normal / Phá cách

Ngày: 2026-12-04. Phạm vi: chế độ đi bộ (`src/explore`), các tình huống trong ca ở FamilyMart Furukawachō.
Chế độ xe đạp (`/?mode=bike`) không đổi.

## 1. Ý định và lý do

Tác giả muốn các tình huống trong ca **không còn cố định**. Thay cho thẻ liệt kê sẵn 2–3 cách làm, người chơi chỉ chọn
**Normal** hoặc **Phá cách**; còn cụ thể nói gì, làm trò gì thì **Poke** nghĩ ra, mỗi lần một khác. Mọi nhân vật trong tình
huống (cô ấy, khách, quản lý, đồng nghiệp) đều **nói thành tiếng bằng tiếng Nhật**, theo giọng sất xược, láo lỉnh của Poke,
con bot tác giả đã tạo trên Devin.

Poke trên Devin không gọi trực tiếp được trong lúc chơi: mỗi câu trả lời qua Devin API mất hàng chục giây tới vài phút,
tốn hạn mức sử dụng, và khóa `cog_` không được nằm trong trang web tĩnh. Tác giả không muốn dùng Gemini hay dịch vụ AI khác,
và chưa có máy chủ. Vì vậy (**quyết định của tác giả, 2026-12-04**): **Poke viết kho lời thoại theo lịch**. Poke, con bot
trên app.devin.ai, được dặn mỗi ngày viết thêm câu mới vào file kho lời thoại trong repo rồi mở PR. Game bốc ngẫu nhiên
trong kho; kho lớn dần theo ngày nên lời thoại không cố định. Game không cần khóa API, không cần máy chủ.

## 2. Mục tiêu, ngoài phạm vi, điều cấm kỵ

### Mục tiêu

1. Thẻ tình huống có đúng hai nút: **Normal** (làm đúng, nhịn) và **Phá cách** (làm bậy).
2. Lời thoại và trò quậy bốc ngẫu nhiên trong kho Poke viết, kho lớn dần mỗi ngày.
3. Mọi lời thoại trong tình huống được đọc to bằng tiếng Nhật, mỗi nhân vật một giọng, giọng đổi theo sắc thái từng câu.
4. Chơi được không cần mạng.
5. Luật cũ vẫn giữ: Normal làm thanh Uất ức tăng, Phá cách làm giảm và thêm sao, không bao giờ trừ lương.

### Ngoài phạm vi

- Trò chuyện tự do bằng giọng nói (người chơi nói vào micro). Chỉ có hai nút.
- Gọi Poke, Gemini hay bất kỳ AI nào trong lúc chơi.
- Giọng đọc trả phí (ElevenLabs và các dịch vụ tương tự). Dùng giọng đọc có sẵn của trình duyệt.
- Lời thoại của khách đi đường, hàng xóm, cửa hàng khác ngoài FamilyMart Furukawachō.

### Điều cấm kỵ

- **Không bao giờ bán rượu bia, thuốc lá cho trẻ chưa đủ 20 tuổi**, kể cả khi Poke viết như thế: hậu quả luôn lấy từ
  `SITUATIONS`, và lời dặn cấm viết như vậy.
- Không bạo lực thật, không tục tĩu nặng, không tên người thật. Quản lý vẫn chỉ là 店長.
- Không phạt cô ấy: kho lời thoại không quyết định tiền lương hay mất việc. Con số Uất ức và sao do game giới hạn trong khoảng cho phép.
- Không để lộ khóa API nào trong trang web hay repo.

## 3. Ràng buộc

- TypeScript strict, Vite. Không thêm thư viện. Không máy chủ, không khóa API.
- Giọng đọc: Web Speech API (`speechSynthesis`, giọng `ja-JP`). Mỗi trình duyệt, mỗi điện thoại có giọng khác nhau; máy
  không có giọng tiếng Nhật thì chỉ hiện chữ.
- Logic tách khỏi DOM để test bằng `node --test`. `npm test` và `npm run build` phải sạch.
- Nút tắt tiếng hiện có tắt luôn giọng đọc.

## 4. Các cách đã cân nhắc

| Cách | Mô tả | Được | Mất |
|---|---|---|---|
| Gemini qua máy chủ | AI đóng vai Poke trả lời từng lần | Luôn mới | Cần khóa Gemini và Vercel; tác giả không muốn |
| Devin API trong lúc chơi | Game hỏi Poke thật mỗi tình huống | Đúng là Poke | Chờ hàng phút, tốn hạn mức, cần máy chủ giữ khóa |
| Lệnh `npm run poke` trên máy | Khóa Devin trong `.env`, tác giả tự chạy | Không máy chủ | Phải nhớ chạy |
| **Poke viết theo lịch (đã chọn)** | Automation của Poke mở PR thêm câu mỗi ngày | Không khóa, không máy chủ, tức thì, chơi offline | Câu mới tới theo ngày, không theo từng lần chơi |

Tác giả chọn **Poke đóng tất cả nhân vật** và **Poke viết theo lịch**.

## 5. Cách hoạt động

### 5.1 Luồng một tình huống

1. Tình huống xảy ra (dấu "!" như hiện tại). Game bốc ngẫu nhiên trong kho một câu mở đầu, một nhánh Normal và một nhánh
   Phá cách của tình huống đó, tránh những nhánh vừa dùng gần đây.
2. Cô ấy bấm F: nhân vật đọc câu mở đầu, thẻ hiện hai nút **Normal / Phá cách**.
3. Bấm một nút: các câu của nhánh đó được đọc lần lượt, mỗi câu hiện phụ đề; cô ấy làm động tác tương ứng; thanh Uất ức và
   sao thay đổi như hiện tại.

### 5.2 Kho lời thoại

File `src/explore/pokeLines.json` trong repo. Mỗi mục theo khuôn cố định, game kiểm tra từng trường khi nạp:

```json
{
  "opening": { "speaker": "customer", "tone": "angry", "ja": "早くしてよ！急いでるんだから！", "vi": "Nhanh lên! Tôi đang vội!" },
  "normal":  { "lines": [ { "speaker": "her", "ja": "…", "vi": "…" } ], "gesture": "scan" },
  "wild":    { "lines": [ … ], "gesture": "scan", "effect": null, "handsOver": "nothing" }
}
```

- `speaker` thuộc `her | customer | manager | clerk`; `gesture` thuộc danh sách động tác sẵn có; `effect` và `handsOver`
  phải trùng với một lựa chọn cùng phía (Normal ↔ `right`, Phá cách ↔ `wrong`) của tình huống đó trong `SITUATIONS`. Game
  lấy con số và hậu quả từ chính lựa chọn đó, nên không câu nào trong kho làm được điều mà luật hiện tại không cho.
- Với khách chưa đủ tuổi, mọi lựa chọn trong `SITUATIONS` đã không trao rượu bia, thuốc lá, nên nhánh nào cũng vậy. Mục sai
  khuôn bị bỏ khi nạp; một test chạy trên toàn kho để PR của Poke hỏng ngay nếu có mục sai.
- Mỗi nhánh tối đa 4 câu, mỗi câu tối đa khoảng 60 ký tự tiếng Nhật, để đọc xong trong vài giây.
- Con số: Normal tăng Uất ức 5–8, Phá cách giảm 10–25 và thêm 1–2 sao, do **game** chọn theo tình huống, không do AI.

### 5.3 Lời dặn cho Poke

File `docs/poke/prompt.md`: tác giả dán vào chat của Poke một lần. Nội dung: giọng sất xược, láo lỉnh, hài kiểu hoạt hình,
tiếng Nhật thân mật kèm bản dịch tiếng Việt ngắn; các điều cấm kỵ ở mục 2; khuôn của kho; mỗi ngày thêm khoảng 20 nhánh
mới cho các tình huống ít biến thể nhất, không lặp nguyên văn; chạy `npm test` trước khi mở PR; mỗi PR chỉ sửa file kho.

### 5.4 Giọng nói

- **Giọng tùy theo câu** (tác giả chọn): mỗi câu Poke trả về có thêm `tone` thuộc `normal | angry | sarcastic | happy |
  scared | whisper | shout`. Game đổi cao độ, tốc độ, âm lượng theo `tone` (gắt thì nhanh và cao, mỉa thì chậm và kéo dài,
  thì thầm thì nhỏ, hét thì to và nhanh). Nền giọng vẫn theo người nói (cô ấy trong trẻo, quản lý trầm, bà cụ chậm, học
  sinh cao), chọn trong các giọng `ja-JP` máy có; máy có nhiều giọng thì mỗi người một giọng khác.
- Các câu đọc nối nhau. Trong lúc đọc, thẻ đã đóng và game chạy tiếp; câu mới bắt đầu thì câu cũ dừng.
- Phụ đề hiện ở giữa phía dưới màn hình: tên người nói, câu tiếng Nhật, bản dịch tiếng Việt nhỏ hơn.
- Ngoài tình huống, thêm tiếng cho: thẻ bị bắt (quản lý), cuộc gọi lúc 08:30 và tin nhắn thoại khi bỏ ca, cũng từ kho.

### 5.5 Kho ban đầu

Với mỗi tình huống trong 18 tình huống: ít nhất 2 câu mở đầu, 3 nhánh Normal và 3 nhánh Phá cách, tiếng Nhật kèm bản
dịch, theo giọng Poke, dùng các trò quậy đang có làm gốc. Thẻ bị bắt (Normal = "Dạ...", Phá cách = "Cãi lại"), cuộc gọi
08:30, tin nhắn thoại khi bỏ ca: mỗi loại ít nhất 3 biến thể. Poke viết thêm từ đó.

## 6. Xong khi

- Mọi thẻ tình huống chỉ có hai nút Normal / Phá cách.
- Chơi 10 tình huống liền, không nhánh nào lặp lại ngay trong 3 lần gần nhất của cùng tình huống; mỗi tình huống đọc to
  bằng tiếng Nhật, có phụ đề.
- Có `docs/poke/prompt.md` để tác giả dán cho Poke, và test kho để PR sai khuôn của Poke bị hỏng.
- Không có đường nào bán rượu bia, thuốc lá cho trẻ chưa đủ tuổi, kể cả khi AI trả về như vậy (có test).
- Tắt tiếng thì không còn giọng đọc.
- `npm test`, `npm run build` sạch; test logic cho: kiểm tra khuôn, bỏ mục sai, bốc ngẫu nhiên không lặp gần nhất.

## 7. Để người dựng tự quyết

- Lời dặn đóng vai Poke cụ thể; cách chọn giọng cho từng kiểu nhân vật.
- Nội dung kho câu.
- Bố cục phụ đề trên điện thoại, miễn không che cần gạt, nút và thanh gợi ý.
- Đặt tên file; cách viết lời dặn cho Poke.
