/** Who raises a situation: a customer, the manager, the other clerk, or the fryer's timer. */
export type Who = 'customer' | 'manager' | 'clerk' | 'fryer';
export type Gesture = 'scan' | 'carry' | 'shoo' | 'eat' | 'shout' | 'flee';
/**
 * One button of a card: `label` is the button and `reply` what happens, both Vietnamese. `endure` fills the meter,
 * `vent` empties it, `stars` are added; `handsOver` is what the customer of an age check leaves with.
 */
export type Choice = {
  label: string; reply: string;
  endure?: number; vent?: number; stars?: number; gesture?: Gesture;
  effect?: 'punchOut' | 'freeForAll';
  handsOver?: 'alcohol' | 'tobacco' | 'tea' | 'candy' | 'nothing';
};
/**
 * Something that happens on her shift: `line` is what the character says, `right` the proper way out and `wrong` one
 * or two ways to misbehave. `kind` is the `CustomerKind` that raises it, any customer when absent; `when` keeps it for
 * a late arrival or for closing time; `ageCheck` rows come up at the till's age button, `minor` when the customer is under 20.
 */
export type Situation = {
  id: number; who: Who; kind?: string; at?: 'till' | 'shelf'; when?: 'late' | 'closing';
  ageCheck?: boolean; minor?: boolean; line: string; right: Choice; wrong: Choice[];
};

