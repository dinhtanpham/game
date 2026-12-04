import type { Choice } from './situations';

/** Who stops her on the street: someone passing by, or a police officer on patrol. */
export type StreetWho = 'passerby' | 'police';
/**
 * Something that happens to her out on the streets of Kadoma, with the same two ways out as a situation on shift.
 * `kind` is how the passer-by looks and sounds; `riding` keeps it for when she is on her bicycle.
 */
export type StreetSituation = { id: number; who: StreetWho; kind: string; riding?: boolean; line: string; right: Choice; wrong: Choice[] };

/** The street situations. None costs her a yen; the police only ever talk. */
export const STREET_SITUATIONS: StreetSituation[] = [
  {
    id: 101, who: 'passerby', kind: 'obachan',
    line: 'Ối cháu! Ăn kẹo đi này. Mà cháu có người yêu chưa? Lương tháng bao nhiêu?',
    right: { label: 'Nhận kẹo, trả lời lễ phép', reply: 'Nhận viên kẹo, cười trừ trả lời từng câu. Bác hỏi thêm mười câu nữa mới chịu đi.', endure: 6 },
    wrong: [{ label: 'Hỏi ngược lại bác', reply: '“Thế bác có người yêu chưa? Lương hưu bao nhiêu ạ?” Bác há hốc, rồi cười phá lên.', vent: 13, stars: 1 }],
  },
  {
    id: 102, who: 'passerby', kind: 'obachan',
    line: 'Cháu xách giùm bác mấy túi này về nhà nhé. Gần thôi, ba cây số!',
    right: { label: 'Xách giùm', reply: 'Xách bốn túi to, đi ba cây số. Bác dúi cho một nắm kẹo, tay thì rã rời.', endure: 7, gesture: 'carry' },
    wrong: [{ label: 'Mặc cả: một túi một viên kẹo', reply: '“Một túi một viên kẹo, túi nặng hai viên ạ.” Bác trả giá, cuối cùng chốt ba viên.', vent: 12, stars: 1 }],
  },
  {
    id: 103, who: 'passerby', kind: 'tipsy',
    line: '(ôm cột điện) Ga Kyobashi... hức... đi lối nào hả em?',
    right: { label: 'Chỉ đường cẩn thận', reply: 'Chỉ đường, vẽ cả sơ đồ lên giấy. Ông khách cúi chào cái cột điện rồi mới đi.', endure: 6 },
    wrong: [{ label: 'Chỉ đường vòng cả Kadoma', reply: '“Cứ đi theo hướng mặt trời lặn, rẽ ở con mèo thứ ba ạ.” Ông gật gù đi mất.', vent: 14, stars: 1 }],
  },
  {
    id: 104, who: 'passerby', kind: 'office',
    line: 'Người Osaka mà! Nói “なんでやねん” thử xem nào, chuẩn chưa?',
    right: { label: 'Nói lí nhí cho qua', reply: '“...なんでやねん.” Lí nhí như muỗi. Ông ta lắc đầu: “Chưa đạt!”', endure: 5 },
    wrong: [{ label: 'Tsukkomi bằng quạt giấy', reply: 'Rút quạt giấy harisen, bốp một cái thật kêu: “なんでやねん！” Cả phố vỗ tay.', vent: 18, stars: 2, gesture: 'shoo' }],
  },
  {
    id: 105, who: 'passerby', kind: 'tourist',
    line: 'Excuse me! Dotonbori? Chụp giùm tôi tấm ảnh tạo dáng Glico nhé!',
    right: { label: 'Chỉ đường, chụp ảnh', reply: 'Chỉ đường ra tàu, chụp ba tấm đẹp. Khách du lịch cảm ơn rối rít.', endure: 6 },
    wrong: [{ label: 'Tạo dáng chiếm hết khung', reply: 'Tự đứng tạo dáng Glico chiếm trọn khung hình. Ông khách chỉ còn lộ cái tai.', vent: 13, stars: 1 }],
  },
  {
    id: 106, who: 'passerby', kind: 'scout',
    line: 'Chị ơi! Khảo sát năm phút thôi! Chị có muốn đổi đời không ạ?',
    right: { label: 'Từ chối lịch sự', reply: '“Cảm ơn, tôi đang vội ạ.” Cúi đầu, đi nhanh. Anh ta đuổi theo thêm mười mét.', endure: 6 },
    wrong: [{ label: 'Khảo sát ngược lại anh ta', reply: '“Câu một: anh có hạnh phúc không? Câu hai...” Tới câu hai mươi thì anh ta bỏ chạy.', vent: 14, stars: 1 }],
  },
  {
    id: 107, who: 'passerby', kind: 'cyclist',
    line: '(đạp xe ngược chiều, suýt tông) Tránh ra! Đi đứng kiểu gì thế hả?!',
    right: { label: 'Né sang, cúi đầu', reply: 'Nép sát tường, cúi đầu: 「すみません」. Rõ ràng ông ấy đi ngược chiều mà.', endure: 7 },
    wrong: [{ label: 'Giơ biển “Một chiều” tự chế', reply: 'Rút tấm bìa vẽ biển “Một chiều”, giơ cao hô to. Ông ta lủi sang đường khác.', vent: 15, stars: 1, gesture: 'shout' }],
  },
  {
    id: 108, who: 'passerby', kind: 'neighbour',
    line: 'Túi rác hôm qua là của cháu phải không? Chai nhựa phải bóc nhãn ra chứ!',
    right: { label: 'Xin lỗi, phân loại lại', reply: 'Bóc từng cái nhãn, rửa từng cái chai. Bác hàng xóm gật gù đứng giám sát.', endure: 7, gesture: 'carry' },
    wrong: [{ label: 'Dán nhãn phân loại lên áo bác', reply: 'Dán nhãn “Rác cháy được” lên áo bác: “Bác cũng phân loại đi ạ.” Bác đứng hình.', vent: 13, stars: 1 }],
  },
  {
    id: 109, who: 'passerby', kind: 'kid',
    line: 'Chị ơi! Bấm chuông nhà người ta rồi chạy không? Không dám à?',
    right: { label: 'Nhắc khéo bọn nhóc', reply: '“Làm phiền người ta đấy nhé.” Bọn nhóc lè lưỡi chạy mất, rồi lại thò đầu ra.', endure: 5 },
    wrong: [{ label: 'Bấm cả dãy chuông rồi chạy', reply: 'Kính coong! Kính coong! Bấm nguyên một dãy rồi chạy trước cả bọn nhóc.', vent: 16, stars: 2, gesture: 'flee' }],
  },
  {
    id: 110, who: 'passerby', kind: 'tipsy',
    line: 'Em ơi, cho chú mượn trăm yên mua lon nước. Mai chú trả, thề!',
    right: { label: 'Từ chối khéo', reply: '“Cháu không mang tiền lẻ ạ.” Chú gãi đầu, đi hỏi cái máy bán nước.', endure: 6 },
    wrong: [{ label: 'Đưa đồng xu socola', reply: 'Đưa đồng trăm yên bằng socola: “Ăn được luôn đấy chú.” Chú cắn thử, gật gù.', vent: 12, stars: 1 }],
  },
  {
    id: 111, who: 'police', kind: 'police', riding: true,
    line: 'Này cô! Đèn xe đạp không sáng kìa. Xuống xe cho tôi xem nào.',
    right: { label: 'Xin lỗi, dắt bộ', reply: 'Xuống xe, cúi đầu xin lỗi, dắt bộ một đoạn. Cảnh sát gật đầu cho đi.', endure: 6 },
    wrong: [{ label: 'Ngậm đèn pin điện thoại', reply: 'Bật đèn pin điện thoại, ngậm vào miệng: “Shángg rồi ạ!” Cảnh sát nhịn cười.', vent: 13, stars: 1 }],
  },
  {
    id: 112, who: 'police', kind: 'police', riding: true,
    line: 'Vừa đạp xe vừa cầm ô là vi phạm đấy nhé. Biết chưa?',
    right: { label: 'Cất ô, xin lỗi', reply: 'Gập ô, xin lỗi, chịu ướt một chút. Cảnh sát dặn thêm ba điều rồi cho qua.', endure: 6 },
    wrong: [{ label: 'Đội ô lên đầu như mũ', reply: 'Buộc ô lên đầu như cái mũ: “Tay không cầm nhé!” Cảnh sát gãi đầu.', vent: 14, stars: 1 }],
  },
  {
    id: 113, who: 'police', kind: 'police',
    line: 'Xin lỗi, kiểm tra một chút. Cô đi đâu đấy? Cho tôi xem túi được không?',
    right: { label: 'Hợp tác', reply: 'Mở túi cho xem: ví, khăn tay, kẹo của bà cụ. “Cảm ơn hợp tác.”', endure: 7 },
    wrong: [{ label: 'Mời cảnh sát ăn onigiri', reply: 'Mở túi ra toàn onigiri, dúi cho anh một cái: “Hối lộ bằng cơm nắm ạ.” Anh cười.', vent: 15, stars: 1, gesture: 'eat' }],
  },
  {
    id: 114, who: 'police', kind: 'police', riding: true,
    line: 'Xe này đăng ký chống trộm chưa? Đọc số đăng ký cho tôi nghe.',
    right: { label: 'Đọc số đăng ký', reply: 'Đọc từng con số trên tem đăng ký. Cảnh sát tra máy, gật đầu cho đi.', endure: 6 },
    wrong: [{ label: 'Giới thiệu xe như người yêu', reply: '“Đây là bạn đời của tôi, tên là Cam. Mười năm rồi đấy ạ.” Cảnh sát cạn lời.', vent: 13, stars: 1 }],
  },
];

/** The card when the police catch her on the street: `meek` clears the stars, `talkBack` keeps two and buys a head start. */
export const POLICE_CAUGHT: { line: string; meek: Choice; talkBack: Choice } = {
  line: 'Đứng lại! Cảnh sát đây! Chạy gì mà chạy?!',
  meek: { label: 'Dạ...', reply: '“Dạ... cháu xin lỗi.” Cảnh sát nhắc nhở một hồi rồi cho về. Không phạt gì cả.', endure: 5 },
  talkBack: { label: 'Cãi lại', reply: '“Cháu đang tập chạy marathon ạ!” Cảnh sát ngớ ra. Chạy tiếp thôi!', vent: 15, gesture: 'flee' },
};
