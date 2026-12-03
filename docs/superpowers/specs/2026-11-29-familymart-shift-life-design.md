# Kadoma Stories: ca làm ở FamilyMart, cửa hàng sống động, nhân vật mới

Ngày: 2026-11-29. Phạm vi: chế độ đi bộ (`src/explore`). Chế độ xe đạp (`/?mode=bike`) không đổi.

## 1. Ý định và lý do

Game là quà tác giả làm cho người yêu. Ngoài đời cô ấy là nhân viên FamilyMart chăm chỉ, nghe lời, làm đúng.
Trong game cô ấy vào vai ngược lại: **một nhân viên ngỗ ngược, không theo quy tắc nào**, để xả hết uất ức
công việc.

Thế giới mở kiểu GTA Vice City hiện có (đi bộ, xe đạp, lấy xe trên đường, vào cửa hàng mua đồ) được giữ
nguyên. Trên nền đó, **nhiệm vụ chính của cô ấy là đi làm ở FamilyMart Kadoma Furukawachō**.

## 2. Mục tiêu, ngoài phạm vi, điều cấm kỵ

### Mục tiêu

1. Bên trong cửa hàng giống thật: khách ra vào liên tục, có người mua, nhân viên bán, quản lý.
2. Có đồng hồ và ca làm. Tới giờ thì cô ấy được gọi đi làm.
3. Trong ca, "làm bậy" là lối chơi chính, vui và được thưởng.
4. Nhân vật chính đẹp hơn, giống ảnh mẫu `public/textures/avatar-main-charactor.png`.
5. Mỗi cửa hàng và ngôi nhà của cô ấy có nội thất riêng, đúng phong cách của nơi đó.

### Ngoài phạm vi

- Nội thất liền mạch nhìn xuyên kính từ ngoài đường (cách C đã bị loại).
- Ngày và đêm thay đổi ánh sáng. Đồng hồ chỉ ảnh hưởng HUD, ca làm và lượng khách.
- Vào được các ngôi nhà khác ngoài nhà cô ấy, và các cửa hàng chỉ có mặt tiền (Lawson, Daiso, Daiei...).
- File mô hình 3D ngoài (GLB). Xem mục 7.
- Chơi nhiều người, bảng xếp hạng, tài khoản.

### Điều cấm kỵ (làm sai dù game vẫn chạy)

- **Phạt cô ấy vì làm bậy.** Không trừ lương, không đuổi việc, không "game over". Nếu bị phạt thì lại
  giống đi làm thật.
- **Ép cô ấy làm đúng.** Mọi tình huống luôn có ít nhất một lựa chọn làm bậy.
- **Gây căng thẳng.** Không có đồng hồ đếm ngược bắt làm nhanh. Bỏ mặc một việc cũng là một cách làm bậy.
- **Bạo lực thật.** Chỉ hài hước kiểu hoạt hình: không ai bị thương, không vũ khí.
- **Nhân vật giống người thật.** Khách, đồng nghiệp, quản lý là kiểu người chung, không có tên riêng
  trùng người ngoài đời. Quản lý chỉ gọi là "Quản lý (店長)".
- Làm hỏng những gì đang chạy: bản đồ, giao thông, xe đạp, 56 bài test hiện có.

## 3. Ràng buộc

- TypeScript strict, Vite, three.js 0.170. **Không thêm thư viện.** Mọi mô hình dựng bằng code như hiện tại.
- Giao diện tiếng Việt, điểm xuyết tiếng Nhật ngắn (ví dụ いらっしゃいませ) như phần hàng xóm đang làm.
- Chạy được trên điện thoại (cần gạt, nút chạm) và trên máy không có card đồ họa (chế độ `software`).
- Biển hiệu và logo là hình vẽ phỏng theo, không sao chép nguyên bản, giống cách README đang ghi.
- Logic tách khỏi three.js và DOM để test bằng `node --test`, theo mẫu `interiors.ts` + `gtaGameplay.test.ts`.
- `npm test` và `npm run build` phải sạch sau mỗi giai đoạn.

