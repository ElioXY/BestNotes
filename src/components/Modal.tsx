import { useEffect, type ReactNode } from 'react';
import styles from './Modal.module.css';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Custom header content (takes precedence over `title`). */
  titleNode?: ReactNode;
  children: ReactNode;
  /** 'sheet' slides up from the bottom (Goodnotes style), 'center' is an alert. */
  variant?: 'sheet' | 'center';
  footer?: ReactNode;
  fullHeight?: boolean;
  className?: string;
}

export function Modal({ open, onClose, title, titleNode, children, variant = 'sheet', footer, fullHeight, className }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const closeModal = () => onClose();
    document.addEventListener('keydown', onKey);
    document.addEventListener('bestnotes:close-modal', closeModal);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('bestnotes:close-modal', closeModal);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className={styles.backdrop} data-modal-open="true" onClick={onClose}>
      <div
        className={`${styles[variant]} ${fullHeight ? styles.full : ''} ${className ?? ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {variant === 'sheet' && <div className={styles.grabber} />}
        {titleNode ? <div className={styles.titleNode}>{titleNode}</div> : title ? <div className={styles.title}>{title}</div> : null}
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );
}
