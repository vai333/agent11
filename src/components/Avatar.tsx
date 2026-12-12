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
  // Legal counsel: side-parted hair, stubble, charcoal suit, tie
  lawyer: (
    <g>
      <path d="M36 200 C38 158 62 142 100 142 C138 142 162 158 164 200 Z" fill="#2B2D33" />
      <path d="M84 142 L100 172 L116 142 Z" fill="#F7F4EE" />
      <path d="M96 150 L100 146 L104 150 L102 182 L100 186 L98 182 Z" fill="#2D6A8E" />
      <path d="M84 142 L96 170 L80 160 Z M116 142 L104 170 L120 160 Z" fill="#3A3D45" />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_B} />
      <ellipse cx="100" cy="96" rx="30" ry="35" fill={SKIN_B} />
      <path d="M74 110 C76 126 88 132 100 132 C112 132 124 126 126 110 C120 120 110 124 100 124 C90 124 80 120 74 110 Z" fill="#3A2C26" opacity="0.55" />
      <path d="M68 94 C64 62 84 52 104 52 C124 52 138 66 132 94 C128 76 112 68 90 72 C82 74 74 82 68 94 Z" fill="#1B1716" />
      <path d="M90 72 C104 64 122 66 132 80" fill="none" stroke="#2E2724" strokeWidth="3" />
    </g>
  ),
  // CFO: sleek bob, glasses, blazer, pearl studs
  cfo: (
    <g>
      <path d="M38 200 C40 160 62 144 100 144 C138 144 160 160 162 200 Z" fill="#5B2E72" />
      <path d="M88 144 C92 160 108 160 112 144 Z" fill="#F7F4EE" />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_A} />
      <path d="M64 100 C60 60 82 50 100 50 C120 50 142 60 136 100 L136 128 L124 128 L124 96 L76 96 L76 128 L64 128 Z" fill="#231A18" />
      <ellipse cx="100" cy="98" rx="28" ry="33" fill={SKIN_A} />
      <path d="M72 92 C74 66 90 60 104 60 C118 60 130 70 128 92 C116 78 96 74 72 92 Z" fill="#231A18" />
      <rect x="78" y="94" width="18" height="12" rx="4" fill="none" stroke="#231A18" strokeWidth="2.2" />
      <rect x="104" y="94" width="18" height="12" rx="4" fill="none" stroke="#231A18" strokeWidth="2.2" />
      <path d="M96 99 L104 99" stroke="#231A18" strokeWidth="2.2" />
      <circle cx="72" cy="112" r="3" fill="#F7F4EE" />
      <circle cx="128" cy="112" r="3" fill="#F7F4EE" />
    </g>
  ),
  // Marketing head: curly hair, crew-neck sweater
  marketing: (
    <g>
      <path d="M40 200 C42 160 64 144 100 144 C136 144 158 160 160 200 Z" fill="#2E8A62" />
      <path d="M84 144 C88 154 112 154 116 144" fill="none" stroke="#25704F" strokeWidth="6" />
      <rect x="88" y="118" width="24" height="30" rx="10" fill={SKIN_C} />
      <ellipse cx="100" cy="98" rx="29" ry="33" fill={SKIN_C} />
      <g fill="#20160F">
        <circle cx="76" cy="78" r="12" /><circle cx="90" cy="66" r="13" /><circle cx="106" cy="63" r="13" />
        <circle cx="121" cy="70" r="12" /><circle cx="129" cy="84" r="9" /><circle cx="71" cy="92" r="8" />
      </g>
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
};