## 4. Các cách dựng đã cân nhắc

| Cách | Mô tả | Được | Mất |
|---|---|---|---|
| **A (đã chọn)** | Một bộ khung chung; mỗi cửa hàng là một bản mô tả riêng (mặt bằng, quầy kệ, biển, đồng phục). Vào cửa thì chuyển cảnh như hiện tại. | Tới phần ca làm nhanh nhất; thêm cửa hàng chỉ cần thêm bản mô tả. | Đứng ngoài đường không thấy người bên trong. |
| B | Viết tay riêng từng cửa hàng. | Chi tiết từng nơi tinh nhất. | Khối lượng gấp 4–5 lần; hành vi khách phải nối lại từng nơi. |
| C | Nội thất nằm trong tòa nhà trên bản đồ, không chuyển cảnh. | Giống đời thật nhất. | Phải làm lại va chạm và camera cả bản đồ; rủi ro cao; máy yếu chậm. |

Tác giả chọn **A** vì ca làm là phần quan trọng nhất và A tới đó sớm nhất mà vẫn cho mỗi nơi một phong cách.

## 5. Giai đoạn 1: FamilyMart Furukawachō giống thật

### 5.1 Bộ khung cửa hàng

Thay căn phòng dùng chung trong `InteriorScene.enter` bằng bản mô tả `StoreLayout` cho từng nơi:

- kích thước phòng, màu sàn, tường, trần, dải màu thương hiệu;
- danh sách đồ đạc (loại, vị trí, kích thước, hướng); vật cản va chạm suy ra từ đồ đạc;
- biển chữ (canvas texture trên mặt phẳng, như `store.ts` đang làm cho mặt tiền);
- các điểm: cửa, chỗ khách đứng xem hàng trước từng kệ, các ô xếp hàng, chỗ khách trả tiền, chỗ nhân viên
  đứng quầy, cửa kho, máy chấm công;
- đồng phục nhân viên và bảng kiểu khách.

Nơi nào chưa có bản mô tả thì vẫn dùng căn phòng cũ cho tới giai đoạn 4.

### 5.2 Mặt bằng FamilyMart Furukawachō

Phòng khoảng 18 × 11 m (mặt ngoài 20 × 13.5 m). Cửa trượt ở phía trước lệch trái, khớp cửa ngoài hiện có.

- Quầy tính tiền dài sát tường gần cửa, 2 máy tính tiền có màn hình xác nhận tuổi quay về phía khách, khay
  tiền, tủ thuốc lá đánh số phía sau.
- Tủ bia rượu riêng ở dãy tủ kính cuối phòng.
- Trên quầy: tủ nóng Famichiki, tủ hấp bánh bao, nồi oden.
- Cạnh quầy: máy cà phê tự phục vụ. Gần cửa: ATM, máy photocopy đa năng, thùng rác phân loại.
- Dọc kính mặt tiền: kệ tạp chí.
- Giữa phòng: 3 dãy kệ đôi (bánh kẹo, mì ly, đồ dùng hằng ngày).
- Dọc tường bên: tủ mát mở (onigiri, bento, sandwich, tráng miệng).
- Tường cuối: dãy tủ kính đồ uống. Giữa lối: tủ kem.
- Cửa "Staff only" vào kho nhỏ có thùng hàng và máy chấm công.
- Đèn tuýp dài trên trần, dải xanh lá, trắng, xanh dương quanh tường.

### 5.3 Con người trong cửa hàng

Dùng lại `Person` và `PeopleMeshes` (mô hình người đi đường). `PeopleMeshes` hiện bị ẩn cùng cảnh ngoài
đường khi vào trong, nên cần một bộ riêng cho nội thất hoặc giữ nó hiện.

**Khách.** Xuất hiện ở cửa theo nhịp tùy giờ (đông lúc 8–9h, 12–13h, 17–19h), tối đa khoảng 8 người trong
FamilyMart. Vòng hành vi: vào cửa → xem 1–3 kệ (dừng 3–7 giây, quay mặt vào kệ) → xếp hàng → trả tiền
→ ra cửa. Các kiểu khách: nhân viên văn phòng, học sinh, bà cụ, thợ công trình, mẹ đi chợ, khách ngà ngà say.
Khách né cô ấy như người đi đường đang né; cô ấy không bị khách chặn đường.

