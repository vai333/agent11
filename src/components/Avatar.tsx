import type { AvatarKind } from "@/lib/story";

/** Original flat portraits of the Inner Circle, drawn in SVG (200×200, circle-clipped). */
export default function Avatar({ kind, bg }: { kind: AvatarKind; bg: string }) {
  const id = `clip-${kind}`;
  return (
    <svg viewBox="0 0 200 200" className="avatar-svg" role="img" aria-label={kind}>
      <defs>
        <clipPath id={id}>
          <circle cx="100" cy="100" r="100" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="200" height="200" fill={bg} />
        {PORTRAITS[kind]}
      </g>
    </svg>
  );
}

const SKIN_A = "#E9B48C";
const SKIN_B = "#C98E64";
const SKIN_C = "#B07A52";

const PORTRAITS: Record<AvatarKind, React.ReactNode> = {
  // You: short hair, round glasses, navy blazer, white shirt
  founder: (
    <g>
      <path d="M38 200 C40 160 62 142 100 142 C138 142 160 160 162 200 Z" fill="#1F2A44" />
      <path d="M84 142 L100 176 L116 142 Z" fill="#F7F4EE" />
      <path d="M92 150 L100 176 L108 150 L104 146 L96 146 Z" fill="#9A7434" />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_B} />
      <ellipse cx="100" cy="96" rx="30" ry="35" fill={SKIN_B} />
      <path d="M68 92 C66 62 84 52 102 52 C124 52 136 66 132 92 C128 78 118 70 100 72 C86 73 74 78 68 92 Z" fill="#1B1716" />
      <circle cx="88" cy="98" r="9" fill="none" stroke="#1B1716" strokeWidth="2.4" />
      <circle cx="113" cy="98" r="9" fill="none" stroke="#1B1716" strokeWidth="2.4" />
      <path d="M97 98 L104 98" stroke="#1B1716" strokeWidth="2.4" />
    </g>
  ),
  // Mother: hair bun, bindi, pink saree with gold border
  mother: (
    <g>
      <path d="M34 200 C36 158 62 140 100 140 C138 140 164 158 166 200 Z" fill="#D86A5A" />
      <path d="M118 142 C140 150 150 172 146 200 L128 200 C130 176 124 158 108 146 Z" fill="#C9A96E" />
      <rect x="88" y="116" width="24" height="30" rx="10" fill={SKIN_A} />
      <circle cx="100" cy="56" r="17" fill="#2A1F1C" />
      <ellipse cx="100" cy="96" rx="30" ry="35" fill={SKIN_A} />
      <path d="M68 100 C64 66 82 58 100 58 C118 58 136 66 132 100 C128 84 118 74 100 73 C84 74 72 84 68 100 Z" fill="#2A1F1C" />
      <circle cx="100" cy="86" r="3.2" fill="#C2503E" />
      <circle cx="70" cy="108" r="3" fill="#C9A96E" />
      <circle cx="130" cy="108" r="3" fill="#C9A96E" />
    </g>
  ),
  // Executive Assistant: ponytail, headset, lavender top
  assistant: (
    <g>
      <path d="M40 200 C42 160 64 144 100 144 C136 144 158 160 160 200 Z" fill="#9B6BB8" />
      <path d="M86 144 C90 156 110 156 114 144 Z" fill={SKIN_C} />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_C} />
      <path d="M128 70 C150 76 156 110 146 140 C140 118 136 96 124 84 Z" fill="#3A2622" />
      <ellipse cx="100" cy="96" rx="29" ry="34" fill={SKIN_C} />
      <path d="M70 96 C66 64 84 56 102 56 C122 56 136 68 130 92 C120 80 98 70 70 96 Z" fill="#3A2622" />
      <path d="M68 96 C68 70 82 60 100 60 C118 60 132 70 132 96" fill="none" stroke="#1F2A44" strokeWidth="4" />
      <rect x="62" y="90" width="10" height="18" rx="4" fill="#1F2A44" />
      <path d="M67 108 C68 122 78 128 90 126" fill="none" stroke="#1F2A44" strokeWidth="3" />
      <circle cx="91" cy="126" r="3" fill="#1F2A44" />
    </g>
  ),
  // Father: grey hair, moustache, kurta with nehru collar
  father: (
    <g>
      <path d="M36 200 C38 160 62 142 100 142 C138 142 162 160 164 200 Z" fill="#F1EDE4" />
      <path d="M100 146 L100 200" stroke="#C9BFAE" strokeWidth="2" />
      <circle cx="100" cy="160" r="2.6" fill="#9A7434" />
      <circle cx="100" cy="176" r="2.6" fill="#9A7434" />
      <path d="M36 200 C38 166 56 150 76 146 L84 200 Z" fill="#2D6A8E" />
      <path d="M164 200 C162 166 144 150 124 146 L116 200 Z" fill="#2D6A8E" />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_B} />
      <ellipse cx="100" cy="96" rx="30" ry="35" fill={SKIN_B} />
      <path d="M70 92 C68 66 84 58 100 58 C118 58 134 66 130 92 C126 80 116 74 100 74 C86 74 74 80 70 92 Z" fill="#B9B6B0" />
      <path d="M86 112 C92 106 108 106 114 112 C108 110 92 110 86 112 Z" fill="#8E8A84" stroke="#8E8A84" strokeWidth="4" strokeLinejoin="round" />
    </g>
  ),
  // Chartered Accountant: turban, beard, mint shirt, pen
  advisor: (
    <g>
      <path d="M40 200 C42 160 64 144 100 144 C136 144 158 160 160 200 Z" fill="#3D7A5D" />
      <path d="M88 144 L100 160 L112 144 Z" fill="#F7F4EE" />
      <rect x="128" y="160" width="4" height="22" rx="2" fill="#C9A96E" />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_B} />
      <ellipse cx="100" cy="98" rx="29" ry="33" fill={SKIN_B} />
      <path d="M72 104 C72 132 86 142 100 142 C114 142 128 132 128 104 C122 118 110 122 100 122 C90 122 78 118 72 104 Z" fill="#231B18" />
      <path d="M66 84 C64 54 86 42 102 42 C122 42 138 56 134 84 C124 74 112 70 100 70 C88 70 76 74 66 84 Z" fill="#D3702F" />
      <path d="M70 72 C86 56 112 54 132 70" fill="none" stroke="#B85E25" strokeWidth="3" />
    </g>
  ),
};
