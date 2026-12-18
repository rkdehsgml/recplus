/**
 * [레크플러스 서브 크루 캐릭터(앵무새 · 쿼카 · 강아지 · 해달 · 수달) 벡터 에셋]
 * - 추후 팀 배정 아이콘, 시상식 프로필, 온보딩 등에 확장해 활용할 수 있는 5종 캐릭터 컴포넌트입니다.
 */
export type CrewCharacter = "parrot" | "quokka" | "puppy" | "seaotter" | "riverotter";

export type CrewPose =
  | "logo"
  | "basic"
  | "happy"
  | "sit"
  | "peek"
  | "think"
  | "oops"
  | "sleep";

type CrewMascotProps = {
  character: CrewCharacter;
  pose?: CrewPose;
  size?: number;
  className?: string;
  label?: string;
};

const NAVY = "#14213D";
const CORAL = "#FF8585";
const PINK = "#FF5C77";
const SKY = "#4DABF7";

type Palette = {
  body: string;
  shade: string;
  belly: string;
  sub: string;
  subLight: string;
  foot: string;
  sole: string;
};

const PALETTES: Record<CrewCharacter, Palette> = {
  parrot: {
    body: "#FFD43B",
    shade: "#FCC419",
    belly: "#FFF4BF",
    sub: "#1B2E52",
    subLight: "#FFA928",
    foot: "#FFA928",
    sole: "#FFE0B2",
  },
  quokka: {
    body: "#EEA255",
    shade: "#D98A3C",
    belly: "#FFF2DE",
    sub: "#D08034",
    subLight: "#FFE2BF",
    foot: "#C97A32",
    sole: "#FFE4C4",
  },
  puppy: {
    body: "#FFF3D1",
    shade: "#F0DCB0",
    belly: "#FFFFFF",
    sub: "#8C583A",
    subLight: "#EED2A2",
    foot: "#E8CFA0",
    sole: "#FFF8E7",
  },
  seaotter: {
    body: "#FFFDF7",
    shade: "#684C42",
    belly: "#E8DDD5",
    sub: "#7D5E52",
    subLight: "#5BC0F8",
    foot: "#5E4339",
    sole: "#D7C4B8",
  },
  riverotter: {
    body: "#8D6756",
    shade: "#755344",
    belly: "#FFF6EA",
    sub: "#755344",
    subLight: "#5C3F33",
    foot: "#6B4A3C",
    sole: "#F3E1CE",
  },
};

function viewBoxFor(pose: CrewPose) {
  if (pose === "logo") return "42 16 116 116";
  if (pose === "peek") return "22 14 156 142";
  if (pose === "think") return "12 12 172 166";
  return "16 14 168 164";
}