**Đồng nghiệp.** Một người, mặc áo thun xanh cổ vịt như cô ấy. Đứng quầy, thỉnh thoảng đi xếp hàng lên kệ.

**Quản lý.** Sơ mi trắng, cà vạt sẫm, thẻ tên. Đi tuần giữa kho và sàn, dừng soi kệ.

Khi khách vào có tiếng chuông cửa (dùng lại `SoundManager.chime`, giới hạn tần suất) và lời chào.
Bong bóng thoại dùng lại `caption` trong `home.ts`.

Ngoài ca, cô ấy vẫn mua đồ như khách tại quầy (hộp thoại mua sắm hiện có).

### 5.4 Xong giai đoạn 1 khi

- Vào FamilyMart Furukawachō thấy đủ các món ở 5.2, không còn là căn phòng chung.
- Khách liên tục vào, xem hàng, xếp hàng, trả tiền, ra; không ai đi xuyên kệ hay kẹt.
- Có đồng nghiệp đứng quầy và quản lý đi tuần.
- Mua đồ vẫn hoạt động. Các cửa hàng khác chưa đổi.

## 6. Giai đoạn 2: đồng hồ, ca làm, làm bậy, sao truy nã

### 6.1 Đồng hồ và ngày

- 1 giây thật = 1 phút trong game (một ngày = 24 phút thật). Đồng hồ dừng khi mở hộp thoại hoặc bản đồ.
- Ngày đầu bắt đầu lúc 08:00 trước nhà.
- Ngủ ở nhà chuyển sang 08:00 sáng hôm sau. Bỏ trò nghỉ ở nhà nhận ¥500.

### 6.2 Ca làm

- Ca mỗi ngày 09:00–15:00 (6 phút thật). Một hằng số, dễ đổi.
- 08:30: điện thoại báo "Tới ca rồi!" kèm nút chỉ đường tới chỗ làm (dùng `Navigation` hiện có).
  Cửa FamilyMart hiện cột sáng vàng nhiệm vụ.
- Vào ca bằng cách bấm thẻ ở máy chấm công trong kho. Ra ca lúc 15:00, hoặc tự bấm thẻ về sớm.
- Đã bấm thẻ mà bỏ ra ngoài chơi thì vẫn tính là đang trong ca và vẫn có lương.
- Trong ca, đồng nghiệp tự tính tiền cho phần lớn khách. Khách hiện dấu "!" là khách chờ cô ấy.
- Đi trễ: quản lý chặn lại mắng, đây là một tình huống để cãi lại.
- Bỏ ca: 15:00 quản lý để lại tin nhắn thoại hài hước. Không lương hôm đó, được giảm một ít uất ức.
- Lương ¥1,200 mỗi giờ game có bấm thẻ, trả cuối ca. Làm bậy không bao giờ bị trừ lương; phiếu lương
  ghi "Trừ lương: ¥0 (quản lý dọa vậy thôi)".

### 6.3 Thanh "Uất ức"

Thay cho điểm số. Chạy từ 0 tới 100, mỗi sáng bắt đầu ở 60.

- Làm đúng (nhịn): tăng 5–8.
- Làm bậy: giảm 10–25.
- Về 0: "Nhẹ cả người!", có hiệu ứng ăn mừng, cộng 1 vào "Số ngày nhẹ lòng".
- Lên 100: hiện nút **"Xả hết!"**, bấm ở đâu cũng được. Cô ấy hét lên, mọi người xung quanh đứng hình,
  thanh về 40. Chạm trần cũng là phần thưởng chứ không phải hình phạt.

### 6.4 Tình huống trong ca

