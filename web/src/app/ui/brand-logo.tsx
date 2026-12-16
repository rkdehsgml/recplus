import styles from "./brand-logo.module.css";

type BrandLogoProps = {
  variant?: "full" | "symbol" | "wordmark";
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** 레크플러스 심볼 마크 (Play 모션 + Plus 스파크 + 큐의 버터 옐로 포인트) */
export function RecPlusSymbol({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 38 38"
      className={className}
      aria-hidden="true"
    >
      <g transform="rotate(-11 19 19)">
        {/* 상단 스카이 블루 캡슐 */}
        <rect x="15" y="2.8" width="8" height="12.2" rx="4" fill="#2997FF" />
        {/* 좌측 시그니처 블루 캡슐 */}
        <rect x="2.8" y="15" width="12.2" height="8" rx="4" fill="#0071E3" />
        {/* 하단 딥네이비 앵커 캡슐 */}
        <rect x="15" y="23" width="8" height="12.2" rx="4" fill="#14213D" />
        {/* 우측 버터 옐로 스파크 도트 (메인 캐릭터 '큐'와의 컬러 연결) */}
        <circle cx="29" cy="19" r="5.4" fill="#FFD43B" />
        <path
          d="M24.2 21.2 A5.4 5.4 0 0 0 33.8 21.2 A5.8 4.4 0 0 1 24.2 21.2 Z"
          fill="#FFA928"
        />
      </g>
    </svg>
  );
}

/** 레크플러스 전용 커스텀 벡터 글자 로고 (워드마크 '레크플러스+') */
export function RecPlusWordmark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 158 34"
      className={className}
      aria-hidden="true"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* 레 */}
        <g strokeWidth="3.25">
          <path d="M 3 7.2 H 12.2 C 12.8 7.2, 13 7.5, 13 8.2 V 14.8 C 13 15.5, 12.8 15.8, 12.2 15.8 H 3.8 C 3.2 15.8, 3 16.1, 3 16.8 V 24.4 C 3 25.3, 3.4 25.8, 4.3 25.8 H 13.6" />
          <path d="M 13.2 15.8 H 18.2" />
          <path d="M 18.2 6.2 V 27.4" />
          <path d="M 23.8 5.2 V 28.4" />
        </g>

        {/* 크 */}
        <g strokeWidth="3.25">
          <path d="M 33.5 7 H 49 C 50 7, 50.4 7.5, 50.3 8.8 C 50.1 13.4, 49.5 17, 48.6 19.6" />
          <path d="M 34 13.8 H 49.6" />
          <path d="M 30.8 25.6 H 53.2" />
        </g>

        {/* 플 (6단 가로획 가독성을 위한 광학 두께 보정) */}
        <g strokeWidth="2.55">
          <path d="M 62 5 H 81" />
          <path d="M 67.8 5 V 12" />
          <path d="M 75.2 5 V 12" />
          <path d="M 61 12 H 82" />
          <path d="M 59.6 16.5 H 83.4" />
          <path d="M 62.6 20.9 H 80 C 80.5 20.9, 80.7 21.2, 80.7 21.7 V 24.5 C 80.7 25, 80.5 25.3, 80 25.3 H 63.2 C 62.7 25.3, 62.5 25.6, 62.5 26.1 V 29 C 62.5 29.5, 62.8 29.8, 63.4 29.8 H 81" />
        </g>

        {/* 러 */}
        <g strokeWidth="3.25">
          <path d="M 90 7.2 H 99.6 C 100.2 7.2, 100.4 7.5, 100.4 8.2 V 14.8 C 100.4 15.5, 100.2 15.8, 99.6 15.8 H 90.8 C 90.2 15.8, 90 16.1, 90 16.8 V 24.4 C 90 25.3, 90.4 25.8, 91.3 25.8 H 101.2" />
          <path d="M 103.6 15.5 H 110.2" />
          <path d="M 110.2 5.2 V 28.4" />
        </g>

        {/* 스 */}
        <g strokeWidth="3.25">
          <path d="M 129.5 6.4 C 127.4 11.8, 123.8 16, 119.8 18.8" />
          <path d="M 129.5 9.8 C 132 13.8, 135.3 16.8, 139.2 18.8" />
          <path d="M 117.6 25.6 H 141.4" />
        </g>
      </g>

      {/* 우상단 시그니처 '+' 포인트 */}
      <g stroke="#0071E3" strokeWidth="3.1" strokeLinecap="round">
        <line x1="145.5" y1="8.8" x2="154.5" y2="8.8" />
        <line x1="150" y1="4.3" x2="150" y2="13.3" />
      </g>
    </svg>
  );
}

/** 심볼 마크 + 글자 로고 통합 브랜드 시그니처 */
export default function BrandLogo({
  variant = "full",
  size = "md",
  className,
}: BrandLogoProps) {
  return (
    <span
      className={`${styles.logo} ${styles[size]} ${className ?? ""}`.trim()}
      aria-label="레크플러스"
    >
      {variant !== "wordmark" && <RecPlusSymbol className={styles.symbol} />}
      {variant !== "symbol" && <RecPlusWordmark className={styles.wordmark} />}
    </span>
  );
}
