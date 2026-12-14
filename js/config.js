// Core game constants, pod hulls, equipment loadouts, cards, traps, and biomes

export const TRACK_CONFIG = {
  totalLengthApprox: 7000,
  numSamples: 1200,
  totalLaps: 3,
  baseWidth: 46,
  wallHeight: 22,
};

export const BIOMES = [
  {
    id: 'canyon',
    name: 'Colossus Canyon',
    nameVi: 'Hẻm Núi Tượng Đá',
    tStart: 0.0,
    tEnd: 0.17,
    groundColor: 0xe39b66,
    trackColor: 0xeeb37d,
    cliffColor: 0xc9744d,
    skyTop: 0x3eb8c8,
    skyHorizon: 0xf7d7a3,
    roughness: 0.22,
    grip: 0.92,
    desc: 'Cát nén chắc, địa hình ổn định — khởi đầu tốc độ cao qua những bức tượng cổ.',
  },
  {
    id: 'boulders',
    name: 'Boulder Rapids',
    nameVi: 'Thác Đá Gồ Ghề',
    tStart: 0.17,
    tEnd: 0.34,
    groundColor: 0xd47d4f,
    trackColor: 0xc97049,
    cliffColor: 0xa6533c,
    skyTop: 0x5696b8,
    skyHorizon: 0xf5b878,
    roughness: 0.95,
    grip: 0.78,
    desc: 'Đá lở mấp mô! Rung lắc cực mạnh, dễ nảy xe và mất lái nếu phóng quá nhanh.',
  },
  {
    id: 'skybridge',
    name: 'Sky Stone Bridge',
    nameVi: 'Cầu Đá Trên Không',
    tStart: 0.34,
    tEnd: 0.50,
    groundColor: 0xdba06b,
    trackColor: 0xf0c794,
    cliffColor: 0xb8764c,
    skyTop: 0x2fa9d6,
    skyHorizon: 0xffe2a8,
    roughness: 0.16,
    grip: 0.88,
    desc: 'Cung đường vừa cao trên không — dốc nhảy liên tiếp và tấm tăng tốc!',
  },
  {
    id: 'saltlake',
    name: 'Moon Salt Lake',
    nameVi: 'Hồ Muối Trơn Trượt',
    tStart: 0.50,
    tEnd: 0.68,
    groundColor: 0x6c86b8,
    trackColor: 0xdce9f7,
    cliffColor: 0x4c5885,
    skyTop: 0x1d254f,
    skyHorizon: 0x9b7eb8,
    roughness: 0.08,
    grip: 0.34,
    desc: 'Mặt muối nứt trơn như băng! Rất dễ văng đuôi — hãy drift mượt để tích Nitro.',
  },
  {
    id: 'hades',
    name: 'Hades Gorge',
    nameVi: 'Hẻm Núi Địa Ngục Hades',
    tStart: 0.68,
    tEnd: 0.84,
    groundColor: 0x3b2a2e,
    trackColor: 0x52393e,
    cliffColor: 0x261a1e,
    skyTop: 0x2b121c,
    skyHorizon: 0xe85d38,
    roughness: 0.55,
    grip: 0.76,
    desc: 'Khẻm núi lửa đen — dòng dung nham, mạch phun nhiệt và đường cua chữ S!',
  },
  {
    id: 'aqueduct',
    name: 'Dry Canal Ruins',
    nameVi: 'Cống Cổ & Đích Tốc Độ',
    tStart: 0.84,
    tEnd: 1.0,
    groundColor: 0xd68c5e,
    trackColor: 0xdfb088,
    cliffColor: 0x9e644c,
    skyTop: 0x425b8c,
    skyHorizon: 0xf4a072,
    roughness: 0.42,
    grip: 0.72,
    desc: 'Hành lang mái vòm cổ đại nhiều cột, tia laser quét và vũng dầu trơn!',
  },
];

export const POD_HULLS = [
  {
    id: 'scarf990',
    name: 'Red Scarf 990',
    subtitle: 'Cân bằng • Kiểu Anakin',
    color: 0xe64b35,
    accent: 0xf6c945,
    stats: { topSpeed: 1.0, accel: 1.0, handling: 1.0, weight: 1.0, maxHp: 100 },
  },
  {
    id: 'splitx',
    name: 'Split-X Crusher',
    subtitle: 'Hạng nặng • Đâm húc',
    color: 0xd97724,
    accent: 0x262322,
    stats: { topSpeed: 0.96, accel: 0.92, handling: 0.88, weight: 1.32, maxHp: 130 },
  },
  {
    id: 'turbodart',
    name: 'Azure Dart V2',
    subtitle: 'Siêu tốc • Mỏng nhẹ',
    color: 0x2596be,
    accent: 0xf4f1de,
    stats: { topSpeed: 1.08, accel: 1.08, handling: 1.08, weight: 0.80, maxHp: 85 },
  },
  {
    id: 'dunewarden',
    name: 'Sand Warden',
    subtitle: 'Bám đường • Chống rung',
    color: 0x3b8f6e,
    accent: 0xf0b44c,
    stats: { topSpeed: 0.98, accel: 1.02, handling: 1.14, weight: 1.05, maxHp: 110 },
  },
  {
    id: 'twinviper',
    name: 'Twin-Viper GT',
    subtitle: 'Thân dài • Drift siêu mượt',
    color: 0x8b5cf6,
    accent: 0x2de1fc,
    stats: { topSpeed: 1.05, accel: 1.04, handling: 1.12, weight: 0.94, maxHp: 95 },
  },
];