Trong ca, cứ 25–40 giây một nhân vật hiện dấu "!" trên đầu. Tới gần bấm **F** để mở thẻ lựa chọn: lời nhân
vật, một nút "Làm đúng", một hoặc hai nút "Làm bậy". Thời gian dừng khi thẻ mở. Bỏ mặc 40 giây cũng tính là
làm bậy nhẹ.

Danh sách đề xuất (tác giả giao cho người thiết kế tự nghĩ; duyệt hoặc gạch từng dòng):

| # | Chuyện | Làm đúng | Làm bậy |
|---|---|---|---|
| 1 | Khách gắt "Nhanh lên!" khi đang xếp hàng | Xin lỗi, tính nhanh | Quét từng món thật chậm; hoặc dựng biển "Quầy tạm nghỉ" ngay trước mặt |
| 2 | Khách ném tiền lên quầy | Nhặt lên, cảm ơn | Trả tiền thối toàn xu 1 yên, đếm từng xu |
| 3 | Khách đòi trả lại hộp bento đã ăn dở | Xin lỗi, hoàn tiền | Ăn nốt phần còn lại trước mặt khách |
| 4 | Khách hỏi món không bán rồi cằn nhằn | Xin lỗi nhiều lần | Chỉ tay: "7-Eleven bên kia đường ạ" |
| 5 | Ông khách ngà ngà say giữa trưa gọi "Ê cô em" | Cười trừ | Cầm chổi lùa ra cửa |
| 6 | Quản lý: "Kệ onigiri chưa thẳng hàng" | Xếp lại ngay ngắn | Xếp onigiri thành tháp hình mặt cười |
| 7 | Quản lý lúc 14:50: "Hôm nay ở lại thêm 2 tiếng nhé" | "Dạ vâng..." | "Không ạ!" rồi bấm thẻ về; hoặc đeo tai nghe giả vờ không nghe |
| 8 | Quản lý mắng vì đi trễ | Cúi đầu xin lỗi | "Xe đạp em hỏng giỏ" rồi đi thẳng |
| 9 | Mẻ Famichiki tới giờ chiên | Chiên đúng lúc vàng giòn | Chiên xong tự ăn hết mẻ |
| 10 | Đồng nghiệp đùn việc lau sàn | Lau giúp | Đùn lại; hoặc đổ nước rồi trượt giày khắp cửa hàng |
| 11 | Khách xếp hàng dài, chỉ mình cô ấy đứng quầy | Tính tiền liên tục | Cầm micro: "Hôm nay tất cả miễn phí!", khách ùa tới kệ |
| 12 | Khách đứng đọc tạp chí chùa cả tiếng | Nhắc khéo | Đứng đọc chung, bình luận to |

### 6.4.1 Kiểm tra tuổi khi bán rượu bia, thuốc lá

**Ngoài đời ở Nhật.** Rượu bia và thuốc lá chỉ bán cho người từ 20 tuổi. Khi quét món đó, máy tính tiền
hiện nút "Bạn đã đủ 20 tuổi?" để khách tự chạm vào màn hình. Khách trông trẻ thì nhân viên xin xem giấy tờ;
khách mặc đồng phục học sinh hoặc trẻ con đi mua hộ bố mẹ thì phải từ chối. Thuốc lá để sau quầy, khách gọi
theo số. Chuyện quen thuộc: các cụ nổi nóng vì bị bắt bấm nút dù tóc đã bạc.

**Trong game.** Một phần khách mua bia hoặc gọi thuốc lá theo số. Khi cô ấy quét món đó, màn hình quầy hiện
nút xác nhận tuổi và mở một tình huống tùy kiểu khách:

