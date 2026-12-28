// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:47 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG — VIEW hình động vẽ bằng SVG. PORT open-pos@104b3075:templates/front/partials/shop-theme/hieu-ung-dip-le.php.
/** Đèn trên cây thông: toạ độ theo khung 360 × 260 của noel-thong.svg. */
const LIGHTS = [[70, 95, 1], [105, 80, 2], [60, 135, 3], [115, 130, 1], [55, 155, 2], [135, 165, 3], [80, 195, 1], [35, 215, 2], [110, 220, 3], [150, 225, 1], [196, 143, 2], [222, 155, 3], [185, 195, 1], [230, 185, 2], [210, 215, 3], [180, 225, 1], [245, 230, 2]] as const;
const GLOW = { 1: '#FFE082', 2: '#FF8A80', 3: '#80D8FF' } as const;
export const TreeLights = () => <svg viewBox="0 0 360 260">{LIGHTS.map(([x, y, k]) => <circle key={`${x}-${y}`} className="hu-den" data-nhip={k} cx={x} cy={y} r="3.4" fill={GLOW[k]} />)}</svg>;

export const Reindeer = ({ x }: { x: number }) => (
  <g transform={`translate(${x},0)`}>
    <g className="hu-chan" stroke="#6D4C41" strokeWidth="3" strokeLinecap="round"><line x1="12" y1="62" x2="7" y2="82" /><line x1="40" y1="62" x2="47" y2="82" /></g>
    <g className="hu-chan" data-nguoc stroke="#5D4037" strokeWidth="3" strokeLinecap="round"><line x1="18" y1="62" x2="23" y2="82" /><line x1="34" y1="62" x2="29" y2="82" /></g>
    <circle cx="4" cy="52" r="3.5" fill="#EFEBE9" /><ellipse cx="26" cy="56" rx="22" ry="10" fill="#8D6E63" /><path d="M40 52 L51 36 L60 38 L50 56 Z" fill="#8D6E63" />
    <ellipse cx="59" cy="36" rx="9" ry="5.5" fill="#8D6E63" /><circle cx="62" cy="34.5" r="1.2" fill="#3E2723" />
    <path d="M54 32 L50 20 L46 15 M50 20 L54 13 M58 31 L60 19 L57 12 M60 19 L66 14" stroke="#5D4037" strokeWidth="2" fill="none" strokeLinecap="round" />
  </g>
);
export const Sleigh = () => (
  <g>
    <path d="M8 84 H100 Q112 84 113 72" stroke="#7A4E2D" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M28 74 V84 M80 74 V84" stroke="#7A4E2D" strokeWidth="2" />
    <ellipse cx="42" cy="36" rx="17" ry="13" fill="#A1887F" /><rect x="58" y="27" width="15" height="15" rx="2" fill="#F2C230" /><rect x="64" y="27" width="3" height="15" fill="#B71C1C" />
    <path d="M14 74 L18 46 Q20 40 28 40 L72 40 Q80 40 82 48 L98 74 Z" fill="#B71C1C" /><path d="M20 48 H78" stroke="#F2C230" strokeWidth="2" />
    <path d="M96 60 L162 54 M96 62 L237 54" stroke="#7A4E2D" strokeWidth="1.4" fill="none" />
  </g>
);
export const Snowman = () => (
  <svg viewBox="0 0 140 170" width="140" height="170">
    <ellipse cx="70" cy="166" rx="46" ry="5" fill="#B0BEC5" opacity="0.5" /><path d="M48 88 L18 72 M26 76 L19 63" stroke="#6D4C41" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <g className="hu-tay"><path d="M92 88 L122 66 M114 72 L125 60" stroke="#6D4C41" strokeWidth="3.5" fill="none" strokeLinecap="round" /></g>
    <g fill="#FFFFFF" stroke="#CFD8DC" strokeWidth="2"><circle cx="70" cy="136" r="31" /><circle cx="70" cy="90" r="24" /></g>
    <g fill="#37474F"><circle cx="70" cy="84" r="2.6" /><circle cx="70" cy="95" r="2.6" /><circle cx="70" cy="128" r="2.8" /></g>
    <g className="hu-dau">
      <circle cx="70" cy="51" r="18" fill="#FFFFFF" stroke="#CFD8DC" strokeWidth="2" /><circle cx="64" cy="47" r="2.2" fill="#263238" /><circle cx="76" cy="47" r="2.2" fill="#263238" />
      <path d="M70 52 L87 55 L70 57 Z" fill="#F57C00" /><path d="M63 60 Q70 64 77 60" stroke="#263238" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <rect x="56" y="20" width="28" height="17" rx="2" fill="#263238" /><rect x="49" y="35" width="42" height="5" rx="2" fill="#263238" /><rect x="56" y="31" width="28" height="4" fill="#B71C1C" />
    </g>
    <path d="M50 68 Q70 76 90 68 L91 75 Q70 82 49 75 Z" fill="#B71C1C" /><path d="M80 74 L84 94 L76 94 L74 75 Z" fill="#B71C1C" />
  </svg>
);
export const Bird = ({ x, y, scale, delay }: { x: number; y: number; scale: number; delay: number }) => (
  <g transform={`translate(${x},${y}) scale(${scale})`}><g className="hu-chim" style={{ animationDelay: `${delay}s` }}>
    <path d="M2 30 Q14 24 30 32 M4 42 Q16 34 30 34 M10 52 Q20 42 32 36" stroke="#8A5A14" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M30 32 Q50 22 72 28 Q80 30 84 28 L114 24 L86 33 Q78 38 66 40 Q44 44 30 32 Z" fill="#8A5A14" /><path d="M78 27 Q75 14 86 7 Q82 18 84 26 Z" fill="#A9782A" /><circle cx="80" cy="30" r="1.4" fill="#FBF3E4" />
    <g className="hu-canh-chim" style={{ animationDelay: `${delay}s` }}><path d="M50 31 Q42 8 22 3 Q38 18 42 33 Z" fill="#A9782A" /></g>
  </g></g>
);
export const Lantern = () => (
  <svg viewBox="0 0 60 132" width="60" height="132">
    <path d="M30 0 V40" stroke="#8E0F15" strokeWidth="1.6" /><rect x="19" y="38" width="22" height="7" rx="2" fill="#E0A83A" /><ellipse cx="30" cy="72" rx="25" ry="28" fill="#D32F2F" /><ellipse className="hu-den" cx="30" cy="72" rx="15" ry="20" fill="#FFB74D" />
    <path d="M30 44 V100 M18 47 Q10 72 18 97 M42 47 Q50 72 42 97" stroke="#9E0C24" strokeWidth="1.4" fill="none" /><rect x="20" y="98" width="20" height="6" rx="2" fill="#E0A83A" /><path d="M24 104 V128 M30 104 V131 M36 104 V128" stroke="#E0A83A" strokeWidth="1.6" />
  </svg>
);
export const Firework = ({ color }: { color: string }) => (
  <svg viewBox="-60 -60 120 120" width="120" height="120"><g stroke={color} strokeWidth="2.4" strokeLinecap="round">{Array.from({ length: 12 }, (_, i) => <line key={i} x1="0" y1="-14" x2="0" y2="-52" transform={`rotate(${i * 30})`} />)}</g><circle r="5" fill={color} /></svg>
);
