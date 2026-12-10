import React from "react";

function renderInlineSegments(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[Pág\.?\s*\d+(?:\s*,\s*\d+)*\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\[Pág\.?\s*\d+/.test(part)) {
      return (
        <span
          key={idx}
          className="font-mono text-xs font-medium text-blue-700"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keyPrefix: string) => {
    if (!listBuffer) return;
    if (listBuffer.ordered) {
      elements.push(
        <ol key={keyPrefix} className="my-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
          {listBuffer.items.map((item, idx) => (
            <li key={idx}>{renderInlineSegments(item)}</li>
          ))}
        </ol>
      );
    } else {
      elements.push(
        <ul key={keyPrefix} className="my-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
          {listBuffer.items.map((item, idx) => (
            <li key={idx}>{renderInlineSegments(item)}</li>
          ))}
        </ul>
      );
    }
    listBuffer = null;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${index}`);
      return;
    }

    const h3Match = line.match(/^###\s+(.+)/);
    const h2Match = line.match(/^##\s+(.+)/);
    const h1Match = line.match(/^#\s+(.+)/);
    if (h1Match || h2Match || h3Match) {
      flushList(`list-${index}`);
      const text = (h3Match?.[1] || h2Match?.[1] || h1Match?.[1] || "").trim();
      elements.push(
        <h4 key={`h-${index}`} className="mt-3 mb-1.5 text-sm font-semibold text-slate-900">
          {renderInlineSegments(text)}
        </h4>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)/);
    if (bulletMatch) {
      if (listBuffer && listBuffer.ordered) {
        flushList(`list-${index}`);
      }
      if (!listBuffer) listBuffer = { ordered: false, items: [] };
      listBuffer.items.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.+)/);
    if (orderedMatch) {
      if (listBuffer && !listBuffer.ordered) {
        flushList(`list-${index}`);
      }
      if (!listBuffer) listBuffer = { ordered: true, items: [] };
      listBuffer.items.push(orderedMatch[1]);
      return;
    }

    flushList(`list-${index}`);
    elements.push(
      <p key={`p-${index}`} className="my-1.5 text-sm leading-relaxed text-slate-700">
        {renderInlineSegments(line)}
      </p>
    );
  });

  flushList("list-end");

  return <div className="space-y-1">{elements}</div>;
}
