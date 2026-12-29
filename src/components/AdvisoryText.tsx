import { Fragment, type ReactNode } from "react";

/** Inline code, bold and italic text and links. Links keep only their text, the sources are listed separately. */
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|(?<!\w)_[^_\n]+_(?!\w)|!?\[[^\]]*\]\([^)\s]*\))/g).map((part, index) => {
    if (/^`.+`$/s.test(part)) return <code key={index} className="rounded bg-ink/70 px-1 py-0.5 font-mono text-[0.85em]">{part.slice(1, -1)}</code>;
    if (/^\*\*.+\*\*$/s.test(part)) return <strong key={index} className="font-semibold text-text">{part.slice(2, -2)}</strong>;
    if (/^_.+_$/.test(part)) return <em key={index}>{part.slice(1, -1)}</em>;
    return <Fragment key={index}>{/^!?\[([^\]]*)\]\(/.exec(part)?.[1] ?? part}</Fragment>;
  });
}

function block(text: string, key: string): ReactNode {
  const heading = /^#{1,6}\s+(.+)$/.exec(text);
  if (heading) return <p key={key} className="pt-2 font-semibold text-text">{inline(heading[1]!)}</p>;
  const lines = text.split("\n");
  if (lines.every((line) => /^\s*(?:[-*+]|\d+[.)])\s/.test(line))) {
    return (
      <ul key={key} className="list-disc space-y-1 pl-5">
        {lines.map((line, index) => <li key={index}>{inline(line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""))}</li>)}
      </ul>
    );
  }
  return <p key={key}>{inline(text)}</p>;
}

/** Shows the small part of Markdown that advisories use. Everything stays plain text, nothing becomes HTML. */
export function AdvisoryText({ text }: { text: string }) {
  const parts = text.replaceAll("\r\n", "\n").split(/^```[^\n]*\n?/m);
  return (
    <div className="space-y-3 leading-relaxed break-words text-soft">
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <pre key={index} tabIndex={0} className="overflow-x-auto rounded-xl bg-ink/70 p-4 font-mono text-xs leading-relaxed text-text">{part.trimEnd()}</pre>
        ) : (
          // Headings and lists do not always have empty lines around them.
          part
            .replace(/^(#{1,6}\s.+)$/gm, "\n$1\n")
            .replace(/^(?!\s*(?:[-*+]|\d+[.)])\s)(.+)\n(?=\s*(?:[-*+]|\d+[.)])\s)/gm, "$1\n\n")
            .split(/\n\s*\n/)
            .map((text) => text.trim())
            .filter(Boolean)
            .map((text, position) => block(text, `${index}-${position}`))
        ),
      )}
    </div>
  );
}
