import type { ReactNode } from 'react';
import {
  Camera,
  Eraser,
  Hand,
  Highlighter,
  Image as ImageIcon,
  LassoSelect,
  PenTool,
  Ruler,
  Scissors,
  SquareDashed,
  Sticker,
  Zap,
} from 'lucide-react';
import type { ToolbarToolId } from '../types';

export const TOOL_META: Record<ToolbarToolId, { label: string; icon: ReactNode }> = {
  pen: { label: 'Bolígrafo', icon: <PenTool size={18} /> },
  highlighter: { label: 'Subrayador', icon: <Highlighter size={18} /> },
  eraser: { label: 'Borrador', icon: <Eraser size={18} /> },
  laser: { label: 'Láser', icon: <Zap size={18} /> },
  ruler: { label: 'Regla', icon: <Ruler size={18} /> },
  lasso: { label: 'Lazo', icon: <LassoSelect size={18} /> },
  select: { label: 'Seleccionar', icon: <SquareDashed size={18} /> },
  tape: { label: 'Cinta', icon: <Scissors size={18} /> },
  text: { label: 'Texto', icon: <Hand size={18} /> },
  image: { label: 'Imagen', icon: <ImageIcon size={18} /> },
  sticker: { label: 'Stickers', icon: <Sticker size={18} /> },
  camera: { label: 'Escanear', icon: <Camera size={18} /> },
};

export const ALL_TOOL_IDS = Object.keys(TOOL_META) as ToolbarToolId[];
