import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './Markdown';

describe('renderMarkdown', () => {
  it('renders markdown', () => {
    expect(renderMarkdown('**bold**')).toContain('<strong>bold</strong>');
  });
  it('does not let raw HTML or scripts through', () => {
    const out = renderMarkdown('<img src=x onerror=alert(1)><script>alert(1)</script>');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script');
  });
  it('keeps < inside code spans readable', () => {
    expect(renderMarkdown('`a < b`')).toContain('<code>a &lt; b</code>');
  });
  it('strips javascript: links', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('javascript:');
  });
});
