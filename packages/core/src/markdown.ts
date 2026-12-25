import { Marked } from "marked";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const SAFE_URL = /^(https?:|mailto:|#|\/|\.\/|\.\.\/)/i;

const md = new Marked({ gfm: true, breaks: false });
md.use({
  renderer: {
    // Audit results are written by agents that read untrusted repositories.
    // Raw HTML is shown as text, never rendered.
    html(token) {
      return escapeHtml(token.text);
    },
    link(token) {
      const text = this.parser.parseInline(token.tokens);
      if (!SAFE_URL.test(token.href.trim())) return text;
      return `<a href="${escapeHtml(token.href)}" rel="noopener noreferrer nofollow">${text}</a>`;
    },
    image(token) {
      return escapeHtml(token.text || token.href);
    },
  },
});

/** Renders Markdown to HTML with raw HTML, images and unsafe links neutralised. */
export function safeMarkdown(source: string): string {
  return md.parse(source, { async: false }) as string;
}