export const LOADOUT_ARMOR = [
  {
    id: 'ram',
    name: 'Cản Gai Đâm Húc',
    short: 'Ram Gai',
    icon: '🦏',
    desc: '+65% sát thương & đẩy văng khi húc đối thủ, giảm 30% tự thương.',
    ramDmgMult: 1.65,
    selfDmgMult: 0.70,
    incomingWeaponMult: 1.0,
    accelMult: 0.97,
    weightBonus: 0.15,
  },
  {
    id: 'repulsor',
    name: 'Giáp Phản Lực',
    short: 'Phản Lực',
    icon: '🛡️',
    desc: 'Giảm 40% sát thương vũ khí & bẫy; hất nhẹ kẻ chạm vào.',
    ramDmgMult: 1.15,
    selfDmgMult: 0.65,
    incomingWeaponMult: 0.60,
    accelMult: 0.99,
    weightBonus: 0.08,
  },
  {
    id: 'feather',
    name: 'Khung Siêu Nhẹ',
    short: 'Siêu Nhẹ',
    icon: '🪶',
    desc: '+12% gia tốc & bay xa hơn qua gờ đá, dễ bị húc văng hơn.',
    ramDmgMult: 0.80,
    selfDmgMult: 1.15,
    incomingWeaponMult: 1.05,
    accelMult: 1.12,
    weightBonus: -0.15,
  },
  {
    id: 'heavycage',
    name: 'Lồng Thép Sa Mạc',
    short: 'Lồng Thép',
    icon: '🧱',
    desc: '+25% trọng lượng & giảm 35% mọi sát thương va chạm, cực lì đòn.',
    ramDmgMult: 1.35,
    selfDmgMult: 0.55,
    incomingWeaponMult: 0.78,
    accelMult: 0.94,
    weightBonus: 0.25,
  },
];

export const LOADOUT_WEAPON = [
  {
    id: 'ion',
    name: 'Pháo Ion Kép',
    short: 'Pháo Ion',
    icon: '⚡',
    cooldown: 2.2,
    desc: 'Bắn 2 tia năng lượng về phía trước, làm chậm và gây 22 sát thương.',
  },
  {
    id: 'sidesaw',
    name: 'Lưỡi Cưa Plasma Hông',
    short: 'Cưa Hông',
    icon: '🪚',
    cooldown: 3.0,
    desc: 'Phóng lưỡi plasma sang 2 bên — cực mạnh khi kè xe sát đối thủ (34 sát thương).',
  },
  {
    id: 'emp',
    name: 'Xung EMP Tầm Gần',
    short: 'Xung EMP',
    icon: '🌀',
    cooldown: 4.5,
    desc: 'Tạo vòng xung điện quanh xe, ngắt động cơ & làm trượt mọi xe gần trong 2.2s.',
  },
  {
    id: 'mortar',
    name: 'Pháo Cầu Plasma',
    short: 'Cầu Plasma',
    icon: '☄️',
    cooldown: 3.4,
    desc: 'Bắn quả cầu plasma lớn phía trước — phát nổ diện rộng gây 30 sát thương.',
  },
];

export const LOADOUT_THRUSTER = [
  {
    id: 'overdrive',
    name: 'Tuabin Quá Tải',
    short: 'Quá Tải',
    icon: '🔥',
    desc: '+8% tốc độ tối đa & Nitro mạnh hơn, dễ rung lắc hơn trên đá.',
    topSpeedMult: 1.08,
    boostMult: 1.18,
    gripMult: 0.94,
    shakeMult: 1.12,
    driftChargeMult: 1.0,
  },
  {
    id: 'gyro',
    name: 'Cân Bằng Gyro',
    short: 'Gyro Ổn Định',
    icon: '🧭',
    desc: 'Giảm 50% rung lắc địa hình gồ ghề & +22% độ bám trên Hồ Muối.',
    topSpeedMult: 1.0,
    boostMult: 1.0,
    gripMult: 1.22,
    shakeMult: 0.50,
    driftChargeMult: 0.95,
  },
  {
    id: 'magdrift',
    name: 'Cuộn Cảm Drift',
    short: 'Mag-Drift',
    icon: '💨',
    desc: 'Tích Nitro khi drift nhanh gấp 1.7x và lấy lại lái mượt sau khi trượt.',
    topSpeedMult: 1.02,
    boostMult: 1.08,
    gripMult: 1.05,
    shakeMult: 0.90,
    driftChargeMult: 1.70,
  },
  {
    id: 'aerohop',
    name: 'Phản Lực Lướt Sóng',
    short: 'Lướt Sóng',
    icon: '🦅',
    desc: 'Tăng lực nâng đệm khí — giảm 40% rung lắc đá lở & tăng +5% tốc độ tối đa.',
    topSpeedMult: 1.05,
    boostMult: 1.05,
    gripMult: 1.08,
    shakeMult: 0.60,
    driftChargeMult: 1.15,
  },
];

