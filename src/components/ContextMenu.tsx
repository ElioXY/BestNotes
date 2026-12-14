import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './ContextMenu.module.css';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  action: () => void;
  disabled?: boolean;
}

interface Props {
  open: boolean;
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

/** iOS-style context menu anchored to the tap position. */
export function ContextMenu({ open, x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    if (!open) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let left = x;
    let top = y;
    if (left + rect.width > window.innerWidth - 8) left = window.innerWidth - rect.width - 8;
    if (top + rect.height > window.innerHeight - 8) top = window.innerHeight - rect.height - 8;
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [open, x, y]);

  useEffect(() => {
    if (!open) return;
    const handler = () => onClose();
    const t = setTimeout(() => document.addEventListener('pointerdown', handler), 0);
    document.addEventListener('bestnotes:close-modal', handler);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', handler);
      document.removeEventListener('bestnotes:close-modal', handler);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div ref={ref} className={styles.menu} style={{ left: pos.left, top: pos.top }} onPointerDown={(e) => e.stopPropagation()}>
      {items.map((item, i) => (
        <button
          key={i}
          className={`${styles.item} ${item.danger ? styles.danger : ''}`}
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.disabled ? undefined : item.action();
          }}
        >
          <span className={styles.icon}>{item.icon}</span>
          {item.label}
        </button>
      ))}
    </div>
  );
}
