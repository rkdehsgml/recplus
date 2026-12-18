/**
 * [레크플러스 메인 마스코트 '큐(앵무새)' 벡터 캐릭터 컴포넌트]
 * - 외부 이미지 파일 요청 없이 즉시 선명하게 렌더링되는 인라인 SVG 마스코트입니다.
 * - `pose` 속성으로 표정·자세(`think`, `mc`, `peek`, `giant-stage`, `sleep` 등)를 전환할 수 있습니다.
 */
export type ParrotPose =
  | "logo"
  | "basic"
  | "think"
  | "giant-stage"
  | "peek"
  | "peek-mc"
  | "mc"
  | "sit"
  | "tilt"
  | "sleep";

type ParrotMascotProps = {
  pose?: ParrotPose;
  size?: number;
  className?: string;
  label?: string;
};

const NAVY = "#14213D";
const WING = "#1B2E52";
const YELLOW = "#FFD43B";
const YELLOW_SHADE = "#FCC419";
const CREAM = "#FFF4BF";
const AMBER = "#FFA928";
const SOLE = "#FFE0B2";
const CORAL = "#FF8585";
const PINK = "#FF5C77";
const SKY = "#4DABF7";

function Crest({ topY, droopy = false, warmSide = false }: { topY: number; droopy?: boolean; warmSide?: boolean }) {
  const sideColor = warmSide ? AMBER : WING;
  if (droopy) {
    return (
      <>
        <path d={`M95 ${topY + 2} C85 ${topY - 5}, 82 ${topY - 15}, 89 ${topY - 17} C95 ${topY - 17}, 99 ${topY - 7}, 100 ${topY + 1} Z`} fill={sideColor} />
        <path d={`M99 ${topY + 2} C98 ${topY - 12}, 108 ${topY - 22}, 119 ${topY - 17} C125 ${topY - 14}, 116 ${topY - 3}, 105 ${topY + 2} Z`} fill={YELLOW} />
      </>
    );
  }
  return (
    <>
      <path d={`M95 ${topY + 1} C86 ${topY - 10}, 85 ${topY - 22}, 92 ${topY - 23} C98 ${topY - 23}, 100 ${topY - 11}, 100 ${topY} Z`} fill={sideColor} />
      <path d={`M99 ${topY + 1} C95 ${topY - 19}, 102 ${topY - 33}, 113 ${topY - 30} C121 ${topY - 28}, 115 ${topY - 11}, 105 ${topY} Z`} fill={YELLOW} />
    </>
  );
}

function BeanEyes({ y, spread = 23, lookX = 0, lookY = 0 }: { y: number; spread?: number; lookX?: number; lookY?: number }) {
  const lx = 100 - spread + lookX;
  const rx = 100 + spread + lookX;
  const ey = y + lookY;
  return (
    <>
      <ellipse cx={lx} cy={ey} rx="7.3" ry="8.1" fill={NAVY} />
      <ellipse cx={rx} cy={ey} rx="7.3" ry="8.1" fill={NAVY} />
      <circle cx={lx - 2 + lookX * 0.25} cy={ey - 2.6 + lookY * 0.2} r="2.6" fill="#FFFFFF" />
      <circle cx={rx - 2 + lookX * 0.25} cy={ey - 2.6 + lookY * 0.2} r="2.6" fill="#FFFFFF" />
    </>
  );
}

function Beak({ y, open = false }: { y: number; open?: boolean }) {
  return (
    <>
      {open && <ellipse cx="100" cy={y + 7.5} rx="5.8" ry="5.2" fill={PINK} />}
      <path
        d={`M92 ${y} C92 ${y - 5.5}, 108 ${y - 5.5}, 108 ${y} C108 ${y + 5.5}, 103.5 ${y + 8}, 100 ${y + 8} C96.5 ${y + 8}, 92 ${y + 5.5}, 92 ${y} Z`}
        fill={AMBER}
      />
    </>
  );
}

function viewBoxFor(pose: ParrotPose) {
  if (pose === "logo") return "42 16 116 116";
  if (pose === "peek" || pose === "peek-mc") return "22 14 162 142";
  if (pose === "giant-stage") return "12 14 176 128";
  if (pose === "think") return "12 12 172 166";
  return "18 14 164 164";
}

