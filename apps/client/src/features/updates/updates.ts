/**
 * Bảng "Thông tin cập nhật" (nút trên header trong trận). Đợt mới nhất đứng đầu; bảng chỉ hiện đợt đầu tiên.
 * Mỗi lần đổi thức thần: thêm một đợt vào đầu mảng. Giá trị "nay" của đợt đầu được test đối chiếu với data/shikigami.seed.json.
 */
export interface CardChange {
  id: string;
  /** Chiến lực gốc [trước, nay]. */
  power?: [number, number];
  /** Kỹ năng [trước, nay], chỉ nói phần thay đổi. */
  skill?: [string, string];
}
export interface GameUpdate {
  id: string;
  /** Ngày cập nhật, dd/mm/yyyy. */
  date: string;
  cards: CardChange[];
}

export const UPDATES: GameUpdate[] = [
  {
    id: 'dot-29',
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
  },
];
