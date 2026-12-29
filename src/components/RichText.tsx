import * as React from 'react';
import { richTextToHtml } from '../lib/richText';

// ── Renderizador de texto enriquecido ───────────────────────────────────────
// Convierte el valor guardado (HTML con <b>/<u>/<br>, o texto plano legado) al
// HTML seguro que se muestra en pantalla, en las plantillas de impresión y en
// las vistas de detalle. No usar nunca con HTML sin pasar por richTextToHtml.

export interface RichTextProps {
  html?: string | null;
  className?: string;
  style?: React.CSSProperties;
  uppercase?: boolean;
  compactLines?: boolean;
  tag?: 'div' | 'p' | 'span';
}

export const RichText: React.FC<RichTextProps> = ({ html, className, style, uppercase, compactLines, tag = 'div' }) => {
  const Tag = tag;
  const safeHtml = richTextToHtml(html, uppercase);
  const content = compactLines
    ? safeHtml.replace(/(?:<br>\s*){2,}/g, '<br>').replace(/^\s*<br>|<br>\s*$/g, '')
    : safeHtml;
  return (
    <Tag
      className={className}
      style={style}
      dangerouslySetInnerHTML={{ __html: content }}
    />
  );
};