export const LOADOUT_COCKPIT = [
  { id: 'scarf', name: 'Khăn Choàng Đỏ', icon: '🧣', desc: 'Biểu tượng Red Scarf bay phần phật theo tốc độ.' },
  { id: 'spoiler', name: 'Cánh Đuôi Đôi', icon: '🏁', desc: 'Cánh gió khí động học kép gắn sau buồng lái.' },
  { id: 'pennants', name: 'Cờ Đua Sa Mạc', icon: '🚩', desc: 'Hai cột cờ hiệu bay cao phía sau tàu.' },
  { id: 'spotlights', name: 'Đèn Pha Khung Lồng', icon: '🔦', desc: 'Khung lồng chống lật gắn đèn pha đôi rực sáng.' },
];

export const ENERGY_SWATCHES = [
  { id: 'cyan', name: 'Plasma Xanh', hex: 0x3ef0ff },
  { id: 'orange', name: 'Lửa Sebulba', hex: 0xff6b2b },
  { id: 'violet', name: 'Sấm Tím', hex: 0xc066ff },
  { id: 'lime', name: 'Lục Axit', hex: 0x4dff4d },
  { id: 'crimson', name: 'Đỏ Sith', hex: 0xff2a44 },
];

export const REWARD_CARDS = {
  hyperboost: {
    id: 'hyperboost',
    name: 'Siêu Tăng Tốc',
    icon: '🚀',
    color: '#ff7b29',
    desc: 'Bùng nổ tốc độ +55% trong 3.2s và miễn nhiễm trơn trượt.',
  },
  shield: {
    id: 'shield',
    name: 'Khiên Năng Lượng',
    icon: '🛡️',
    color: '#2dc7ff',
    desc: 'Miễn nhiễm sát thương & bẫy 5s, tự động hất văng xe đụng vào.',
  },
  rocket: {
    id: 'rocket',
    name: 'Tên Lửa Tầm Nhiệt',
    icon: '🎯',
    color: '#e63946',
    desc: 'Khóa mục tiêu xe phía trước gần nhất, nổ tung & làm khựng xe.',
  },
  repair: {
    id: 'repair',
    name: 'Sửa Chữa Nano',
    icon: '🔧',
    color: '#34c759',
    desc: 'Hồi ngay +45% độ bền xe và làm mát động cơ.',
  },
  dropmine: {
    id: 'dropmine',
    name: 'Thả Bẫy Phía Sau',
    icon: '💣',
    color: '#d946ef',
    desc: 'Thả vũng dầu + mìn xung điện ngay sau đuôi chặn kẻ bám đuổi!',
  },
  siphon: {
    id: 'siphon',
    name: 'Hút Tốc Độ EMP',
    icon: '🧲',
    color: '#facc15',
    desc: 'Hút năng lượng từ xe dẫn đầu gần nhất, tăng tốc cho bản thân!',
  },
};

export const CARD_KEYS = Object.keys(REWARD_CARDS);

export const BOT_NAMES = [
  'Sebulba-X',
  'Anakin-99',
  'Gasgano',
  'Ratts Tyerell',
  'Ody Mandrell',
  'Ben Quadinaros',
  'Mawhonic',
  'Teemto Pagalies',
];

export const RACER_COLORS = [
  0xe64b35, // Red Scarf
  0x2596be, // Azure
  0xd97724, // Amber
  0x3b8f6e, // Jade
  0x8b5cf6, // Violet
  0xec4899, // Magenta
];

export const PAINT_SWATCHES = [
  { id: 'scarf', name: 'Đỏ Khăn Choàng', hex: 0xe64b35, accent: 0xf6c945 },
  { id: 'tatooine', name: 'Xanh Anakin', hex: 0x2596be, accent: 0xf6c945 },
  { id: 'sebulba', name: 'Cam Sebulba', hex: 0xd96b27, accent: 0x262322 },
  { id: 'jade', name: 'Lục Sa Mạc', hex: 0x2f946e, accent: 0xf4c95d },
  { id: 'gold', name: 'Vàng Hoàng Kim', hex: 0xe6a825, accent: 0x2b2421 },
  { id: 'obsidian', name: 'Đen Thép', hex: 0x3b3a42, accent: 0x2de1fc },
  { id: 'ivory', name: 'Trắng Ngà', hex: 0xf0e6d2, accent: 0xe64b35 },
];
