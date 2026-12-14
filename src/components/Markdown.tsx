import { Fragment, type ReactNode } from 'react';
import styles from './Markdown.module.css';

/**
 * Tiny dependency-free Markdown renderer: headings, lists, code fences,
 * inline bold/italic/code/links. Enough for AI answers and note previews.
 */
export function Markdown({ text }: { text: string }) {
  return <div className={styles.md}>{renderBlocks(text)}</div>;
}

function renderBlocks(text: string): ReactNode[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++;
      out.push(
        <pre key={key++} className={styles.code}>
          {lang && <span className={styles.lang}>{lang}</span>}
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      out.push(
        <div key={key++} className={`${styles.h} ${styles[`h${level}`]}`}>
          {renderInline(heading[2])}
        </div>,
      );
      i++;
      continue;
    }
    if (/^\s*([-*•]|\d+\.)\s+/.test(line)) {
      const items: string[] = [];
      const ordered = /^\s*\d+\./.test(line);
      while (i < lines.length && /^\s*([-*•]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*•]|\d+\.)\s+/, ''));
        i++;
      }
      out.push(
        ordered ? (
          <ol key={key++} className={styles.list}>
            {items.map((it, n) => (
              <li key={n}>{renderInline(it)}</li>
            ))}
          </ol>
        ) : (
          <ul key={key++} className={styles.list}>
            {items.map((it, n) => (
              <li key={n}>{renderInline(it)}</li>
            ))}
          </ul>
        ),
      );
      continue;
    }
    if (line.trim() === '') {
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() !== '' && !/^(#{1,4}\s|```|\s*([-*•]|\d+\.)\s)/.test(lines[i])) {
      para.push(lines[i++]);
    }
    out.push(
      <p key={key++} className={styles.p}>
        {renderInline(para.join(' '))}
      </p>,
    );
  }
  return out;
}

function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = regex.exec(text))) {
    if (m.index > last) tokens.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**') || t.startsWith('__')) tokens.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) tokens.push(<code key={k++} className={styles.inlineCode}>{t.slice(1, -1)}</code>);
    else if (t.startsWith('[')) {
      const mm = /\[([^\]]+)\]\(([^)]+)\)/.exec(t)!;
      tokens.push(
        <a key={k++} href={mm[2]} target="_blank" rel="noreferrer">
          {mm[1]}
        </a>,
      );
    } else tokens.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) tokens.push(text.slice(last));
  return [<Fragment key="frag">{tokens}</Fragment>];
}