/** 레크플러스 무테(Lineless) 버터 옐로 앵무 마스코트 SVG 컴포넌트 */
export default function ParrotMascot({ pose = "basic", size, className, label }: ParrotMascotProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBoxFor(pose)}
      width={size}
      height={size}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {pose !== "logo" && pose !== "peek" && pose !== "peek-mc" && pose !== "giant-stage" && (
        <ellipse cx="100" cy="172" rx="36" ry="4.8" fill={NAVY} opacity="0.1" />
      )}

      {/* 앱 아이콘·헤더 로고용 클로즈업 얼굴 */}
      {pose === "logo" && (
        <>
          <Crest topY={51} warmSide />
          <path d="M100 50 C134 50, 153 75, 155 114 C157 148, 137 166, 100 166 C63 166, 43 148, 45 114 C47 75, 66 50, 100 50 Z" fill={YELLOW} />
          <circle cx="63" cy="107" r="8.5" fill={CORAL} opacity="0.78" />
          <circle cx="137" cy="107" r="8.5" fill={CORAL} opacity="0.78" />
          <BeanEyes y={98} />
          <Beak y={98} />
        </>
      )}

      {pose === "basic" && (
        <>
          <ellipse cx="85" cy="166" rx="8.5" ry="5" fill={AMBER} />
          <ellipse cx="115" cy="166" rx="8.5" ry="5" fill={AMBER} />
          <Crest topY={51} />
          <path d="M47 108 C33 114, 32 138, 43 143 C50 145, 53 130, 51 112 Z" fill={WING} />
          <path d="M153 108 C167 114, 168 138, 157 143 C150 145, 147 130, 149 112 Z" fill={WING} />
          <path d="M100 50 C134 50, 153 75, 155 114 C157 148, 137 166, 100 166 C63 166, 43 148, 45 114 C47 75, 66 50, 100 50 Z" fill={YELLOW} />
          <path d="M49 138 C58 158, 76 166, 100 166 C124 166, 142 158, 151 138 C138 154, 120 159, 100 159 C80 159, 62 154, 49 138 Z" fill={YELLOW_SHADE} />
          <ellipse cx="100" cy="138" rx="30" ry="19" fill={CREAM} opacity="0.88" />
          <circle cx="62" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
          <circle cx="138" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
          <BeanEyes y={104} />
          <Beak y={104} />
        </>
      )}

      {/* 메인 히어로 "어떤 게임이 좋을까?" 왼쪽에서 턱을 괴고 오른쪽 타이틀을 올려다보며 고민하는 포즈 */}
      {pose === "think" && (
        <>
          <ellipse cx="86" cy="167" rx="8.5" ry="5" fill={AMBER} />
          <ellipse cx="116" cy="167" rx="8.5" ry="5" fill={AMBER} />
          <g transform="rotate(-6 100 138)">
            <Crest topY={51} />
            <path d="M47 108 C33 114, 32 138, 43 143 C50 145, 53 130, 51 112 Z" fill={WING} />
            <path d="M100 50 C134 50, 153 75, 155 114 C157 148, 137 166, 100 166 C63 166, 43 148, 45 114 C47 75, 66 50, 100 50 Z" fill={YELLOW} />
            <path d="M49 138 C58 158, 76 166, 100 166 C124 166, 142 158, 151 138 C138 154, 120 159, 100 159 C80 159, 62 154, 49 138 Z" fill={YELLOW_SHADE} />
            <ellipse cx="100" cy="140" rx="28" ry="17" fill={CREAM} opacity="0.88" />
            <circle cx="62" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
            <circle cx="138" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
            {/* 작고 은은한 콩알 눈썹 + 오른쪽 위(타이틀 쪽)를 바라보는 초롱 눈 */}
            <path d="M77.5 91.5 L81.5 90.6" fill="none" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
            <path d="M121.5 89.8 L125.5 91" fill="none" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
            <BeanEyes y={103} lookX={3} lookY={-2} />
            <Beak y={104} />
            {/* 부리 아래에 턱을 괴고 고민 중인 날개 */}
            <path d="M153 122 C154 107, 125 107, 111 114 C104 118, 116 132, 144 129 Z" fill={WING} />
          </g>
          {/* 왼쪽 위로 떠오르는 귀여운 생각 방울 */}
          <circle cx="44" cy="68" r="4" fill={AMBER} opacity="0.75" />
          <circle cx="33" cy="54" r="6" fill={YELLOW} />
          <path d="M25 32 C25 24, 37 24, 37 32 C37 36.5, 31 37.5, 31 42" fill="none" stroke={AMBER} strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="31" cy="49" r="2.6" fill={AMBER} />
        </>
      )}

      {/* 메인 하단 스테이지에서 죠르디처럼 큼직하게 솟아올라 인사하는 메인 캐릭터 '큐' */}
      {pose === "giant-stage" && (
        <>
          <Crest topY={51} />
          {/* 왼손(화면 좌측)은 반갑게 흔들고, 오른손(화면 우측)은 마이크를 들고 등장 */}
          <path d="M48 106 C24 88, 19 66, 33 62 C43 60, 52 82, 53 102 Z" fill={WING} />
          <path d="M150 112 C173 96, 178 76, 165 72 C156 70, 148 88, 147 106 Z" fill={WING} />
          {/* 하단 경계선(y=142)에서 큼직하게 올라오는 상반신 */}
          <path d="M44 144 C43 128, 45 106, 50 88 C59 63, 77 50, 100 50 C123 50, 141 63, 150 88 C155 106, 157 128, 156 144 Z" fill={YELLOW} />
          <ellipse cx="100" cy="142" rx="34" ry="18" fill={CREAM} opacity="0.92" />
          <circle cx="62" cy="113" r="9" fill={CORAL} opacity="0.78" />
          <circle cx="138" cy="113" r="9" fill={CORAL} opacity="0.78" />
          {/* 대형 스케일용 더 생동감 있는 반짝이 눈동자 */}
          <ellipse cx="77" cy="103" rx="7.6" ry="8.5" fill={NAVY} />
          <ellipse cx="123" cy="103" rx="7.6" ry="8.5" fill={NAVY} />
          <circle cx="74.5" cy="100" r="2.9" fill="#FFFFFF" />
          <circle cx="120.5" cy="100" r="2.9" fill="#FFFFFF" />
          <circle cx="79.5" cy="106" r="1.3" fill="#FFFFFF" opacity="0.9" />
          <circle cx="125.5" cy="106" r="1.3" fill="#FFFFFF" opacity="0.9" />
          <Beak y={104} open />
          {/* 우측 날개 위 시그니처 마이크 */}
          <g transform="translate(168, 67) rotate(18)">
            <rect x="-4" y="5" width="8" height="19" rx="4" fill={NAVY} />
            <circle cx="0" cy="0" r="8.6" fill={AMBER} />
          </g>
          {/* 주변 브랜드 스파크 장식 */}
          <g stroke="#0071E3" strokeWidth="2.8" strokeLinecap="round" opacity="0.85">
            <line x1="23" y1="40" x2="31" y2="40" />
            <line x1="27" y1="36" x2="27" y2="44" />
          </g>
          <circle cx="164" cy="38" r="3.6" fill={CORAL} opacity="0.85" />
        </>
      )}

      {/* 카드/컴포넌트 상단 모서리를 양날개 손으로 짚고 위로 불쑥 올라온 빼꼼 포즈 */}
      {pose === "peek" && (
        <>
          <Crest topY={59} />
          <path d="M46 146 C45 130, 47 110, 52 94 C61 71, 78 58, 100 58 C122 58, 139 71, 148 94 C153 110, 155 130, 154 146 Z" fill={YELLOW} />
          <circle cx="63" cy="121" r="8.5" fill={CORAL} opacity="0.76" />
          <circle cx="137" cy="121" r="8.5" fill={CORAL} opacity="0.76" />
          <BeanEyes y={112} />
          <Beak y={112} />
          {/* 카드 상단 테두리에 걸치는 양쪽 네이비 날개 손 */}
          <ellipse cx="60" cy="146" rx="12.5" ry="7.5" fill={WING} />
          <ellipse cx="140" cy="146" rx="12.5" ry="7.5" fill={WING} />
        </>
      )}

      {/* 카드 상단 테두리 위로 빼꼼 올라와 한 손으로 마이크를 든 MC 포즈 */}
      {pose === "peek-mc" && (
        <>
          <Crest topY={59} />
          <path d="M150 118 C172 102, 176 84, 164 80 C155 78, 148 95, 147 112 Z" fill={WING} />
          <path d="M46 146 C45 130, 47 110, 52 94 C61 71, 78 58, 100 58 C122 58, 139 71, 148 94 C153 110, 155 130, 154 146 Z" fill={YELLOW} />
          <circle cx="63" cy="121" r="8.5" fill={CORAL} opacity="0.76" />
          <circle cx="137" cy="121" r="8.5" fill={CORAL} opacity="0.76" />
          <path d="M70 113 Q78 104 86 113" fill="none" stroke={NAVY} strokeWidth="4.4" strokeLinecap="round" />
          <ellipse cx="123" cy="112" rx="7.3" ry="8.1" fill={NAVY} />
          <circle cx="120.8" cy="109.4" r="2.6" fill="#FFFFFF" />
          <Beak y={112} open />
          {/* 왼쪽 날개는 카드 테두리를 짚고, 오른쪽 날개는 마이크를 듦 */}
          <ellipse cx="60" cy="146" rx="12.5" ry="7.5" fill={WING} />
          <g transform="translate(167, 76) rotate(18)">
            <rect x="-3.8" y="5" width="7.6" height="18" rx="3.8" fill={NAVY} />
            <circle cx="0" cy="0" r="8.2" fill={AMBER} />
          </g>
        </>
      )}

      {pose === "mc" && (
        <>
          <ellipse cx="85" cy="166" rx="8.5" ry="5" fill={AMBER} />
          <ellipse cx="115" cy="166" rx="8.5" ry="5" fill={AMBER} />
          <Crest topY={51} />
          <path d="M47 108 C33 114, 32 138, 43 143 C50 145, 53 130, 51 112 Z" fill={WING} />
          <path d="M152 108 C174 92, 178 74, 166 70 C157 68, 149 86, 148 104 Z" fill={WING} />
          <path d="M100 50 C134 50, 153 75, 155 114 C157 148, 137 166, 100 166 C63 166, 43 148, 45 114 C47 75, 66 50, 100 50 Z" fill={YELLOW} />
          <path d="M49 138 C58 158, 76 166, 100 166 C124 166, 142 158, 151 138 C138 154, 120 159, 100 159 C80 159, 62 154, 49 138 Z" fill={YELLOW_SHADE} />
          <ellipse cx="100" cy="138" rx="30" ry="19" fill={CREAM} opacity="0.88" />
          <circle cx="62" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
          <circle cx="138" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
          <path d="M70 105 Q78 96 86 105" fill="none" stroke={NAVY} strokeWidth="4.4" strokeLinecap="round" />
          <ellipse cx="123" cy="104" rx="7.2" ry="8" fill={NAVY} />
          <circle cx="120.8" cy="101.4" r="2.6" fill="#FFFFFF" />
          <Beak y={104} open />
          <g transform="translate(169, 66) rotate(18)">
            <rect x="-3.8" y="5" width="7.6" height="18" rx="3.8" fill={NAVY} />
            <circle cx="0" cy="0" r="8.2" fill={AMBER} />
          </g>
        </>
      )}

      {pose === "sit" && (
        <>
          <Crest topY={61} />
          <path d="M100 60 C135 60, 157 84, 160 124 C162 154, 144 167, 100 167 C56 167, 38 154, 40 124 C43 84, 65 60, 100 60 Z" fill={YELLOW} />
          <path d="M44 145 C54 161, 74 167, 100 167 C126 167, 146 161, 156 145 C142 158, 122 161, 100 161 C78 161, 58 158, 44 145 Z" fill={YELLOW_SHADE} />
          <ellipse cx="100" cy="144" rx="32" ry="18" fill={CREAM} opacity="0.9" />
          <path d="M44 118 C32 125, 34 148, 47 151 C55 152, 56 136, 50 122 Z" fill={WING} />
          <path d="M156 118 C168 125, 166 148, 153 151 C145 152, 144 136, 150 122 Z" fill={WING} />
          <circle cx="61" cy="122" r="8.5" fill={CORAL} opacity="0.75" />
          <circle cx="139" cy="122" r="8.5" fill={CORAL} opacity="0.75" />
          <BeanEyes y={113} />
          <Beak y={113} />
          <g transform="rotate(-18 71 160)">
            <ellipse cx="71" cy="160" rx="10" ry="13" fill={AMBER} />
            <ellipse cx="71" cy="162" rx="5" ry="6.5" fill={SOLE} />
          </g>
          <g transform="rotate(18 129 160)">
            <ellipse cx="129" cy="160" rx="10" ry="13" fill={AMBER} />
            <ellipse cx="129" cy="162" rx="5" ry="6.5" fill={SOLE} />
          </g>
        </>
      )}

      {pose === "tilt" && (
        <>
          <ellipse cx="85" cy="167" rx="8.5" ry="5" fill={AMBER} />
          <ellipse cx="115" cy="167" rx="8.5" ry="5" fill={AMBER} />
          <g transform="rotate(8 100 140)">
            <Crest topY={51} />
            <path d="M47 108 C33 114, 32 138, 43 143 C50 145, 53 130, 51 112 Z" fill={WING} />
            <path d="M100 50 C134 50, 153 75, 155 114 C157 148, 137 166, 100 166 C63 166, 43 148, 45 114 C47 75, 66 50, 100 50 Z" fill={YELLOW} />
            <path d="M49 138 C58 158, 76 166, 100 166 C124 166, 142 158, 151 138 C138 154, 120 159, 100 159 C80 159, 62 154, 49 138 Z" fill={YELLOW_SHADE} />
            <ellipse cx="100" cy="140" rx="28" ry="17" fill={CREAM} opacity="0.88" />
            <circle cx="62" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
            <circle cx="138" cy="113" r="8.5" fill={CORAL} opacity="0.75" />
            <BeanEyes y={103} />
            <Beak y={104} />
            <path d="M153 122 C154 108, 127 109, 114 116 C107 120, 118 133, 145 129 Z" fill={WING} />
          </g>
          <path d="M154 42 C154 34, 167 34, 167 42 C167 47, 160 48, 160 53" fill="none" stroke={AMBER} strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="160" cy="61" r="2.8" fill={AMBER} />
        </>
      )}

      {pose === "sleep" && (
        <>
          <Crest topY={71} droopy />
          <path d="M100 70 C138 70, 159 95, 159 134 C159 157, 139 167, 100 167 C61 167, 41 157, 41 134 C41 95, 62 70, 100 70 Z" fill={YELLOW} />
          <path d="M45 148 C55 162, 75 167, 100 167 C125 167, 145 162, 155 148 C141 159, 122 161, 100 161 C78 161, 59 159, 45 148 Z" fill={YELLOW_SHADE} />
          <ellipse cx="100" cy="147" rx="33" ry="16" fill={CREAM} opacity="0.9" />
          <path d="M44 125 C35 133, 38 152, 50 154 C56 154, 56 140, 50 128 Z" fill={WING} />
          <path d="M156 125 C165 133, 162 152, 150 154 C144 154, 144 140, 150 128 Z" fill={WING} />
          <circle cx="62" cy="129" r="8.5" fill={CORAL} opacity="0.72" />
          <circle cx="138" cy="129" r="8.5" fill={CORAL} opacity="0.72" />
          <path d="M70 119 Q78 126 86 119" fill="none" stroke={NAVY} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M114 119 Q122 126 130 119" fill="none" stroke={NAVY} strokeWidth="4.2" strokeLinecap="round" />
          <Beak y={120} />
          <circle cx="116" cy="117" r="8" fill={SKY} opacity="0.65" />
        </>
      )}
    </svg>
  );
}