| # | Chuyện | Làm đúng | Làm bậy |
|---|---|---|---|
| 13 | Ông cụ 82 tuổi gắt: "Nhìn tôi mà còn bắt bấm nút à!" | Xin lỗi, bấm giúp cụ | "Trông bác trẻ quá, cho cháu xem giấy tờ ạ"; hoặc hỏi năm sinh rồi lấy máy tính ra trừ thật chậm |
| 14 | Bà cụ chạm nhầm nút "Chưa đủ 20", máy khóa | Hướng dẫn bấm lại | "Máy bảo bà chưa đủ tuổi, cháu chịu ạ. Bà gọi phụ huynh tới nhé" |
| 15 | Cậu học sinh mặc đồng phục, dán râu giả, giả giọng ồm ồm mua bia | Từ chối lịch sự | Đưa trà lúa mạch bọc túi giấy như bia; hoặc cầm micro: "Bạn học sinh ở quầy 1 đang mua bia ạ" |
| 16 | Em bé 6 tuổi cầm mảnh giấy: "Bố bảo mua thuốc lá số 57" | Từ chối, gửi giấy nhắn cho bố | Đưa hộp kẹo hình điếu thuốc và giấy nhắn: "Bố tự đi mà mua" |
| 17 | Chị 35 tuổi mặt trẻ bị hỏi giấy tờ thì mừng rỡ | Xem giấy tờ, cảm ơn | Hỏi giấy tờ thêm hai lần nữa cho chị vui, cả hàng phía sau chờ |
| 18 | Quản lý ra lệnh: "Hôm nay ai cũng phải hỏi tuổi", rồi tự ra mua thuốc lá | Bán cho quản lý | "Quy định ạ. Cho em xem giấy tờ", không có thì không bán |

**Giới hạn (quyết định của người thiết kế).** Không có lựa chọn nào bán rượu bia hay thuốc lá thật cho trẻ
chưa đủ tuổi. Trò quậy nhắm vào người lớn khó chịu và vào quy định máy móc; với trẻ con thì cô ấy trêu chứ
không bán. Số tình huống mục 6.4 vì vậy là 18.

Ba việc 6, 9 và việc tính tiền có thể mở mini-game sẵn có trong `src/gameplay/storeTaskGames.ts` khi chọn
"Làm đúng". Người dựng quyết định có dùng lại hay làm kết quả tức thì, tùy độ dính với giao diện xe đạp.

**Trò tự do trong ca** (không cần tình huống): lấy đồ trên kệ ăn không trả tiền, ngủ trên thùng hàng trong
kho, cầm micro phát thanh, bỏ ra ngoài giữa ca.

Ở giai đoạn này, kết quả làm bậy thể hiện bằng bong bóng thoại, phản ứng của nhân vật xung quanh và tư thế
đơn giản. Các động tác riêng (ăn, hét, quét mã...) được gắn vào sau khi xong giai đoạn 3.

### 6.5 Sao truy nã

- 0–5 sao. Mỗi lần làm bậy thêm 1–2 sao.
- 1–2 sao: quản lý đi tới chỗ cô ấy, mắng bằng bong bóng thoại.
- 3–5 sao: quản lý chạy đuổi, chậm hơn cô ấy khi cô ấy chạy. 5 sao: đồng nghiệp đuổi cùng.
- Đuổi ra tận ngoài đường: cô ấy ra cửa thì vài giây sau quản lý cũng lao ra, đuổi trong bán kính khoảng
  60 m quanh cửa hàng rồi bỏ cuộc quay về.
- Khuất mắt quản lý thì cứ 20 giây mất 1 sao.
- Bị bắt (áp sát nửa giây): thẻ "bị mắng" với hai nút. "Dạ..." xóa sao, uất ức tăng 5. "Cãi lại" giảm
  15 uất ức, còn 2 sao, được chạy trước 3 giây. Không mất tiền, không mất gì khác.

### 6.6 Giao diện và lưu

- HUD thêm: ngày và giờ, trạng thái ca ("Ca 09:00–15:00 · còn 2h10"), thanh Uất ức, hàng sao (chỉ hiện khi
  có sao), thẻ thông báo điện thoại, thẻ lựa chọn tình huống, phiếu lương cuối ca.
- Vừa màn hình điện thoại, theo mẫu `walk.css`. Hộp thoại "Cách điều khiển" cập nhật theo.
- Đổi tên cửa "Nhà người yêu" thành "Nhà mình".
- Lưu vào `localStorage` (hiện game chưa lưu gì): ngày, giờ, tiền, túi đồ, uất ức, số ngày nhẹ lòng.
  Mở lại game thì cô ấy đứng trước nhà. Có nút "Chơi lại từ đầu" trong hộp thoại trợ giúp. Phím **R**
  vẫn chỉ đưa về nhà.

