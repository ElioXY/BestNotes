import type { CSSProperties } from 'react';
import type { CoverStyle } from '../types';
import styles from './Cover.module.css';

export function coverBackground(cover: CoverStyle): CSSProperties {
  switch (cover.type) {
    case 'solid':
      return { background: cover.color };
    case 'gradient':
      return { background: `linear-gradient(140deg, ${cover.from}, ${cover.to})` };
    case 'pattern': {
      const c = cover.color;
      const line = 'rgba(255,255,255,0.16)';
      const patterns: Record<string, string> = {
        lines: `repeating-linear-gradient(0deg, transparent 0 22px, ${line} 22px 24px), ${c}`,
        grid: `repeating-linear-gradient(0deg, transparent 0 22px, ${line} 22px 24px), repeating-linear-gradient(90deg, transparent 0 22px, ${line} 22px 24px), ${c}`,
        dots: `radial-gradient(rgba(255,255,255,0.3) 1.5px, transparent 1.6px) 0 0 / 16px 16px, ${c}`,
        diagonal: `repeating-linear-gradient(45deg, transparent 0 14px, ${line} 14px 18px), ${c}`,
      };
      return { background: patterns[cover.pattern] ?? c };
    }
    case 'image':
      return { background: `url(${cover.src}) center / cover no-repeat` };
  }
}

/** A Goodnotes-style notebook cover: flat colour, subtle top highlight, paper label. */
export function Cover({
  cover,
  title,
  spine = true,
  className,
  style,
}: {
  cover: CoverStyle;
  title?: string;
  spine?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`${styles.cover} ${className ?? ''}`} style={{ ...coverBackground(cover), ...style }}>
      {spine && <div className={styles.spine} />}
      <div className={styles.sheen} />
      {title && (
        <div className={styles.label}>
          <span>{title}</span>
        </div>
      )}
    </div>
  );
}
