import type { CSSProperties } from 'react';
import type { CoverStyle, Notebook } from '../types';

export interface CoverPreset {
  id: string;
  label: string;
  cover: CoverStyle;
}

export const COVER_PRESETS: CoverPreset[] = [
  { id: 'blue', label: 'Azul tinta', cover: { type: 'solid', color: '#2F5DA8' } },
  { id: 'amber', label: 'Ámbar', cover: { type: 'solid', color: '#C2700F' } },
  { id: 'forest', label: 'Verde bosque', cover: { type: 'solid', color: '#3E6B52' } },
  { id: 'plum', label: 'Ciruela', cover: { type: 'solid', color: '#6A4A7A' } },
  { id: 'brick', label: 'Ladrillo', cover: { type: 'solid', color: '#A23B3B' } },
  { id: 'night', label: 'Noche', cover: { type: 'solid', color: '#2C2A28' } },
  { id: 'sun', label: 'Sol', cover: { type: 'solid', color: '#D9A441' } },
  { id: 'sky', label: 'Cielo', cover: { type: 'gradient', from: '#3E6FB8', to: '#8BB8E8' } },
  { id: 'dusk', label: 'Atardecer', cover: { type: 'gradient', from: '#7B4B2A', to: '#E0A45C' } },
  { id: 'dots', label: 'Lunares', cover: { type: 'pattern', color: '#F2C94C', pattern: 'dots' } },
  { id: 'lines', label: 'Rayas', cover: { type: 'pattern', color: '#2F5DA8', pattern: 'lines' } },
  { id: 'diagonal', label: 'Diagonales', cover: { type: 'pattern', color: '#3E6B52', pattern: 'diagonal' } },
];

export const DEFAULT_COVER: CoverStyle = COVER_PRESETS[0].cover;

export function coverKey(cover: CoverStyle | undefined): string {
  if (!cover || typeof cover !== 'object') return '';
  try {
    return JSON.stringify(cover);
  } catch {
    return '';
  }
}

export function coverCss(cover: CoverStyle | undefined): CSSProperties {
  if (!cover || typeof cover !== 'object') return { backgroundColor: '#2F5DA8' };

  if (cover.type === 'gradient') {
    const from = typeof cover.from === 'string' && cover.from ? cover.from : '#2F5DA8';
    const to = typeof cover.to === 'string' && cover.to ? cover.to : '#1E3566';
    return { backgroundImage: `linear-gradient(150deg, ${from} 0%, ${to} 100%)`, backgroundColor: to };
  }

  if (cover.type === 'pattern') {
    const base = typeof cover.color === 'string' && cover.color ? cover.color : '#2F5DA8';
    const light = isLightColor(base);
    const soft = light ? 'rgba(36, 28, 20, 0.16)' : 'rgba(255, 255, 255, 0.26)';
    const dotSoft = light ? 'rgba(36, 28, 20, 0.22)' : 'rgba(255, 255, 255, 0.32)';
    switch (cover.pattern) {
      case 'grid':
        return {
          backgroundColor: base,
          backgroundImage: `linear-gradient(${soft} 1.5px, transparent 1.5px), linear-gradient(90deg, ${soft} 1.5px, transparent 1.5px)`,
          backgroundSize: '26px 26px',
        };
      case 'dots':
        return {
          backgroundColor: base,
          backgroundImage: `radial-gradient(${dotSoft} 2.4px, transparent 2.6px)`,
          backgroundSize: '20px 20px',
        };
      case 'diagonal':
        return {
          backgroundColor: base,
          backgroundImage: `repeating-linear-gradient(135deg, ${soft} 0 7px, transparent 7px 24px)`,
        };
      case 'lines':
      default:
        return {
          backgroundColor: base,
          backgroundImage: `repeating-linear-gradient(0deg, ${soft} 0 2px, transparent 2px 22px)`,
        };
    }
  }

  if (cover.type === 'image') {
    const src = typeof cover.src === 'string' ? cover.src : '';
    if (/^(data:image\/|https?:\/\/)/i.test(src) && !/["'()\\\s]/.test(src.replace(/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i, ''))) {
      return {
        backgroundImage: `url("${src}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundColor: '#3A3128',
      };
    }
    return { backgroundColor: '#3A3128' };
  }

  const color = typeof cover.color === 'string' && cover.color ? cover.color : '#2F5DA8';
  return { backgroundColor: color };
}

function isLightColor(color: string): boolean {
  const hex = color.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!match) return false;
  let value = match[1];
  if (value.length === 3) value = value.split('').map((c) => c + c).join('');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

export interface NotebookCoverProps {
  notebook: Pick<Notebook, 'title' | 'cover'>;
  className?: string;
  label?: string;
}

export function NotebookCover({ notebook, className = '', label }: NotebookCoverProps) {
  const title = (label ?? notebook.title ?? '').trim() || 'Sin título';
  return (
    <div className={`bn-cover ${className}`} style={coverCss(notebook.cover)}>
      <span className="bn-cover-spine" aria-hidden="true" />
      <span className="bn-cover-sheen" aria-hidden="true" />
      <span className="bn-cover-label">
        <span>{title}</span>
      </span>
    </div>
  );
}