### 6.7 Xong giai đoạn 2 khi

- Chơi trọn một ngày: báo ca → tới cửa hàng → bấm thẻ → gặp tình huống → làm bậy → bị đuổi → thoát →
  hết ca nhận phiếu lương → về ngủ → sang ngày mới.
- Đủ 18 tình huống (trừ dòng tác giả gạch), mỗi tình huống có lựa chọn làm bậy.
- Không có lựa chọn nào bán rượu bia, thuốc lá cho trẻ chưa đủ tuổi.
- Không có đường nào dẫn tới mất tiền, mất việc hay thua.
- Tải lại trang vẫn giữ tiến trình.

## 7. Giai đoạn 3: nhân vật chính đẹp hơn

**Hiện trạng.** `PlayerModel` ghép từ khối tròn xoay và hình cầu, mặt là hình vẽ phẳng. Ảnh mẫu là ảnh
phẳng, không phải file 3D nên không nạp trực tiếp được.

**Cách làm (quyết định của người thiết kế).** Dựng lại bằng code, chi tiết hơn nhiều, bám sát ảnh mẫu:

- Tỉ lệ khoảng 7.5 đầu, dáng mảnh.
- Mặt trái xoan, cằm mềm; mũi, môi, mắt là hình khối thật chứ không vẽ phẳng; lông mày, mi; biết chớp mắt.
- Kính gọng kim loại mảnh, tròn.
- Tóc đen rẽ ngôi giữa, vuốt ra sau, đuôi ngựa thấp, vài sợi buông hai bên thái dương; đuôi tóc đung đưa.
- Áo thun xanh cổ vịt cổ tròn, gấu tay áo; chữ trắng "FamilyMart Staff" ngực phải; huy hiệu xanh lá,
  trắng, xanh dương ngực trái; áo sơ vin.
- Quần đen cạp cao ống rộng đứng: cúc, đỉa quần, túi, nếp ly.
- Giày thể thao kem đế nâu, có dây và các mảng ghép.
- Bàn tay có ngón; khớp khuỷu và gối không hở.
- Động tác mới: đứng thở, đổi chân trụ; quét mã, bê thùng, xua tay, ăn, hét, chạy trốn.

Giữ nguyên cách gọi `PlayerModel` (`pose`, `heading`, `visible`) để phần còn lại của game không phải đổi.
Nếu sau này tác giả có file GLB dựng từ ảnh mẫu thì thay vào sau lớp này; hiện tại không làm.

**Xong khi** tác giả xem ảnh chụp nhân vật trong game đặt cạnh ảnh mẫu (trước, nghiêng, sau) và đồng ý.

## 8. Giai đoạn 4: các cửa hàng còn lại và nhà

Mỗi nơi một `StoreLayout` riêng. Khách và nhân viên dùng chung bộ hành vi của giai đoạn 1. Cô ấy chỉ là
khách ở những nơi này.

| Nơi | Phòng | Nét riêng |
|---|---|---|
| 7-Eleven dưới cầu cạn | hẹp, khoảng 11 × 6 m | Dải cam, xanh lá, đỏ; máy cà phê; nồi oden lớn ngay quầy; 1 quầy; lối đi chật |
| FamilyMart Ōwada Ekimae | khoảng 11.5 × 8 m | Cùng thương hiệu nhưng là cửa hàng ga: nhỏ hơn, khách đi tàu vào ra nhanh, nhiều đồ ăn mang đi |
| Kansai Super | lớn, khoảng 26 × 18 m | Quầy rau quả, cá, thịt, đồ chín; xe đẩy và giỏ; 4 làn tính tiền có thu ngân đeo tạp dề; bàn tự đóng túi; tới 14 khách |
| Sugi Pharmacy | khoảng 14.5 × 10 m | Quầy thuốc có dược sĩ áo blouse trắng; kệ mỹ phẩm; đồ dùng hằng ngày; áp phích thẻ tích điểm |
| Nhà mình | như hiện tại | Giường để ngủ sang ngày mới; đồng phục treo móc; bàn để ăn món đã mua (mỗi món giảm một ít uất ức) |

