import type { ReactNode } from 'react';
import {
  Camera,
  Eraser,
  Hand,
  Highlighter,
  Image as ImageIcon,
  LassoSelect,
  PenTool,
  Scissors,
  SquareDashed,
  Sticker,
} from 'lucide-react';
import type { ToolbarToolId } from '../types';

export const TOOL_META: Record<ToolbarToolId, { label: string; icon: ReactNode }> = {
  pen: { label: 'Bolígrafo', icon: <PenTool size={21} /> },
  highlighter: { label: 'Subrayador', icon: <Highlighter size={21} /> },
  eraser: { label: 'Borrador', icon: <Eraser size={21} /> },
  lasso: { label: 'Lazo', icon: <LassoSelect size={21} /> },
  select: { label: 'Seleccionar', icon: <SquareDashed size={21} /> },
  tape: { label: 'Cinta', icon: <Scissors size={20} /> },
  text: { label: 'Texto', icon: <Hand size={21} /> },
  image: { label: 'Imagen', icon: <ImageIcon size={21} /> },
  sticker: { label: 'Stickers', icon: <Sticker size={21} /> },
  camera: { label: 'Escanear', icon: <Camera size={21} /> },
};

export const ALL_TOOL_IDS = Object.keys(TOOL_META) as ToolbarToolId[];
