import { ArrowDown, ArrowUp, Check, MapPin, RotateCcw, X } from 'lucide-react';
import { Modal } from './Modal';
import { useUI } from '../store/ui';
import { ALL_TOOL_IDS, TOOL_META } from './toolbarTools';
import type { ToolbarToolId } from '../types';
import styles from './ToolbarSheet.module.css';

export function ToolbarSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useUI((s) => s.settings);
  const setSettings = useUI((s) => s.setSettings);
  const toast = useUI((s) => s.toast);
  const toolbar = settings.toolbar;

  const toggle = (id: ToolbarToolId) => {
    const visible = toolbar.tools.includes(id);
    if (visible && toolbar.tools.length <= 1) {
      toast('Deja al menos una herramienta en la barra', 'error');
      return;
    }
    const tools = visible ? toolbar.tools.filter((t) => t !== id) : [...toolbar.tools, id];
    setSettings({ toolbar: { ...toolbar, tools } });
  };

  const move = (id: ToolbarToolId, dir: -1 | 1) => {
    const i = toolbar.tools.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= toolbar.tools.length) return;
    const tools = [...toolbar.tools];
    [tools[i], tools[j]] = [tools[j], tools[i]];
    setSettings({ toolbar: { ...toolbar, tools } });
  };

  const reset = () => {
    setSettings({
      toolbar: {
        tools: ['pen', 'highlighter', 'eraser', 'lasso', 'select', 'tape', 'text', 'image', 'sticker', 'camera'],
        x: null,
        y: null,
      },
    });
    toast('Barra restablecida', 'success');
  };

  const hidden = ALL_TOOL_IDS.filter((id) => !toolbar.tools.includes(id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleNode={
        <div className={styles.head}>
          <span>Barra de herramientas</span>
          <button className={styles.close} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
      }
      fullHeight
    >
      <p className={styles.hint}>
        Arrastra la barra desde el asa de puntos para colocarla donde quieras. Aquí eliges qué herramientas
        aparecen y en qué orden.
      </p>

      <div className={styles.groupTitle}>En la barra</div>
      <div className={styles.list}>
        {toolbar.tools.map((id, index) => (
          <div key={id} className={styles.row}>
            <span className={styles.icon}>{TOOL_META[id].icon}</span>
            <span className={styles.label}>{TOOL_META[id].label}</span>
            <div className={styles.arrows}>
              <button
                className={styles.arrow}
                disabled={index === 0}
                onClick={() => move(id, -1)}
                aria-label={`Subir ${TOOL_META[id].label}`}
              >
                <ArrowUp size={16} />
              </button>
              <button
                className={styles.arrow}
                disabled={index === toolbar.tools.length - 1}
                onClick={() => move(id, 1)}
                aria-label={`Bajar ${TOOL_META[id].label}`}
              >
                <ArrowDown size={16} />
              </button>
            </div>
            <button className={`${styles.check} ${styles.on}`} onClick={() => toggle(id)} aria-label={`Ocultar ${TOOL_META[id].label}`}>
              <Check size={15} />
            </button>
          </div>
        ))}
      </div>

      {hidden.length > 0 && (
        <>
          <div className={styles.groupTitle}>Ocultas</div>
          <div className={styles.list}>
            {hidden.map((id) => (
              <button key={id} className={styles.row} onClick={() => toggle(id)}>
                <span className={styles.icon}>{TOOL_META[id].icon}</span>
                <span className={styles.label}>{TOOL_META[id].label}</span>
                <span className={styles.plus}>Añadir</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className={styles.footer}>
        <button
          className={styles.ghost}
          onClick={() => setSettings({ toolbar: { ...toolbar, x: null, y: null } })}
        >
          <MapPin size={16} /> Anclar arriba
        </button>
        <button className={styles.ghost} onClick={reset}>
          <RotateCcw size={16} /> Restablecer
        </button>
      </div>
    </Modal>
  );
}