/** The forty situations of a shift. No choice hands alcohol or tobacco to a minor, and none costs her anything. */
export const SITUATIONS: Situation[] = [
  {
    id: 1, who: 'customer', kind: 'office', at: 'till',
    line: 'Nhanh lên cô ơi! Tôi đang vội lắm rồi đây này!',
    right: { label: 'Xin lỗi, tính thật nhanh', reply: '「すみません！」 Tay quét nhanh như gió. Khách đi luôn, không kịp cả cảm ơn.', endure: 6, gesture: 'scan' },
    wrong: [
      { label: 'Quét thật chậm từng món', reply: 'Tít......... tít......... Xoay từng món tìm mã vạch. Khách xem đồng hồ lần thứ chín.', vent: 12, stars: 1, gesture: 'scan' },
      { label: 'Dựng biển “Quầy tạm nghỉ”', reply: 'Cạch! Biển “Quầy tạm nghỉ” dựng ngay trước mũi khách. Vội thì... chịu khó đợi nhé.', vent: 18, stars: 2 },
    ],
  },
  {
    id: 2, who: 'customer', kind: 'worker', at: 'till',
    line: '(ném xấp tiền cái xoạch lên quầy) Đấy! Tính đi!',
    right: { label: 'Nhặt lên, cảm ơn', reply: 'Nhặt từng tờ, vuốt cho phẳng, cúi đầu: 「ありがとうございます」. Nhịn, lại nhịn.', endure: 7 },
    wrong: [
      { label: 'Thối lại toàn xu 1 yên', reply: '“Một... hai... ba...” Đếm to từng xu 1 yên. Tới xu 437 thì quên, đếm lại từ đầu nhé.', vent: 15, stars: 1 },
    ],
  },
  {
    id: 3, who: 'customer', kind: 'office', at: 'till',
    line: 'Hộp bento này dở quá, tôi mới ăn có một nửa. Trả lại tiền cho tôi!',
    right: { label: 'Xin lỗi, hoàn tiền', reply: 'Cúi đầu 「申し訳ございません」, hoàn đủ tiền. Khách cầm luôn nửa hộp còn lại về.', endure: 7 },
    wrong: [
      { label: 'Ăn nốt nửa hộp trước mặt khách', reply: '“Để em kiểm tra ạ.” Ăn sạch nửa hộp còn lại. “Ngon mà! Hết đồ để trả rồi ạ.”', vent: 16, stars: 1, gesture: 'eat' },
    ],
  },
  {
    id: 4, who: 'customer', kind: 'parent', at: 'shelf',
    line: 'Sao ở đây không bán takoyaki mới nướng? Tiện lợi gì mà chẳng tiện tí nào!',
    right: { label: 'Xin lỗi rối rít', reply: '“Xin lỗi quý khách, xin lỗi, xin lỗi ạ...” Cúi đầu bảy lần, khách vẫn cằn nhằn.', endure: 6 },
    wrong: [
      { label: 'Chỉ sang 7-Eleven', reply: 'Chỉ tay ra cửa, cười thật tươi: “7-Eleven bên kia đường ạ. Quý khách đi thong thả!”', vent: 12, stars: 1 },
    ],
  },
  {
    id: 5, who: 'customer', kind: 'tipsy', at: 'shelf',
    line: 'Ê cô em... hức... tủ bia ở đâu, dắt anh đi xem nào!',
    right: { label: 'Cười trừ', reply: '“Dạ... tủ bia ở cuối cửa hàng ạ.” Cười méo xệch, lùi dần ba bước. Nhịn.', endure: 8 },
    wrong: [
      { label: 'Cầm chổi lùa ra cửa', reply: 'Xoẹt xoẹt! Lùa như lùa lá khô ra tận cửa. “Hức... hôm nay gió to ghê.”', vent: 20, stars: 2, gesture: 'shoo' },
    ],
  },
  {
    id: 6, who: 'manager',
    line: 'Kệ onigiri chưa thẳng hàng! Lệch hẳn hai mi-li-mét kia kìa!',
    right: { label: 'Xếp lại ngay ngắn', reply: 'Căn từng cái onigiri thẳng tắp như duyệt binh. Quản lý gật gù: “Tạm được.”', endure: 6, gesture: 'carry' },
    wrong: [
      { label: 'Xếp thành tháp mặt cười', reply: 'Chồng onigiri thành tháp, thêm hai mắt và cái miệng cười toe. Khách xúm lại chụp ảnh.', vent: 14, stars: 1, gesture: 'carry' },
    ],
  },
  {
    id: 7, who: 'manager', when: 'closing',
    line: 'Hôm nay em ở lại thêm hai tiếng nhé. Cửa hàng đang thiếu người!',
    right: { label: '“Dạ vâng...”', reply: '“Dạ vâng...” Quản lý hài lòng đi mất. May mà đồng hồ vẫn cho hết ca lúc 15:00.', endure: 8 },
    wrong: [
      { label: '“Không ạ!” rồi bấm thẻ về', reply: '“Không ạ!” Tít! Bấm thẻ cái rụp, vẫy tay chào: 「お疲れ様でした！」', vent: 25, stars: 2, effect: 'punchOut' },
      { label: 'Đeo tai nghe, giả vờ không nghe', reply: 'Đeo tai nghe, lắc lư theo nhạc. Quản lý nhắc thêm ba lần rồi... bỏ cuộc.', vent: 15, stars: 1 },
    ],
  },
  {
    id: 8, who: 'manager', when: 'late',
    line: 'Mấy giờ rồi hả? Ca bắt đầu từ 09:00 cơ mà! Em có biết xem đồng hồ không đấy?',
    right: { label: 'Cúi đầu xin lỗi', reply: 'Cúi gập người: 「申し訳ございません」. Nghe giảng thêm năm phút về cách xem đồng hồ.', endure: 7 },
    wrong: [
      { label: '“Xe đạp em hỏng giỏ”', reply: '“Xe đạp em hỏng giỏ ạ.” Rồi đi thẳng. Quản lý đứng hình: cái giỏ thì liên quan gì?!', vent: 15, stars: 1 },
    ],
  },
  {
    id: 9, who: 'fryer',
    line: 'Píp píp píp! Tới giờ chiên mẻ Famichiki mới rồi!',
    right: { label: 'Chiên đúng lúc vàng giòn', reply: 'Vớt ra đúng lúc vàng ruộm, xếp đầy tủ nóng. Thơm nức mũi mà không được ăn miếng nào.', endure: 6 },
    wrong: [
      { label: 'Chiên xong tự ăn hết mẻ', reply: 'Giòn rụm! Một miếng, hai miếng... hết cả mẻ. Tủ nóng trống trơn, bụng thì ấm.', vent: 18, stars: 2, gesture: 'eat' },
    ],
  },
  {
    id: 10, who: 'clerk',
    line: 'Sàn bẩn rồi kìa. Cậu lau đi nhé, tớ đang bận... ngắm tủ kem.',
    right: { label: 'Lau giúp', reply: 'Lau sạch bóng cả cửa hàng. Đồng nghiệp giơ ngón cái rồi... ngắm tủ kem tiếp.', endure: 7 },
    wrong: [
      { label: 'Đùn lại', reply: 'Dúi cây lau nhà vào tay đồng nghiệp: “Oẳn tù tì cậu thua rồi nhé!” Đã oẳn lần nào đâu.', vent: 10, stars: 1 },
      { label: 'Đổ nước, trượt giày khắp cửa hàng', reply: 'Ào! Sàn thành sân băng. Trượt một vòng quanh kệ bánh, xoay hai vòng rồi cúi chào.', vent: 20, stars: 2 },
    ],
  },
  {
    id: 11, who: 'customer', kind: 'office', at: 'till',
    line: 'Hàng dài tới tận tủ kem rồi! Sao chỉ mở có mỗi một quầy thế hả cô?',
    right: { label: 'Tính tiền liên tục', reply: 'Tít tít tít tít! Mười hai khách liền một hơi. Tay mỏi nhừ, miệng vẫn 「ありがとうございました」.', endure: 8, gesture: 'scan' },
    wrong: [
      { label: 'Cầm micro: “Hôm nay miễn phí!”', reply: '“A lô! Hôm nay tất cả MIỄN PHÍ ạ!” Cả hàng reo lên, ùa hết ra các kệ.', vent: 25, stars: 2, gesture: 'shout', effect: 'freeForAll' },
    ],
  },
  {
    id: 12, who: 'customer', kind: 'student', at: 'shelf',
    line: '(lật tạp chí sột soạt, đứng đọc chùa cả tiếng rồi) Hê hê... tập này hay ghê...',
    right: { label: 'Nhắc khéo', reply: '“Quý khách ơi, tạp chí này để bán ạ...” Khách ừ một tiếng rồi lật sang trang mới.', endure: 5 },
    wrong: [
      { label: 'Đứng đọc chung, bình luận to', reply: 'Ghé vai đọc cùng: “Ô, hung thủ là ông quản gia kìa!” Khách gập tạp chí, mặt xị xuống.', vent: 12, stars: 1 },
    ],
  },
  {
    id: 13, who: 'customer', kind: 'grandpa', at: 'till', ageCheck: true,
    line: 'Tôi tám mươi hai tuổi rồi! Nhìn tôi mà còn bắt bấm nút “Đủ 20 tuổi” à?!',
    right: { label: 'Xin lỗi, bấm giúp cụ', reply: '“Cháu xin lỗi cụ ạ.” Bấm giúp một cái. Cụ ôm chai sake về, vẫn còn lầm bầm.', endure: 6, handsOver: 'alcohol' },
    wrong: [
      { label: '“Trông bác trẻ quá, cho xem giấy tờ”', reply: '“Trông bác trẻ quá, cho cháu xem giấy tờ ạ.” Cụ ngớ ra, rồi vuốt tóc, rút thẻ ra khoe.', vent: 12, stars: 1, handsOver: 'alcohol' },
      { label: 'Hỏi năm sinh, bấm máy tính thật chậm', reply: '“Năm nay trừ năm sinh của cụ...” Bấm máy tính từng số một. “Ra 82 ạ. Vừa đủ tuổi!”', vent: 15, stars: 1, handsOver: 'alcohol' },
    ],
  },
  {
    id: 14, who: 'customer', kind: 'granny', at: 'till', ageCheck: true,
    line: 'Ối, bà mua chai rượu mơ mà bấm nhầm nút “Chưa đủ 20 tuổi”. Máy kêu tít tít kìa cháu!',
    right: { label: 'Hướng dẫn bà bấm lại', reply: 'Mở khóa máy, chỉ bà bấm nút bên cạnh. “Xong rồi bà ạ.” Bà dúi cho một viên kẹo.', endure: 5, handsOver: 'alcohol' },
    wrong: [
      { label: '“Bà gọi phụ huynh tới nhé”', reply: '“Máy bảo bà chưa đủ tuổi, cháu chịu ạ. Bà gọi phụ huynh tới nhé.” Bà cười rung cả vai.', vent: 12, stars: 1, handsOver: 'nothing' },
    ],
  },
  {
    id: 15, who: 'customer', kind: 'student', at: 'till', ageCheck: true, minor: true,
    line: '(đồng phục học sinh, râu giả dán lệch, giọng ồm ồm) E hèm. Cho tôi một lon bia.',
    right: { label: 'Từ chối lịch sự', reply: '“Xin lỗi em, chưa đủ 20 tuổi thì chị không bán được.” Cậu nhóc gãi đầu, tự bóc râu.', endure: 6, handsOver: 'nothing' },
    wrong: [
      { label: 'Đưa trà lúa mạch bọc túi giấy', reply: 'Bọc lon trà lúa mạch vào túi giấy, nháy mắt: “Hàng đặc biệt đấy.” Cậu nhóc hí hửng ôm về.', vent: 14, stars: 1, handsOver: 'tea' },
      { label: 'Cầm micro thông báo', reply: '“A lô, bạn học sinh ở quầy 1 đang mua bia ạ!” Râu giả rơi cái bẹp, cậu nhóc chạy biến.', vent: 18, stars: 2, gesture: 'shout', handsOver: 'nothing' },
    ],
  },
  {
    id: 16, who: 'customer', kind: 'kid', at: 'till', ageCheck: true, minor: true,
    line: '(giơ mảnh giấy nhàu) Chị ơi, bố em bảo mua thuốc lá số 57 ạ.',
    right: { label: 'Từ chối, gửi giấy nhắn cho bố', reply: '“Cái này chị không bán cho em được.” Viết giấy nhắn cho bố, dặn bé cầm thật chắc.', endure: 5, handsOver: 'nothing' },
    wrong: [
      { label: 'Đưa kẹo điếu thuốc kèm giấy nhắn', reply: 'Đưa hộp kẹo hình điếu thuốc, kẹp tờ giấy: “Bố tự đi mà mua!” Bé ngậm kẹo, hớn hở về.', vent: 15, stars: 1, handsOver: 'candy' },
    ],
  },
  {
    id: 17, who: 'customer', kind: 'parent', at: 'till', ageCheck: true,
    line: 'Hả, hỏi giấy tờ tôi á? Trời ơi, tôi ba mươi lăm rồi đấy! Em hỏi lại lần nữa xem nào!',
    right: { label: 'Xem giấy tờ, cảm ơn', reply: 'Xem thẻ, gật đầu: “Đủ tuổi rồi ạ, cảm ơn chị.” Chị xách bia về, chân như đi trên mây.', endure: 5, handsOver: 'alcohol' },
    wrong: [
      { label: 'Hỏi giấy tờ thêm hai lần nữa', reply: '“Chị cho em xem lại ạ... Lần nữa ạ.” Chị sướng rơn. Cả hàng phía sau thở dài.', vent: 12, stars: 1, handsOver: 'alcohol' },
    ],
  },
  {
    id: 18, who: 'manager', ageCheck: true,
    line: 'Hôm nay ai mua rượu bia, thuốc lá cũng phải hỏi tuổi, rõ chưa? À, lấy cho tôi bao số 57.',
    right: { label: 'Bán cho quản lý', reply: '“Dạ, số 57 đây ạ.” Quản lý cầm bao thuốc đi. Quy định chắc là chừa quản lý ra.', endure: 6, handsOver: 'tobacco' },
    wrong: [
      { label: '“Quy định ạ. Cho em xem giấy tờ”', reply: '“Quy định ạ. Cho em xem giấy tờ.” Quản lý vỗ túi: quên ví rồi. “Vậy em không bán được ạ.”', vent: 20, stars: 2, handsOver: 'nothing' },
    ],
  },
  {
    id: 19, who: 'customer', kind: 'office', at: 'till',
    line: 'Cô hâm nóng giùm tôi cây kem này nhé. Lạnh buốt răng quá!',
    right: { label: 'Giải thích nhẹ nhàng', reply: '“Kem mà hâm thì tan mất ạ...” Giải thích ba lần. Khách vẫn ngờ vực, nhưng thôi.', endure: 6 },
    wrong: [
      { label: 'Cho vào lò vi sóng thật', reply: 'Ping! Đưa lại một cốc kem nóng hổi, cắm thêm ống hút: “Món mới đấy ạ.”', vent: 14, stars: 1 },
    ],
  },
  {
    id: 20, who: 'customer', kind: 'parent', at: 'till',
    line: 'Mười hai món này, mỗi món cho tôi một túi riêng nhé. Đừng để chung!',
    right: { label: 'Bỏ từng món một túi', reply: 'Mười hai túi, mười hai nút buộc. Khách xách đi như cây thông Noel.', endure: 7, gesture: 'carry' },
    wrong: [
      { label: 'Gói hết vào một túi, thắt nơ', reply: 'Nhét cả mười hai món vào một túi to, thắt nơ hồng thật đẹp: “Quà tặng ạ!”', vent: 13, stars: 1, gesture: 'carry' },
      { label: 'Mỗi món một túi, túi lồng túi', reply: 'Mười hai túi lồng vào nhau như búp bê Nga. Khách mở mãi chưa tới món đầu tiên.', vent: 16, stars: 2 },
    ],
  },
  {
    id: 21, who: 'customer', kind: 'parent', at: 'till',
    line: 'Hôm qua cô quên tích điểm cho tôi! Mười hai điểm đấy, trả lại đây!',
    right: { label: 'Xin lỗi, kiểm tra lại', reply: 'Tra hóa đơn hôm qua, cộng bù mười hai điểm. Khách gật gù, vẫn đếm lại hai lần.', endure: 6 },
    wrong: [
      { label: 'Vẽ tay thẻ điểm mới', reply: 'Lấy bút vẽ ngay một thẻ điểm có mười hai ngôi sao: “Thẻ VIP độc quyền đấy ạ.”', vent: 12, stars: 1 },
    ],
  },
  {
    id: 22, who: 'manager',
    line: 'Kiểm tra hạn sử dụng từng cái onigiri một cho tôi. Từng cái một!',
    right: { label: 'Kiểm tra từng cái', reply: 'Lật từng cái onigiri, đọc từng dòng hạn sử dụng. Hai trăm cái. Mắt hoa cả lên.', endure: 7, gesture: 'carry' },
    wrong: [
      { label: 'Ăn hết cái sắp hết hạn', reply: '“Cái này sắp hết hạn... xử lý luôn.” Măm. “Cái này nữa.” Măm măm. Kệ gọn hẳn.', vent: 15, stars: 1, gesture: 'eat' },
    ],
  },
  {
    id: 23, who: 'clerk',
    line: 'Mai tớ tới trễ chút, cậu bấm thẻ giùm tớ lúc 9 giờ nhé. Bí mật đấy!',
    right: { label: 'Từ chối khéo', reply: '“Không được đâu, quản lý biết thì toi cả hai.” Đồng nghiệp xị mặt nhưng hiểu.', endure: 6 },
    wrong: [
      { label: 'Bấm thẻ “nghỉ phép một năm”', reply: 'Tít! Thẻ đồng nghiệp ghi: nghỉ phép 365 ngày. “Bí mật nhé!” Đồng nghiệp tái mặt.', vent: 12, stars: 1 },
    ],
  },
  {
    id: 24, who: 'customer', kind: 'worker', at: 'shelf',
    line: 'Ở đây có wifi không em? Mật khẩu là gì thế?',
    right: { label: 'Chỉ mật khẩu', reply: 'Chỉ tờ giấy dán ở cửa: mật khẩu đây ạ. Khách cảm ơn, ngồi xổm cạnh kệ mì.', endure: 5 },
    wrong: [
      { label: 'Đọc mật khẩu dài như câu đố', reply: '“Mật khẩu là: tên-cái-kệ-onigiri-thứ-ba-viết-hoa-trừ-chữ-cuối...” Khách bỏ cuộc.', vent: 12, stars: 1 },
    ],
  },
  {
    id: 25, who: 'customer', kind: 'granny', at: 'till',
    line: 'Bà trả bằng xu nhé cháu. Một... hai... ơ, bà đếm tới đâu rồi nhỉ?',
    right: { label: 'Kiên nhẫn đếm cùng bà', reply: 'Đếm cùng bà từng xu một. Hàng phía sau thở dài, nhưng bà cười tít mắt.', endure: 8 },
    wrong: [
      { label: 'Cầm micro cho cả hàng đếm theo', reply: '“Cả nhà đếm cùng bà nào! Một! Hai!...” Cả hàng hò theo như hội làng.', vent: 14, stars: 1, gesture: 'shout' },
    ],
  },
  {
    id: 26, who: 'customer', kind: 'student', at: 'shelf',
    line: '(bật nhạc to, nhảy múa giữa lối đi) Quay TikTok xíu thôi mà chị!',
    right: { label: 'Nhắc khéo dừng lại', reply: '“Các em ơi, quay ở ngoài nhé.” Bọn nhóc lè lưỡi, tắt nhạc, đi ra.', endure: 6 },
    wrong: [
      { label: 'Nhảy chung, chiếm sóng', reply: 'Nhảy vào giữa khung hình, múa đẹp hơn cả bọn nhóc. Video nổi tiếng, cửa hàng cũng vậy.', vent: 18, stars: 2 },
    ],
  },
  {
    id: 27, who: 'manager',
    line: 'Hôm nay phải bán được năm mươi miếng Famichiki. Không thì... không thì ở lại!',
    right: { label: 'Mời khách thật nhiệt tình', reply: '“Famichiki vừa chiên đây ạ!” Mời tới khản cổ. Được ba mươi tám miếng.', endure: 7 },
    wrong: [
      { label: 'Treo biển “Mua một tặng quản lý”', reply: 'Biển to tướng: “Mua 1 Famichiki, tặng kèm 1 quản lý.” Khách cười nghiêng ngả.', vent: 16, stars: 2 },
      { label: 'Tự mua hết bằng điểm tích lũy', reply: 'Quẹt thẻ điểm, mua sạch năm mươi miếng, chia cho cả khu phố. Chỉ tiêu đạt!', vent: 14, stars: 1, gesture: 'eat' },
    ],
  },
  {
    id: 28, who: 'clerk',
    line: 'Nghe tớ kể chuyện người yêu cũ nhé. Mới có ba tiếng thôi mà...',
    right: { label: 'Ngồi nghe', reply: 'Nghe hết chương một tới chương bảy. Gật gù đúng lúc. Đồng nghiệp ôm cảm ơn.', endure: 6 },
    wrong: [
      { label: 'Khuyên qua micro cả cửa hàng', reply: '“Thông báo: người yêu cũ của bạn đồng nghiệp tôi... nên quên đi ạ!” Khách vỗ tay.', vent: 13, stars: 1, gesture: 'shout' },
    ],
  },
  {
    id: 29, who: 'customer', kind: 'tipsy', at: 'shelf',
    line: '(ngủ gục trên kệ tạp chí, ngáy khò khò) Khò... hức... khò...',
    right: { label: 'Đánh thức, gọi taxi', reply: 'Lay nhẹ, đưa chai nước, gọi taxi. Ông khách lảo đảo cúi chào: “Cảm ơn em...”', endure: 7 },
    wrong: [
      { label: 'Dán tem giá lên trán', reply: 'Dán tem “Giảm 50%” lên trán ông khách. Có bà cụ hỏi mua thật.', vent: 15, stars: 1 },
    ],
  },
  {
    id: 30, who: 'customer', kind: 'office', at: 'till',
    line: '(vừa nói điện thoại vừa chỉ trỏ, không thèm nhìn) ...ừ, ừ, cái kia, cái kia kìa!',
    right: { label: 'Đợi, đoán ý khách', reply: 'Đoán mãi mới ra “cái kia” là bao đũa. Khách vẫn chưa nhìn lấy một lần.', endure: 6 },
    wrong: [
      { label: 'Nói chen vào điện thoại', reply: 'Ghé sát điện thoại: “Xin chào! Anh ấy đang bận mua sandwich ạ!” Đầu dây kia im bặt.', vent: 14, stars: 1 },
    ],
  },
  {
    id: 31, who: 'customer', kind: 'office', at: 'till',
    line: 'Cho tôi hóa đơn đỏ, ghi tên công ty: “Công ty TNHH Thương mại Dịch vụ Kadoma Số Một”.',
    right: { label: 'Viết thật cẩn thận', reply: 'Viết từng chữ một, nắn nót như thư pháp. Khách kiểm tra ba lần rồi mới gật đầu.', endure: 6 },
    wrong: [
      { label: 'Ghi tên công ty thành biệt danh', reply: 'Ghi lên hóa đơn: “Công ty Mèo Lười Số Một”. Đóng dấu đỏ cái cộp. “Xong rồi ạ!”', vent: 13, stars: 1 },
    ],
  },
  {
    id: 32, who: 'customer', kind: 'parent', at: 'shelf',
    line: 'Con tôi khóc đòi kẹo nãy giờ. Cô dỗ giùm cháu một chút được không?',
    right: { label: 'Dỗ bé bằng nhãn dán', reply: 'Ngồi xuống, dán cho bé một nhãn ngôi sao. Bé nín, cười toe. Mẹ bé cảm ơn rối rít.', endure: 7 },
    wrong: [
      { label: 'Thông báo qua micro', reply: '“Thông báo: có một em bé đang khóc to nhất Kadoma ở kệ kẹo!” Bé nín bặt vì ngại.', vent: 14, stars: 1, gesture: 'shout' },
    ],
  },
  {
    id: 33, who: 'manager',
    line: 'Chào khách phải cúi đúng ba mươi độ, cười đúng hai giây! Tập lại cho tôi!',
    right: { label: 'Tập cúi chào', reply: 'Cúi ba mươi độ, cười hai giây, lặp lại năm mươi lần. Lưng mỏi rã rời.', endure: 7 },
    wrong: [
      { label: 'Cúi chín mươi độ, giọng robot', reply: 'Gập người chín mươi độ, giọng robot: “Kính. Chào. Quý. Khách.” Quản lý cạn lời.', vent: 15, stars: 1 },
    ],
  },
  {
    id: 34, who: 'customer', kind: 'worker', at: 'till',
    line: 'Một hộp bento thôi, nhưng cho tôi ba mươi đôi đũa, ba mươi thìa, ba mươi khăn ướt nhé.',
    right: { label: 'Đưa đủ cho khách', reply: 'Đếm đủ ba mươi đôi đũa, ba mươi thìa, ba mươi khăn. Túi to hơn cả hộp cơm.', endure: 6, gesture: 'carry' },
    wrong: [
      { label: 'Đưa một đôi và tranh vẽ 29 đôi', reply: 'Đưa một đôi đũa thật, kèm tờ giấy vẽ hai mươi chín đôi nữa: “Phần còn lại ạ.”', vent: 12, stars: 1 },
    ],
  },
  {
    id: 35, who: 'clerk',
    line: 'Hôm nay tớ đứng quầy nhé, cậu đi dọn nhà vệ sinh giùm tớ.',
    right: { label: 'Đi dọn', reply: 'Cọ sạch bóng từng góc. Đồng nghiệp đứng quầy ngáp dài.', endure: 8, gesture: 'carry' },
    wrong: [
      { label: 'Treo biển “Đóng cửa vĩnh viễn”', reply: 'Treo biển “Nhà vệ sinh đóng cửa vĩnh viễn” rồi quay về quầy: “Xong rồi đấy.”', vent: 14, stars: 1 },
    ],
  },
  {
    id: 36, who: 'customer', kind: 'grandpa', at: 'shelf',
    line: 'Chữ bé quá, ông không đọc được. Cháu đọc giùm ông từng món trên kệ này nhé.',
    right: { label: 'Đọc giùm ông', reply: 'Đọc từng nhãn một, chậm rãi, rõ ràng. Ông gật gù, mua đúng một gói bánh.', endure: 7 },
    wrong: [
      { label: 'Đọc như người dẫn chuyện anime', reply: 'Giọng dẫn chuyện anime: “Và thế là... gói mì ly HUYỀN THOẠI xuất hiện!” Ông vỗ tay.', vent: 13, stars: 1, gesture: 'shout' },
    ],
  },
  {
    id: 37, who: 'customer', kind: 'office', at: 'till',
    line: 'Sao giá tăng mười yên thế này?! Hôm qua còn rẻ hơn cơ mà!',
    right: { label: 'Giải thích lịch sự', reply: '“Giá do trụ sở quyết định ạ, em xin lỗi.” Khách càu nhàu nhưng vẫn trả.', endure: 6 },
    wrong: [
      { label: 'Tặng mười yên bằng một chiếc lá', reply: 'Đưa một chiếc lá khô: “Đây là mười yên của em ạ.” Khách nhìn chiếc lá rất lâu.', vent: 12, stars: 1 },
    ],
  },
  {
    id: 38, who: 'manager',
    line: 'Mai có thanh tra tới! Dọn sạch toàn bộ cửa hàng trong mười phút!',
    right: { label: 'Dọn thật nhanh', reply: 'Lau, xếp, quét như cơn lốc. Mười phút sau cửa hàng sáng bóng, người thì bơ phờ.', endure: 8, gesture: 'carry' },
    wrong: [
      { label: 'Dồn hết đồ vào phòng quản lý', reply: 'Dồn hết thùng hàng, chổi, xô vào phòng quản lý rồi khóa lại: “Sạch rồi ạ!”', vent: 16, stars: 2, gesture: 'carry' },
    ],
  },
  {
    id: 39, who: 'customer', kind: 'student', at: 'shelf',
    line: '(xé gói bánh trên kệ) Chị ơi, cái này ăn thử được không ạ?',
    right: { label: 'Nhắc khéo', reply: '“Bánh này phải mua rồi mới ăn em nhé.” Bọn nhóc đỏ mặt, đem ra quầy trả tiền.', endure: 6 },
    wrong: [
      { label: 'Mở thêm vài gói, tổ chức tiệc', reply: 'Xé thêm ba gói, bày ra kệ: “Tiệc thử bánh bắt đầu!” Bọn nhóc reo hò.', vent: 18, stars: 2, gesture: 'eat' },
    ],
  },
  {
    id: 40, who: 'customer', kind: 'tipsy', at: 'till',
    line: '(hát karaoke ngay tại quầy) Ôi tình yêu... hức... tình yêuuu ơiii...',
    right: { label: 'Cười, đợi ông hát xong', reply: 'Mỉm cười đợi hết bài. Ông khách cúi chào như ca sĩ rồi mới trả tiền.', endure: 7 },
    wrong: [
      { label: 'Cầm micro song ca', reply: 'Cầm micro song ca cùng ông, hát bè cực chuẩn. Cả hàng vỗ tay theo nhịp.', vent: 16, stars: 2, gesture: 'shout' },
    ],
  },
];

