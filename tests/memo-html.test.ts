import { describe, expect, it } from "vitest";
import { renderMemoHtml } from "../server/domain/memo-html";

describe("renderMemoHtml", () => {
  it("keeps allowed formatting, lists and line breaks", () => {
    const html = renderMemoHtml("**粗体** <mark>高亮</mark> <u>下划线</u>\n第一行\n第二行\n\n- 一项\n- 二项");
    expect(html).toContain("<strong>粗体</strong>");
    expect(html).toContain("<mark>高亮</mark>");
    expect(html).toContain("<u>下划线</u>");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>一项</li>");
    expect(html).toContain("<br");
  });

  it("strips scripts, event handlers and javascript links", () => {
    const html = renderMemoHtml(
      '<script>alert(1)</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">click</a>',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
  });

  it("allows http links with safe rel/target attributes", () => {
    const html = renderMemoHtml("[example](https://example.com/a?b=1)");
    expect(html).toContain('href="https://example.com/a?b=1"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });
});