Mỗi chuỗi có tiếng chuông cửa ngắn riêng. Xong giai đoạn này thì xóa hẳn căn phòng dùng chung cũ.

**Xong khi** vào từng nơi nhận ra ngay đó là cửa hàng nào mà không cần đọc tên, và không còn hai nơi nào
chung một mặt bằng.

## 9. Kiểm thử

- Test logic mới bằng `node --test`: đồng hồ, trạng thái ca, uất ức và sao, dữ liệu tình huống (mỗi tình
  huống có lựa chọn làm bậy và giảm uất ức), bản mô tả cửa hàng (đồ đạc nằm trong phòng; cửa, kệ, ô xếp
  hàng, quầy đều đứng được và đi tới nhau được), mô phỏng khách (vào, tới quầy, ra; không đứng trong vật
  cản; không vượt số tối đa), quản lý đuổi (bắt, thoát, mất sao), lưu và nạp lại.
- 56 bài test hiện có vẫn qua. `npm run build` sạch.
- Mỗi giai đoạn: chụp màn hình bằng Chrome không giao diện (máy đã có) và tác giả chơi thử.
- Hiệu năng: không chậm hơn hiện tại; ở chế độ `software` giảm một nửa số khách.

## 10. Để người dựng tự quyết

- Tổ chức file (gợi ý: `src/explore/store/` cho bản mô tả, đồ đạc, khách; `src/explore/life/` cho đồng hồ,
  ca, uất ức, sao, tình huống, lưu).
- Cách tìm đường của khách trong phòng.
- Kích thước và vị trí chính xác của từng món đồ; lời thoại cụ thể; con số cân bằng trong khoảng đã nêu.
- Âm thanh từng chuỗi; hiệu ứng ăn mừng.
- Dùng lại mini-game xe đạp hay không (mục 6.4).

## 11. Ghi chú sau giai đoạn 1 (chuyển sang các giai đoạn sau)

Giai đoạn 1 đã xong trên nhánh `devin/phase1-living-familymart`. Những việc bản rà soát cuối để lại cho
kế hoạch các giai đoạn sau:

- **Giai đoạn 2:** dừng `interior.update` khi hộp thoại hoặc bản đồ đang mở, cùng lúc với đồng hồ; thêm nút
  tắt tiếng cho chế độ đi bộ (chuông cửa là âm thanh đầu tiên của chế độ này); nối `StoreCrowd.hour` với đồng
  hồ và xác nhận cách làm tròn giờ trong `arrivalsPerMinute`; sự kiện `paid` hiện mang khách đã ở trạng thái
  `leaving`, cần một cách "giữ khách ở quầy" khi gắn tình huống; nhân viên chưa né ai.
- **Giai đoạn 3:** nhân vật chính trước đây chưa từng được đặt tư thế trong chế độ đi bộ (thiếu getter
  `visible`, đã sửa ở giai đoạn 1); mọi nhận xét về dáng đi, tỉ lệ của cô ấy bắt đầu từ bây giờ.
- **Giai đoạn 4:** đưa đồng phục nhân viên và bảng kiểu khách vào `StoreLayout` (hiện nằm cứng trong
  `storeLife.ts` và `storeStaff.ts`); tách bảng vẽ đồ đạc khỏi `storeFixtures.ts` trước khi thêm loại mới;
  lưu sẵn hình khối phòng nếu điện thoại bị khựng khi vào cửa; đổi hàng chờ của `StoreNav` sang heap cho phòng
  26 × 18 m của Kansai Super; phòng 7-Eleven cũ đặt camera chỉ cách cô ấy khoảng 1 m lúc mới vào.
- **Chưa kiểm trên máy thật:** tiếng chuông trên iPhone; tốc độ khung hình trên điện thoại.