function Eyes({
  pose,
  y,
  spread = 23,
}: {
  pose: CrewPose;
  y: number;
  spread?: number;
}) {
  const lx = 100 - spread;
  const rx = 100 + spread;

  if (pose === "happy") {
    return (
      <>
        <path d={`M${lx - 7} ${y + 1} Q${lx + 1} ${y - 9} ${lx + 9} ${y + 1}`} fill="none" stroke={NAVY} strokeWidth="4.4" strokeLinecap="round" />
        <path d={`M${rx - 9} ${y + 1} Q${rx - 1} ${y - 9} ${rx + 7} ${y + 1}`} fill="none" stroke={NAVY} strokeWidth="4.4" strokeLinecap="round" />
      </>
    );
  }
  if (pose === "oops") {
    return (
      <>
        <path d={`M${lx - 6} ${y - 6} L${lx + 6} ${y} L${lx - 6} ${y + 6}`} fill="none" stroke={NAVY} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M${rx + 6} ${y - 6} L${rx - 6} ${y} L${rx + 6} ${y + 6}`} fill="none" stroke={NAVY} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      </>
    );
  }
  if (pose === "sleep") {
    return (
      <>
        <path d={`M${lx - 7} ${y} Q${lx + 1} ${y + 7} ${lx + 9} ${y}`} fill="none" stroke={NAVY} strokeWidth="4.2" strokeLinecap="round" />
        <path d={`M${rx - 9} ${y} Q${rx - 1} ${y + 7} ${rx + 7} ${y}`} fill="none" stroke={NAVY} strokeWidth="4.2" strokeLinecap="round" />
      </>
    );
  }

  const lookX = pose === "think" ? 3 : 0;
  const lookY = pose === "think" ? -2 : 0;
  return (
    <>
      {pose === "think" && (
        <>
          <path d={`M${lx - 1.5} ${y - 11.5} L${lx + 2.5} ${y - 12.4}`} fill="none" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
          <path d={`M${rx - 2.5} ${y - 13.2} L${rx + 1.5} ${y - 12}`} fill="none" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
        </>
      )}
      <ellipse cx={lx + lookX} cy={y + lookY} rx="7.3" ry="8.1" fill={NAVY} />
      <ellipse cx={rx + lookX} cy={y + lookY} rx="7.3" ry="8.1" fill={NAVY} />
      <circle cx={lx - 2 + lookX * 0.3} cy={y - 2.6 + lookY * 0.2} r="2.6" fill="#FFFFFF" />
      <circle cx={rx - 2 + lookX * 0.3} cy={y - 2.6 + lookY * 0.2} r="2.6" fill="#FFFFFF" />
    </>
  );
}

function HeadFeature({
  character,
  topY,
  pose,
}: {
  character: CrewCharacter;
  topY: number;
  pose: CrewPose;
}) {
  const p = PALETTES[character];
  if (character === "parrot") {
    if (pose === "sleep") {
      return (
        <>
          <path d={`M95 ${topY + 2} C85 ${topY - 5}, 82 ${topY - 15}, 89 ${topY - 17} C95 ${topY - 17}, 99 ${topY - 7}, 100 ${topY + 1} Z`} fill={p.sub} />
          <path d={`M99 ${topY + 2} C98 ${topY - 12}, 108 ${topY - 22}, 119 ${topY - 17} C125 ${topY - 14}, 116 ${topY - 3}, 105 ${topY + 2} Z`} fill={p.body} />
        </>
      );
    }
    const side = pose === "logo" ? p.subLight : p.sub;
    return (
      <>
        <path d={`M95 ${topY + 1} C86 ${topY - 10}, 85 ${topY - 22}, 92 ${topY - 23} C98 ${topY - 23}, 100 ${topY - 11}, 100 ${topY} Z`} fill={side} />
        <path d={`M99 ${topY + 1} C95 ${topY - 19}, 102 ${topY - 33}, 113 ${topY - 30} C121 ${topY - 28}, 115 ${topY - 11}, 105 ${topY} Z`} fill={p.body} />
      </>
    );
  }

  if (character === "quokka") {
    const ey = topY + 8;
    return (
      <>
        <circle cx="58" cy={ey} r="14.5" fill={p.sub} />
        <circle cx="58" cy={ey} r="7.8" fill={p.subLight} />
        <circle cx="142" cy={ey} r="14.5" fill={p.sub} />
        <circle cx="142" cy={ey} r="7.8" fill={p.subLight} />
      </>
    );
  }

  if (character === "seaotter") {
    const ey = topY + 28;
    return (
      <>
        <circle cx="47" cy={ey} r="9.5" fill={p.sub} />
        <circle cx="153" cy={ey} r="9.5" fill={p.sub} />
      </>
    );
  }

  if (character === "riverotter") {
    const ey = topY + 10;
    return (
      <>
        <circle cx="57" cy={ey} r="9.5" fill={p.sub} />
        <circle cx="143" cy={ey} r="9.5" fill={p.sub} />
      </>
    );
  }

  return null;
}

function PuppyEars({ topY, pose }: { topY: number; pose: CrewPose }) {
  const ear = PALETTES.puppy.sub;
  if (pose === "happy") {
    return (
      <>
        <path d={`M55 ${topY + 10} C34 ${topY - 4}, 24 ${topY + 16}, 36 ${topY + 32} C45 ${topY + 40}, 55 ${topY + 26}, 56 ${topY + 16} Z`} fill={ear} />
        <path d={`M145 ${topY + 10} C166 ${topY - 4}, 176 ${topY + 16}, 164 ${topY + 32} C155 ${topY + 40}, 145 ${topY + 26}, 144 ${topY + 16} Z`} fill={ear} />
      </>
    );
  }
  return (
    <>
      <path d={`M54 ${topY + 10} C36 ${topY + 12}, 31 ${topY + 42}, 40 ${topY + 55} C47 ${topY + 61}, 55 ${topY + 45}, 56 ${topY + 24} Z`} fill={ear} />
      <path d={`M146 ${topY + 10} C164 ${topY + 12}, 169 ${topY + 42}, 160 ${topY + 55} C153 ${topY + 61}, 145 ${topY + 45}, 144 ${topY + 24} Z`} fill={ear} />
    </>
  );
}

function CenterMuzzle({
  character,
  y,
  pose,
}: {
  character: CrewCharacter;
  y: number;
  pose: CrewPose;
}) {
  const open = pose === "happy" || pose === "oops";

  if (character === "parrot") {
    return (
      <>
        {open && <ellipse cx="100" cy={y + 7.5} rx="5.8" ry="5.2" fill={PINK} />}
        <path
          d={`M92 ${y} C92 ${y - 5.5}, 108 ${y - 5.5}, 108 ${y} C108 ${y + 5.5}, 103.5 ${y + 8}, 100 ${y + 8} C96.5 ${y + 8}, 92 ${y + 5.5}, 92 ${y} Z`}
          fill="#FFA928"
        />
      </>
    );
  }

  if (character === "quokka") {
    return (
      <>
        <ellipse cx="100" cy={y} rx="6" ry="4.6" fill={NAVY} />
        {pose === "oops" ? (
          <ellipse cx="100" cy={y + 10} rx="5" ry="5.5" fill={NAVY} />
        ) : pose === "sleep" ? (
          <path d={`M95 ${y + 8} Q100 ${y + 11} 105 ${y + 8}`} fill="none" stroke={NAVY} strokeWidth="2.8" strokeLinecap="round" />
        ) : (
          <>
            <path d={`M95 ${y + 9} Q100 ${y + 17} 105 ${y + 9} Z`} fill={PINK} />
            <path d={`M90 ${y + 7} Q95 ${y + 12} 100 ${y + 7.5} Q105 ${y + 12} 110 ${y + 7}`} fill="none" stroke={NAVY} strokeWidth="3.1" strokeLinecap="round" />
          </>
        )}
      </>
    );
  }

  if (character === "puppy") {
    return (
      <>
        <ellipse cx="100" cy={y} rx="6.2" ry="4.6" fill={NAVY} />
        {pose === "oops" ? (
          <ellipse cx="100" cy={y + 10} rx="4.8" ry="5.2" fill={NAVY} />
        ) : (
          <>
            {pose === "happy" && <path d={`M95.5 ${y + 8.5} Q100 ${y + 17.5} 104.5 ${y + 8.5} Z`} fill={PINK} />}
            <path d={`M91.5 ${y + 7} Q95.8 ${y + 11.5} 100 ${y + 7.2} Q104.2 ${y + 11.5} 108.5 ${y + 7}`} fill="none" stroke={NAVY} strokeWidth="3" strokeLinecap="round" />
          </>
        )}
      </>
    );
  }

  if (character === "seaotter") {
    return (
      <>
        {open && <ellipse cx="100" cy={y + 11} rx="4.8" ry="4.8" fill={PINK} />}
        <circle cx="94.5" cy={y + 6.5} r="6.5" fill="#F1E6DC" />
        <circle cx="105.5" cy={y + 6.5} r="6.5" fill="#F1E6DC" />
        <path d={`M100 ${y - 4.5} C106 ${y - 4.5}, 108 ${y + 0.5}, 100 ${y + 5.5} C92 ${y + 0.5}, 94 ${y - 4.5}, 100 ${y - 4.5} Z`} fill={NAVY} />
      </>
    );
  }

  // riverotter: cream muzzle oval + cute whiskers + dark nose
  return (
    <>
      <ellipse cx="100" cy={y + 5} rx="18" ry="10.5" fill="#FFF6EA" />
      {open && <ellipse cx="100" cy={y + 10.5} rx="4.8" ry="4.6" fill={PINK} />}
      <ellipse cx="100" cy={y + 0.5} rx="5.8" ry="4.3" fill={NAVY} />
      {!open && (
        <path d={`M92.5 ${y + 7} Q96.2 ${y + 10.8} 100 ${y + 7.2} Q103.8 ${y + 10.8} 107.5 ${y + 7}`} fill="none" stroke={NAVY} strokeWidth="2.8" strokeLinecap="round" />
      )}
      <g stroke="#5C3F33" strokeWidth="2.5" strokeLinecap="round">
        <line x1="53" y1={y + 3} x2="62" y2={y + 4.5} />
        <line x1="52" y1={y + 9} x2="62" y2={y + 9} />
        <line x1="147" y1={y + 3} x2="138" y2={y + 4.5} />
        <line x1="148" y1={y + 9} x2="138" y2={y + 9} />
      </g>
    </>
  );
}

function bodyPathFor(character: CrewCharacter, pose: CrewPose) {
  if (pose === "sit") {
    return character === "quokka"
      ? "M100 60 C133 60, 154 80, 162 118 C165 150, 145 167, 100 167 C55 167, 35 150, 38 118 C46 80, 67 60, 100 60 Z"
      : "M100 60 C135 60, 157 84, 160 124 C162 154, 144 167, 100 167 C56 167, 38 154, 40 124 C43 84, 65 60, 100 60 Z";
  }
  if (pose === "sleep") {
    return "M100 70 C138 70, 159 95, 159 134 C159 157, 139 167, 100 167 C61 167, 41 157, 41 134 C41 95, 62 70, 100 70 Z";
  }
  if (character === "quokka") {
    return "M100 50 C131 50, 149 71, 158 109 C162 141, 141 166, 100 166 C59 166, 38 141, 42 109 C51 71, 69 50, 100 50 Z";
  }
  return "M100 50 C134 50, 153 75, 155 114 C157 148, 137 166, 100 166 C63 166, 43 148, 45 114 C47 75, 66 50, 100 50 Z";
}

/** 레크플러스 5인 동물 크루 (앵무 · 쿼카 · 강아지 · 해달 · 수달) 무테 찹쌀떡 SVG 컴포넌트 */
export default function CrewMascot({
  character,
  pose = "basic",
  size,
  className,
  label,
}: CrewMascotProps) {
  const p = PALETTES[character];
  const armColor = character === "puppy" ? "#E8CFA0" : character === "seaotter" ? "#5E4339" : p.sub;

  // 1. Close-up App Icon Face
  if (pose === "logo") {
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
        <HeadFeature character={character} topY={50} pose="logo" />
        <path d={bodyPathFor(character, "basic")} fill={p.body} />
        {character === "puppy" && (
          <>
            <ellipse cx="123" cy="96" rx="15.5" ry="16.5" fill={p.subLight} opacity="0.65" />
            <PuppyEars topY={50} pose="logo" />
          </>
        )}
        {character === "seaotter" && (
          <path d="M45 121 Q100 128 155 121 L155 166 L45 166 Z" fill={p.sub} />
        )}
        <circle cx="63" cy="107" r="8.5" fill={CORAL} opacity="0.76" />
        <circle cx="137" cy="107" r="8.5" fill={CORAL} opacity="0.76" />
        <Eyes pose="logo" y={98} />
        <CenterMuzzle character={character} y={98} pose="logo" />
      </svg>
    );
  }

  // 2. Peeking over top border of a UI card
  if (pose === "peek") {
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
        <HeadFeature character={character} topY={58} pose="peek" />
        <path d="M46 146 C45 130, 47 110, 52 94 C61 71, 78 58, 100 58 C122 58, 139 71, 148 94 C153 110, 155 130, 154 146 Z" fill={p.body} />
        {character === "puppy" && (
          <>
            <ellipse cx="123" cy="110" rx="15" ry="16" fill={p.subLight} opacity="0.65" />
            <PuppyEars topY={58} pose="peek" />
          </>
        )}
        {character === "seaotter" && (
          <path d="M46 132 Q100 138 154 132 L154 146 L46 146 Z" fill={p.sub} />
        )}
        <circle cx="63" cy="121" r="8.5" fill={CORAL} opacity="0.76" />
        <circle cx="137" cy="121" r="8.5" fill={CORAL} opacity="0.76" />
        <Eyes pose="peek" y={112} />
        <CenterMuzzle character={character} y={112} pose="peek" />
        <ellipse cx="60" cy="146" rx="12.5" ry="7.5" fill={armColor} />
        <ellipse cx="140" cy="146" rx="12.5" ry="7.5" fill={armColor} />
      </svg>
    );
  }

  // 3. Full Body Poses (basic, happy, sit, think, oops, sleep)
  const topY = pose === "sit" ? 60 : pose === "sleep" ? 70 : 50;
  const faceY = pose === "sit" ? 113 : pose === "sleep" ? 119 : 104;
  const cheekY = faceY + 9;
  const bellyY = pose === "sit" ? 144 : pose === "sleep" ? 147 : 139;

  const tail =
    character === "puppy" && pose !== "sleep" ? (
      <path d="M150 144 C165 136, 171 146, 161 155 C155 159, 147 154, 149 146 Z" fill={p.sub} />
    ) : character === "riverotter" && pose !== "sleep" ? (
      <path d="M148 148 C168 146, 174 158, 160 163 C150 165, 143 158, 146 150 Z" fill={p.sub} />
    ) : null;

  const backArms =
    pose === "happy" ? (
      <>
        <path d="M48 104 C24 88, 20 68, 33 64 C42 62, 51 82, 52 100 Z" fill={armColor} />
        <path d="M152 104 C176 88, 180 68, 167 64 C158 62, 149 82, 148 100 Z" fill={armColor} />
      </>
    ) : pose === "basic" || pose === "think" ? (
      <>
        {!(character === "seaotter" && pose === "basic") && (
          <path d="M47 108 C33 114, 32 138, 43 143 C50 145, 53 130, 51 112 Z" fill={armColor} />
        )}
        {pose !== "think" && character !== "seaotter" && (
          <path d="M153 108 C167 114, 168 138, 157 143 C150 145, 147 130, 149 112 Z" fill={armColor} />
        )}
      </>
    ) : null;

  const frontArms =
    pose === "sit" ? (
      <>
        <path d="M44 118 C32 125, 34 148, 47 151 C55 152, 56 136, 50 122 Z" fill={armColor} />
        <path d="M156 118 C168 125, 166 148, 153 151 C145 152, 144 136, 150 122 Z" fill={armColor} />
      </>
    ) : pose === "oops" ? (
      <>
        <path d="M44 126 C36 108, 50 98, 61 108 C67 114, 61 131, 47 129 Z" fill={armColor} />
        <path d="M156 126 C164 108, 150 98, 139 108 C133 114, 139 131, 153 129 Z" fill={armColor} />
      </>
    ) : pose === "think" ? (
      <path d="M153 122 C154 107, 125 107, 111 114 C104 118, 116 132, 144 129 Z" fill={armColor} />
    ) : pose === "sleep" ? (
      <>
        <path d="M44 125 C35 133, 38 152, 50 154 C56 154, 56 140, 50 128 Z" fill={armColor} />
        <path d="M156 125 C165 133, 162 152, 150 154 C144 154, 144 140, 150 128 Z" fill={armColor} />
      </>
    ) : character === "seaotter" && pose === "basic" ? (
      <>
        {/* 해달 시그니처: 배 위에 하늘색 조개를 두 손으로 소중히 안고 있는 포즈 */}
        <path d="M86 143 C86 132, 114 132, 114 143 C114 151, 106 155, 100 155 C94 155, 86 151, 86 143 Z" fill={p.subLight} />
        <line x1="100" y1="136" x2="100" y2="151" stroke="#38A3E8" strokeWidth="2" strokeLinecap="round" />
        <line x1="93" y1="138" x2="96" y2="150" stroke="#38A3E8" strokeWidth="2" strokeLinecap="round" />
        <line x1="107" y1="138" x2="104" y2="150" stroke="#38A3E8" strokeWidth="2" strokeLinecap="round" />
        <ellipse cx="75" cy="142" rx="12" ry="7.5" transform="rotate(18 75 142)" fill={armColor} />
        <ellipse cx="125" cy="142" rx="12" ry="7.5" transform="rotate(-18 125 142)" fill={armColor} />
      </>
    ) : null;

  const coreGroup = (
    <>
      {tail}
      {pose !== "sit" && pose !== "sleep" && (
        <>
          <ellipse
            cx={pose === "happy" ? "81" : "85"}
            cy={pose === "happy" ? "164" : "166"}
            rx="8.5"
            ry="5"
            transform={pose === "happy" ? "rotate(-18 81 164)" : undefined}
            fill={p.foot}
          />
          <ellipse
            cx={pose === "happy" ? "119" : "115"}
            cy={pose === "happy" ? "164" : "166"}
            rx="8.5"
            ry="5"
            transform={pose === "happy" ? "rotate(18 119 164)" : undefined}
            fill={p.foot}
          />
        </>
      )}
      <HeadFeature character={character} topY={topY} pose={pose} />
      {backArms}
      <path d={bodyPathFor(character, pose)} fill={p.body} />

      {/* 해달 전용 코코아 하의 코트 vs 일반 하단 그림자+배 패치 */}
      {character === "seaotter" ? (
        <>
          <path
            d={
              pose === "sit"
                ? "M40 128 Q100 135 160 128 C161 154, 144 167, 100 167 C56 167, 39 154, 40 128 Z"
                : pose === "sleep"
                  ? "M41 135 Q100 142 159 135 C159 157, 139 167, 100 167 C61 167, 41 157, 41 135 Z"
                  : "M45 121 Q100 128 155 121 C156 149, 137 166, 100 166 C63 166, 44 149, 45 121 Z"
            }
            fill={p.sub}
          />
          <ellipse cx="100" cy={bellyY + 4} rx="28" ry="15" fill={p.belly} opacity="0.88" />
        </>
      ) : (
        <>
          <path
            d={
              pose === "sit" || pose === "sleep"
                ? "M44 146 C54 161, 74 167, 100 167 C126 167, 146 161, 156 146 C142 158, 122 161, 100 161 C78 161, 58 158, 44 146 Z"
                : "M49 138 C58 158, 76 166, 100 166 C124 166, 142 158, 151 138 C138 154, 120 159, 100 159 C80 159, 62 154, 49 138 Z"
            }
            fill={p.shade}
          />
          <ellipse cx="100" cy={bellyY} rx="30" ry={pose === "sleep" ? "15" : "18"} fill={p.belly} opacity="0.9" />
        </>
      )}

      {character === "puppy" && (
        <>
          <ellipse cx="123" cy={faceY - 2} rx="15.5" ry="16.5" fill={p.subLight} opacity="0.65" />
          <PuppyEars topY={topY} pose={pose} />
        </>
      )}

      <circle cx="62" cy={cheekY} r="8.5" fill={CORAL} opacity="0.75" />
      <circle cx="138" cy={cheekY} r="8.5" fill={CORAL} opacity="0.75" />
      <Eyes pose={pose} y={faceY} />
      <CenterMuzzle character={character} y={faceY} pose={pose} />
      {frontArms}

      {pose === "sit" && (
        <>
          <g transform="rotate(-18 71 160)">
            <ellipse cx="71" cy="160" rx="10" ry="13" fill={p.foot} />
            <ellipse cx="71" cy="162" rx="5" ry="6.5" fill={p.sole} />
          </g>
          <g transform="rotate(18 129 160)">
            <ellipse cx="129" cy="160" rx="10" ry="13" fill={p.foot} />
            <ellipse cx="129" cy="162" rx="5" ry="6.5" fill={p.sole} />
          </g>
        </>
      )}
    </>
  );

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
      <ellipse cx="100" cy="172" rx="36" ry="4.8" fill={NAVY} opacity="0.1" />
      {pose === "think" ? <g transform="rotate(-6 100 138)">{coreGroup}</g> : coreGroup}

      {pose === "happy" && (
        <>
          <path d="M34 44 L37 51 L44 54 L37 57 L34 64 L31 57 L24 54 L31 51 Z" fill="#FFA928" />
          <circle cx="166" cy="48" r="4.5" fill={PINK} />
        </>
      )}
      {pose === "oops" && (
        <path d="M152 62 C152 62 160 73 160 79 A8 8 0 1 1 144 79 C144 73 152 62 152 62 Z" fill={SKY} />
      )}
      {pose === "think" && (
        <>
          <circle cx="44" cy="68" r="4" fill="#FFA928" opacity="0.75" />
          <circle cx="33" cy="54" r="6" fill="#FFD43B" />
          <path d="M25 32 C25 24, 37 24, 37 32 C37 36.5, 31 37.5, 31 42" fill="none" stroke="#FFA928" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="31" cy="49" r="2.6" fill="#FFA928" />
        </>
      )}
      {pose === "sleep" && <circle cx="116" cy="117" r="8" fill={SKY} opacity="0.65" />}
    </svg>
  );
}
