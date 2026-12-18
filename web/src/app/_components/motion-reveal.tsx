"use client";

/**
 * [스크롤 진입 페이드인 섹션 래퍼]
 * - 화면에 섹션이 보일 때 부드럽게 등장시키며, 사용자의 '동작 줄이기(prefers-reduced-motion)' 설정을 존중합니다.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import styles from "../page.module.css";

type MotionRevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
};

/** Scroll-triggered section entrance that remains fully visible without JavaScript. */
export function MotionReveal({ children, className, delay = 0 }: MotionRevealProps) {
  const elementRef = useRef<HTMLElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    setIsReady(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsVisible(true);
      observer.disconnect();
    }, { threshold: 0.12, rootMargin: "0px 0px -8%" });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const classes = [className, isReady ? styles.motionReady : "", isVisible ? styles.motionVisible : ""].filter(Boolean).join(" ");

  return <section ref={elementRef} className={classes} style={{ "--motion-delay": `${delay}ms` } as CSSProperties}>{children}</section>;
}
