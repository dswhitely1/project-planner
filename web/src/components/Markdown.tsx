import DOMPurify from 'dompurify';
import { Marked } from 'marked';
import { useMemo } from 'react';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Raw HTML in the source is shown as text, never rendered.
const md = new Marked({ gfm: true, breaks: true }).use({
  renderer: { html: ({ text }) => escapeHtml(text) },
});

/** Renders user markdown to sanitized HTML. */
export function renderMarkdown(src: string): string {
  const html = md.parse(src, { async: false });
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

export function Markdown({ source, empty }: { source: string; empty?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  if (!source.trim())
    return <p className="text-sm text-slate-400 italic">{empty ?? 'Nothing here.'}</p>;
  return <div className="prose-md text-sm" dangerouslySetInnerHTML={{ __html: html }} />;
}
