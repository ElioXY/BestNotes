import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BookOpen, Check, Plus, X } from 'lucide-react';
import { sortedNotebooks, useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { haptic } from '../native/shell';
import { Modal } from './Modal';
import styles from './NotebookTabs.module.css';

/** Top tab bar: keep several notebooks open and switch between them. */
export function NotebookTabs({ activeId }: { activeId: string }) {
  const notebooks = useLibrary((s) => s.notebooks);
  const tabs = useUI((s) => s.tabs);
  const selectTab = useUI((s) => s.selectTab);
  const closeTab = useUI((s) => s.closeTab);
  const goLibrary = useUI((s) => s.goLibrary);
  const navigate = useUI((s) => s.navigate);
  const pruneTabs = useUI((s) => s.pruneTabs);
  const [pickerOpen, setPickerOpen] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);

  // Drop tabs whose notebook was deleted from the library.
  const visibleTabs = tabs.filter((t) => notebooks[t.notebookId]);
  const sorted = sortedNotebooks(notebooks);
  const openIds = new Set(tabs.map((t) => t.notebookId));

  useEffect(() => {
    if (tabs.some((t) => !notebooks[t.notebookId])) pruneTabs(Object.keys(notebooks));
  }, [tabs, notebooks, pruneTabs]);

  const ensureActiveVisible = useCallback(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const el = strip.querySelector<HTMLElement>('[data-active="true"]');
    if (!el) return;
    const tabRect = el.getBoundingClientRect();
    const stripRect = strip.getBoundingClientRect();
    if (tabRect.left < stripRect.left) strip.scrollLeft += tabRect.left - stripRect.left - 6;
    else if (tabRect.right > stripRect.right) strip.scrollLeft += tabRect.right - stripRect.right + 6;
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(ensureActiveVisible);
    const strip = stripRef.current;
    const observer = strip ? new ResizeObserver(ensureActiveVisible) : null;
    if (strip && observer) observer.observe(strip);
    window.addEventListener('resize', ensureActiveVisible);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', ensureActiveVisible);
    };
  }, [activeId, visibleTabs.length, ensureActiveVisible]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const current = visibleTabs.findIndex((t) => t.notebookId === activeId);
    if (current < 0) return;
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const next = visibleTabs[(current + dir + visibleTabs.length) % visibleTabs.length];
    if (!next) return;
    e.preventDefault();
    selectTab(next.notebookId);
    requestAnimationFrame(() => document.getElementById(`note-tab-${next.notebookId}`)?.focus());
  };

  const pick = (notebookId: string, pageId?: string) => {
    haptic('light');
    useLibrary.getState().openNotebook(notebookId);
    navigate({ name: 'notebook', notebookId, pageId });
    setPickerOpen(false);
  };

  return (
    <>
      <div className={styles.bar}>
        <button type="button" className={styles.homeBtn} onClick={() => goLibrary()} aria-label="Ir a la biblioteca" title="Biblioteca">
          <BookOpen size={17} aria-hidden="true" />
          <span className={styles.homeLabel}>Biblioteca</span>
        </button>
        <div className={styles.tabs} role="tablist" aria-label="Notas abiertas" ref={stripRef} onKeyDown={handleKeyDown}>
          {visibleTabs.map((tab) => {
            const nb = notebooks[tab.notebookId];
            if (!nb) return null;
            const active = tab.notebookId === activeId;
            return (
              <div key={tab.notebookId} className={`${styles.tab} ${active ? styles.tabActive : ''}`} data-active={active}>
                <button
                  type="button"
                  id={`note-tab-${tab.notebookId}`}
                  role="tab"
                  aria-selected={active}
                  className={styles.tabMain}
                  title={nb.title}
                  onClick={() => {
                    if (!active) haptic('light');
                    selectTab(tab.notebookId);
                  }}
                >
                  <BookOpen size={13} className={styles.tabIcon} aria-hidden="true" />
                  <span className={styles.tabTitle}>{nb.title}</span>
                </button>
                <button
                  type="button"
                  className={styles.tabClose}
                  aria-label={`Cerrar ${nb.title}`}
                  title="Cerrar pestaña"
                  onClick={() => {
                    haptic('light');
                    closeTab(tab.notebookId);
                  }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className={styles.addBtn}
          onClick={() => {
            haptic('light');
            setPickerOpen(true);
          }}
          aria-label="Abrir otra nota"
          title="Abrir otra nota"
        >
          <Plus size={19} aria-hidden="true" />
        </button>
      </div>

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Abrir otra nota"
        footer={
          <button
            type="button"
            className={styles.pickerLibraryBtn}
            onClick={() => {
              setPickerOpen(false);
              goLibrary();
            }}
          >
            <BookOpen size={16} aria-hidden="true" /> Ir a la biblioteca
          </button>
        }
      >
        <p className={styles.pickerHint}>Elige una nota para abrirla en una pestaña.</p>
        {sorted.length === 0 ? (
          <p className={styles.pickerEmpty}>No hay notas todavía.</p>
        ) : (
          <div className={styles.pickerList}>
            {sorted.map((nb) => {
              const isOpen = openIds.has(nb.id);
              const isCurrent = nb.id === activeId;
              return (
                <button
                  key={nb.id}
                  type="button"
                  className={`${styles.pickerRow} ${isCurrent ? styles.pickerRowCurrent : ''}`}
                  onClick={() => pick(nb.id, nb.pageIds[0])}
                >
                  <span className={styles.pickerIcon}>
                    <BookOpen size={17} aria-hidden="true" />
                  </span>
                  <span className={styles.pickerText}>
                    <span className={styles.pickerTitle}>{nb.title}</span>
                    <span className={styles.pickerMeta}>
                      {nb.pageIds.length} {nb.pageIds.length === 1 ? 'página' : 'páginas'}
                      {isCurrent ? ' · En esta pestaña' : isOpen ? ' · Ya abierta' : ''}
                    </span>
                  </span>
                  {isOpen ? (
                    <span className={styles.pickerOpen}>
                      <Check size={14} aria-hidden="true" /> {isCurrent ? 'Actual' : 'Abierta'}
                    </span>
                  ) : (
                    <span className={styles.pickerAction}>Abrir</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Modal>
    </>
  );
}