/** Something she can get up to on shift without anyone asking. */
export type Mischief = { id: 'snack' | 'nap' | 'mic' | 'walkout'; label: string; reply: string; vent: number; stars: number; gesture?: Gesture };

/** The free mischief of a shift: eating off the shelf, a nap in the back room, the microphone, and walking out. */
export const MISCHIEF: Mischief[] = [
  { id: 'snack', label: 'Ăn vụng đồ trên kệ', reply: 'Lấy onigiri trên kệ, khỏi quét mã, khỏi trả tiền. Ăn một cái, bỏ túi một cái.', vent: 10, stars: 1, gesture: 'eat' },
  { id: 'nap', label: 'Ngủ trên thùng hàng', reply: 'Nằm lên thùng mì ly, kéo tạp dề che mặt. Khò... Nửa tiếng trôi qua êm ru.', vent: 12, stars: 1 },
  { id: 'mic', label: 'Cầm micro phát thanh', reply: '“A lô a lô! Hôm nay cửa hàng có... cô nhân viên dễ thương nhất Kadoma ạ!”', vent: 15, stars: 2, gesture: 'shout' },
  { id: 'walkout', label: 'Bỏ ra ngoài giữa ca', reply: 'Thẻ vẫn bấm, người thì ra phố hóng gió. Lương vẫn chạy đều nhé.', vent: 10, stars: 1 },
];

/** The card when the manager catches her: `meek` clears the stars, `talkBack` keeps two and buys a head start. */
export const CAUGHT: { line: string; meek: Choice; talkBack: Choice } = {
  line: 'Bắt được rồi nhé! Em vừa bày trò gì thế hả?!',
  meek: { label: 'Dạ...', reply: '“Dạ... em xin lỗi ạ.” Quản lý mắng thêm một tràng rồi cho qua. Sao bay sạch.', endure: 5 },
  talkBack: { label: 'Cãi lại', reply: '“Tại quản lý xếp ca kỳ quá chứ ạ!” Quản lý há hốc mồm ba giây. Chạy thôi!', vent: 15, gesture: 'flee' },
};
