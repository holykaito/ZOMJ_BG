/**
 * Bảng "Thông tin cập nhật" (nút trên header trong trận). Đợt mới nhất đứng đầu; bảng chỉ hiện đợt đầu tiên.
 * Mỗi lần đổi thức thần hoặc lá sự kiện: thêm một đợt vào đầu mảng. Giá trị "nay" của đợt đầu được test đối chiếu với data/shikigami.seed.json.
 */
import type { TileType } from '@zomj/game-core';

export interface CardChange {
  id: string;
  /** Chiến lực gốc [trước, nay]. */
  power?: [number, number];
  /** Kỹ năng [trước, nay], chỉ nói phần thay đổi. */
  skill?: [string, string];
}
export interface EventChange {
  id: string;
  /** Hiệu ứng [trước, nay], chỉ nói phần thay đổi. */
  effect: [string, string];
}
export interface GameUpdate {
  id: string;
  /** Ngày cập nhật, dd/mm/yyyy. */
  date: string;
  /** Luật chung (không thuộc một thẻ hay lá cụ thể). `tile` = hình ô minh họa. */
  rules?: { title: string; tile: TileType; change: [string, string] }[];
  cards: CardChange[];
  events: EventChange[];
}

export const UPDATES: GameUpdate[] = [
  {
    id: '2026-12-29',
    date: '29/12/2026',
    cards: [
      { id: 'huy-da-co', skill: ['Mỗi ô đi qua có 25% nhận 10 linh thạch.', 'Nhận 30 linh thạch. Càng ít linh thạch so với người khác thì tỉ lệ càng cao: từ 25% tới 100%.'] },
      { id: 'ngoc-tao-tien', skill: ['Thắng cặp: 1 đồng minh được cộng phần chiến lực chênh lệch.', 'Đồng minh được cộng phần chênh lệch và thêm 2.'] },
      { id: 'bat-tuong-ho-thien', skill: ['Gieo ra 1 hoặc 6 thì bản thân +3 chiến lực ở trận kế tiếp.', 'Đầu trận, lắc 1 xúc xắc: ra 1 hoặc 6 thì mọi đối thủ -3 chiến lực.'] },
      { id: 'nhat-muc-lien', skill: ['Đặt lá chắn lên 1 lãnh địa của mình.', 'Thêm: đối thủ tấn công lãnh địa của bạn bị khóa ngẫu nhiên 1 thức thần trong đội tấn công, kéo dài 2 lượt.'] },
      { id: 'thanh-hanh-dang', skill: ['+50 linh thạch khi thắng người chơi khác, không tính tranh lãnh địa.', '+50 linh thạch khi thắng trận bất kỳ, kể cả lãnh địa, Yêu quái và Boss.'] },
      { id: 'yen-yen-la', skill: ['Đổi chỗ 2 thẻ đối phương; hồi chiêu 3 lượt.', 'Thẻ bị đổi không thuộc hệ Quang hoặc Hỏa còn bị -1 chiến lực; hồi chiêu 2 lượt.'] },
      { id: 'khoi-loi-su', skill: ['Đẩy 1 người chơi 1 ô, không kích hoạt ô đó.', 'Người bị đẩy phải xử lý ô mới.'] },
      { id: 'truy-nguyet-than', skill: ['Gieo ra 1 hoặc 6: nhận 80 linh thạch.', 'Nhận 100 linh thạch và bản thân +2 chiến lực ở trận kế tiếp (không cộng dồn).'] },
      { id: 'thuc-mong-mo', skill: ['Tỉ lệ ban đầu 50%.', 'Tỉ lệ ban đầu 70%.'] },
      { id: 'toa-phu', skill: ['+200 linh thạch mỗi lần qua ô Xuất phát.', '+100 linh thạch mỗi lần qua ô Xuất phát, +75 linh thạch mỗi lần đi qua một lãnh địa.'] },
    ],
    events: [],
  },
  {
    id: '2026-12-28',
    date: '28/12/2026',
    rules: [
      { title: 'Phá và chiếm lãnh địa', tile: 'territory', change: ['Thắng lãnh địa cấp 1 là được chiếm.', 'Lãnh địa cấp 1 bị phá thì về cấp 0, vẫn của chủ cũ. Thắng lãnh địa cấp 0 mới được chiếm.'] },
      { title: 'Nâng cấp lãnh địa', tile: 'territory', change: ['Mỗi lần nâng cấp +1 VP; vừa mua xong nâng cấp được ngay.', 'Mỗi lần nâng cấp +2 VP (cấp 1/2/3: 1/3/5 VP). Lượt mua hoặc chiếm thì chưa nâng cấp được. Dựng lại từ cấp 0: 100 linh thạch.'] },
      { title: 'Giao tranh trong lượt', tile: 'monster', change: ['Tối đa 1 trận mỗi lượt, không tính Boss.', 'Không giới hạn. Gặp nhiều người cùng ô thì thách đấu được từng người; mỗi cặp vẫn chỉ đấu trực tiếp 1 trận mỗi vòng.'] },
      { title: 'Lá sự kiện trong lượt', tile: 'event', change: ['Chỉ rút 1 lá mỗi lượt.', 'Mỗi lần tới ô Sự kiện đều rút 1 lá.'] },
    ],
    cards: [],
    events: [],
  },
  {
    id: '2026-12-25',
    date: '25/12/2026',
    rules: [
      { title: 'Triệu hồi', tile: 'summon', change: ['SSR 10% ở vòng 1, tăng dần.', 'SSR 2% ở vòng 1-3, 6% từ vòng 4, 10% từ vòng 7. Từ vòng 10 như cũ.'] },
      { title: 'Thương hội', tile: 'merchant', change: ['Mỗi thẻ bày bán 10% là SSR ở vòng 1.', 'Mỗi thẻ bày bán theo cùng tỉ lệ với Triệu hồi.'] },
    ],
    cards: [],
    events: [
      { id: 'EVT27', effect: ['30% ra SSR ở mọi vòng.', 'SSR 6% ở vòng 1-3, 15% ở vòng 4-6, 22,5% ở vòng 7-9, 30% từ vòng 10.'] }, // Thần Vực Triệu Linh
    ],
  },
  {
    id: '2026-12-24',
    date: '24/12/2026',
    cards: [
      { id: 'bach-vo-thuong', skill: ['Giảm 2 chiến lực đối diện.', 'Giảm 2 chiến lực đối diện và chặn mọi kỹ năng tăng chiến lực cho thẻ đó.'] },
      { id: 'bat-nha', power: [3, 4] },
      { id: 'co-doc-su', skill: ['Mỗi đối thủ SR bị -1 chiến lực.', 'Mọi đối thủ hệ Mộc bị -2 chiến lực.'] },
      { id: 'di-tan-chan-thien', power: [4, 5], skill: ['Hồi chiêu 3 lượt.', 'Hồi chiêu 2 lượt.'] },
      { id: 'ho-diep-tinh', skill: ['25% phát thêm kỹ năng của đồng minh.', '40% phát thêm kỹ năng của đồng minh.'] },
      { id: 'hoa-dieu-quyen', skill: ['Chỉ dùng Suối Linh Tuyền có sẵn trên bàn.', 'Đầu lượt của bạn, thêm 2 ô ngẫu nhiên thành Suối Linh Tuyền tới hết lượt.'] },
      { id: 'khieu-ca', power: [3, 4] },
      { id: 'khieu-de', skill: ['Tích lũy tối đa +3 chiến lực.', 'Tích lũy tới mạnh nhất 7 chiến lực.'] },
      { id: 'khoi-loi-su', power: [4, 5] },
      { id: 'nhat-hoa-phuong', skill: ['Bị mất VP thì hồi lại 1 VP, hồi chiêu 3 lượt.', 'Thua người chơi khác 1-2: đối thủ không được cộng VP, lãnh địa không bị hạ cấp hay chiếm.'] },
      { id: 'son-dong', skill: ['Giảm 50 linh thạch khi nâng cấp lãnh địa.', 'Giảm 100 linh thạch khi nâng cấp lãnh địa.'] },
      { id: 'thanh-oa-tu-khi', skill: ['Làm mới hàng miễn phí 1 lần.', 'Vẫn làm mới hàng, thêm: Thương hội dễ bán thẻ SR và SSR hơn.'] },
      { id: 'thiet-thu', skill: ['Giảm 50 linh thạch khi mua lãnh địa.', 'Giảm 100 linh thạch khi mua lãnh địa.'] },
      { id: 'thuc-mong-mo', skill: ['Tỉ lệ khóa kỹ năng bắt đầu từ 40%.', 'Tỉ lệ khóa kỹ năng bắt đầu từ 50%.'] },
      { id: 'toa-phu', skill: ['+100 linh thạch mỗi lần qua Xuất phát.', '+200 linh thạch mỗi lần qua Xuất phát.'] },
      { id: 'truy-nguyet-than', skill: ['Gieo ra 1 hoặc 6: +50 linh thạch.', 'Gieo ra 1 hoặc 6: +80 linh thạch.'] },
    ],
    events: [
      { id: 'EVT01', effect: ['Nhận 100 linh thạch.', 'Nhận 100 linh thạch, mỗi vòng tăng 25, tối đa 500.'] }, // Thần Tài Ban Phúc
      { id: 'EVT02', effect: ['Nhận 1 thức thần SR.', 'Nhận 1 thức thần SR; từ vòng 10 nhận SSR.'] }, // Linh Khế Kỳ Duyên
      { id: 'EVT06', effect: ['+1 chiến lực mỗi thức thần ở trận kế tiếp.', '+2 chiến lực mỗi thức thần ở trận kế tiếp.'] }, // Bách Quỷ Tụ Linh
      { id: 'EVT08', effect: ['Mất tối đa 100 linh thạch.', 'Mất 100 linh thạch, mỗi vòng tăng 25, tối đa 500.'] }, // Bách Quỷ Dạ Hành
      { id: 'EVT10', effect: ['-1 chiến lực mỗi thức thần ở trận kế tiếp.', '-2 chiến lực mỗi thức thần ở trận kế tiếp.'] }, // Linh Lực Suy Kiệt
      { id: 'EVT13', effect: ['Lấy tối đa 100 linh thạch của một đối thủ.', 'Lấy 100 linh thạch của một đối thủ, mỗi vòng tăng 15, tối đa 300.'] }, // Yêu Hồ Đạo Bảo
      { id: 'EVT17', effect: ['Chỉ lấy được thức thần R.', 'Từ vòng 7 lấy được cả SR, từ vòng 14 cả SSR.'] }, // Linh Khế Đoạt Hồn
      { id: 'EVT19', effect: ['Mất 50 linh thạch mỗi lãnh địa.', 'Mất 50 linh thạch mỗi lãnh địa, mỗi vòng tăng 10, tối đa 200.'] }, // Bách Quỷ Đại Náo
      { id: 'EVT21', effect: ['Thức thần nhận được luôn là R.', 'Từ vòng 7 là SR, từ vòng 14 là SSR.'] }, // Bình An Đại Hội
      { id: 'EVT25', effect: ['Thấp VP nhất nhận 150 linh thạch và 1 SR; cao VP nhất mất tối đa 100.', 'Thấp VP nhất nhận 200 (mỗi vòng tăng 20, tối đa 500) và 1 SR, từ vòng 10 là SSR; cao VP nhất mất 150 (mỗi vòng tăng 15, tối đa 400).'] }, // Thiên Thần Phán Quyết
      { id: 'EVT27', effect: ['Nhận 1 SR thuộc hệ đã chọn.', 'Nhận 1 SR thuộc hệ đã chọn, 30% là SSR.'] }, // Thần Vực Triệu Linh
      { id: 'EVT31', effect: ['Chỉ đổi được thức thần R và SR.', 'Đổi được cả SSR.'] }, // Linh Hồn Hoán Đổi
      { id: 'EVT32', effect: ['Thưởng 150 linh thạch.', 'Thưởng 150 linh thạch, mỗi vòng tăng 25, tối đa 500, tính theo vòng ra lệnh.'] }, // Bách Quỷ Truy Nã
    ],
  },
];
