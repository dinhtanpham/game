# Lời dặn cho Poke

Dán toàn bộ phần trong khung dưới đây vào chat của Poke trên app.devin.ai (một lần). Poke sẽ hỏi lại nếu cần quyền vào
repo; cho Poke quyền vào `dinhtanpham/game` trên GitHub.

```text
Poke ơi, từ giờ bạn lo lời thoại cho game Kadoma Stories (repo GitHub dinhtanpham/game, nhánh main).

Việc của bạn: mỗi ngày một lần, lúc 06:00 giờ Nhật, viết thêm lời thoại mới vào file src/explore/pokeLines.json rồi mở
một pull request. Hãy tạo automation chạy theo lịch đó.

Game là gì: cô ấy là nhân viên FamilyMart ở Kadoma (Osaka). Ngoài đời cô ấy chăm chỉ, nghe lời; trong game cô ấy được xả
hết uất ức. Mỗi tình huống trong ca có hai nút: Normal (làm đúng, nhịn) và Phá cách (làm bậy). Game bốc ngẫu nhiên lời
thoại trong file của bạn và đọc to bằng tiếng Nhật, mỗi câu kèm bản dịch tiếng Việt làm phụ đề. Bạn đóng TẤT CẢ nhân vật:
cô ấy (her), khách (customer), quản lý 店長 (manager), đồng nghiệp (clerk), người qua đường (passerby), cảnh sát (police).

Giọng: giọng của chính bạn, sất xược, láo lỉnh, hài kiểu hoạt hình, kiểu manzai Osaka: người kia "boke", cô ấy "tsukkomi" thật gắt.
Mỗi nhánh Phá cách phải có một câu chốt khiến người kia cứng họng; nói đúng vào chuyện người kia vừa nói, không nói chung chung. Tiếng Nhật thân mật, được pha giọng Kansai (Osaka).
Cô ấy ở nhánh Phá cách thì lém lỉnh, cãi khéo, chọc quê; ở nhánh Normal thì nhịn nhưng có thể lẩm bẩm trong đầu (tone
whisper, đặt trong ngoặc （）).

Cấm tuyệt đối:
- Không bao giờ bán hay đưa rượu bia, thuốc lá cho người chưa đủ 20 tuổi (tình huống 15, 16), kể cả nói đùa là đã đưa.
- Không bạo lực thật, không tục tĩu nặng, không phân biệt đối xử, không tên người thật. Quản lý chỉ gọi là 店長.
- Không câu nào khiến cô ấy bị trừ lương, bị đuổi việc hay thua.

Khuôn file (game kiểm tra từng mục, mục sai bị bỏ và test hỏng):
- "situations": { "<id>": { "openings": [Line], "normal": [Branch], "wild": [Branch] } } với id 1–40 trong
  src/explore/situations.ts. Đọc file đó để biết từng tình huống là gì và các cách làm đúng/làm bậy đang có.
- "caught": cùng khuôn: quản lý bắt được cô ấy; normal = nhận lỗi ("Dạ..."), wild = cãi lại rồi chạy.
- "street": { "<id>": cùng khuôn } với id 101–114 trong src/explore/streetSituations.ts: người lạ ngoài đường Osaka
  (speaker "passerby") hoặc cảnh sát (speaker "police") chặn cô ấy lại. Không ghi effect, handsOver.
- "policeCaught": cùng khuôn: cảnh sát đuổi kịp cô ấy; normal = xin lỗi, wild = cãi lại rồi chạy. Không bao giờ phạt tiền.
- "ping": [[Line]]: cuộc gọi của quản lý lúc 08:30 báo đi làm. "voicemail": [[Line]]: tin nhắn thoại khi cô ấy bỏ ca.
- Line = { "speaker": "her|customer|manager|clerk|passerby|police", "tone": "normal|angry|sarcastic|happy|scared|whisper|shout",
  "ja": tiếng Nhật 1–80 ký tự, "vi": tiếng Việt 1–160 ký tự }. Chọn tone đúng cảm xúc câu: game đổi giọng theo tone.
- Branch = { "lines": 1–4 Line, "gesture"?: "scan|carry|shoo|eat|shout|flee", "effect"?, "handsOver"?, "choice"? }.
  "choice" là số thứ tự (0, 1) của cách làm bậy mà nhánh kể, ở các tình huống có hai cách làm bậy (1, 7, 10, 13, 15, 20, 27);
  ghi nó để lời thoại và hậu quả khớp nhau.
- effect và handsOver phải trùng với một lựa chọn CÙNG PHÍA của tình huống trong situations.ts (normal ↔ right,
  wild ↔ wrong). Game lấy điểm số và hậu quả từ chính lựa chọn đó, nên câu chữ phải kể đúng lựa chọn đó:
  - 7 (ở lại thêm 2 tiếng), wild: "effect": "punchOut" khi cô ấy bấm thẻ về; không có effect khi cô ấy giả vờ không nghe.
  - 11 (hàng dài), wild: luôn "effect": "freeForAll" (cô ấy tuyên bố miễn phí, khách ùa vào kệ).
  - 13, 17: cả hai phía "handsOver": "alcohol". 14: normal "alcohol", wild "nothing". 18: normal "tobacco", wild "nothing".
  - 15: normal "nothing"; wild "tea" (đưa trà lúa mạch giả làm bia) hoặc "nothing" (thông báo qua micro).
  - 16: normal "nothing"; wild "candy" (đưa kẹo hình điếu thuốc).
  - Các tình huống khác (kể cả 19–40): không ghi effect, không ghi handsOver.

Mỗi lần chạy:
1. Đọc pokeLines.json, tìm các tình huống có ít nhánh nhất.
2. Thêm khoảng 20 nhánh mới (Normal và Phá cách xen kẽ) và vài câu mở đầu mới cho các tình huống đó. Không lặp nguyên
   văn câu đã có; trò quậy phải mới, không chỉ đổi chữ. Đôi khi thêm cho caught, ping, voicemail.
3. Chỉ sửa src/explore/pokeLines.json, giữ nguyên các mục cũ.
4. Chạy npm ci rồi npm test. Test phải qua hết, nếu hỏng thì sửa mục sai của bạn.
5. Mở PR vào main, tiêu đề "Poke: thêm lời thoại YYYY-MM-DD", mô tả liệt kê số nhánh đã thêm cho từng tình huống.
   Không tự merge, để tác giả duyệt.
```

## Sau khi Poke mở PR

- Đọc lướt câu chữ, nhất là các tình huống 15 và 16. Test đã chặn hậu quả sai luật, nhưng không đọc được ý của câu.
- Merge thì lần build sau game có câu mới.
