import { useEffect, useState } from "react";

export default function ArticleOutline({ content }: { content: string }) {
  const [headings, setHeadings] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const nodes = document.querySelectorAll<HTMLElement>(
        ".repo-reading-surface .markdown-body h2, .repo-reading-surface .markdown-body h3",
      );
      setHeadings(
        Array.from(nodes, (node, index) => {
          node.id ||= `repo-section-${index}`;
          return { id: node.id, title: node.textContent || "" };
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [content]);
  if (!headings.length) return null;
  return (
    <nav className="repo-outline" aria-label="本页目录">
      <p>本页目录</p>
      {headings.map((heading) => (
        <a href={`#${heading.id}`} key={heading.id}>
          {heading.title}
        </a>
      ))}
    </nav>
  );
}
