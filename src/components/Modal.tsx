import { useEffect, useState, type ReactNode } from 'react';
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
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);

  // Keep the dialog mounted briefly so closing also animates.
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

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

  if (!open && !mounted) return null;
  const variantClosing = closing ? (variant === 'sheet' ? styles.sheetClosing : styles.centerClosing) : '';
  return (
    <div
      className={`${styles.backdrop} ${closing ? styles.backdropClosing : ''}`}
      data-modal-open="true"
      onClick={closing ? undefined : onClose}
    >
      <div
        className={`${styles[variant]} ${fullHeight ? styles.full : ''} ${variantClosing} ${className ?? ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-hidden={closing || undefined}
      >
        {variant === 'sheet' && <div className={styles.grabber} />}
        {titleNode ? <div className={styles.titleNode}>{titleNode}</div> : title ? <div className={styles.title}>{title}</div> : null}
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );
}
