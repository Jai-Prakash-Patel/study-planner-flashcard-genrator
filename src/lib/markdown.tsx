import React from 'react';

/**
 * Applies superscript (x^2) and subscript (H_2O) notation to a plain-text string,
 * returning React nodes. Used for plain text segments that may contain math notation.
 */
function applyMathNotation(text: string, keyPrefix: string | number): React.ReactNode[] {
  // Match: base^{exp} or base^exp  and  base_{sub} or base_digits
  const mathRegex = /([A-Za-z0-9]+)\^(\{[^}]+\}|[^\s_^{])|((?:[A-Za-z]+))\{?_\{?(\d+(?:\.\d+)?)\}?/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mathRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    if (match[1] !== undefined) {
      // Superscript
      const exp = match[2].replace(/[{}]/g, '');
      nodes.push(
        <React.Fragment key={`${keyPrefix}-sup-${match.index}`}>
          {match[1]}<sup className="text-[0.65em] align-super font-mono">{exp}</sup>
        </React.Fragment>
      );
    } else {
      // Subscript
      const sub = match[4].replace(/[{}]/g, '');
      nodes.push(
        <React.Fragment key={`${keyPrefix}-sub-${match.index}`}>
          {match[3]}<sub className="text-[0.65em] align-sub font-mono">{sub}</sub>
        </React.Fragment>
      );
    }
    lastIndex = mathRegex.lastIndex;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes.length > 0 ? nodes : [text];
}

/**
 * Enhanced safe markdown parser that renders:
 *   **bold**, *italic*, `inline code` (styled for formulas)
 *   x^2 superscript, H_2O subscript (in plain text)
 *   # / ## headings, bullet lists, numbered lists, blank-line spacers
 */
export function renderMarkdown(text: string, isQuestion: boolean = false): React.ReactNode {
  if (!text) return null;

  const lines = text.split('\n');
  return (
    <div className="space-y-1 text-left w-full animate-in fade-in duration-200">
      {lines.map((line, lineIdx) => {
        let cleanLine = line.trim();
        let isBullet = false;
        let isNumbered = false;
        let isHeading1 = false;
        let isHeading2 = false;

        if (cleanLine.startsWith('## ')) {
          isHeading2 = true;
          cleanLine = cleanLine.substring(3);
        } else if (cleanLine.startsWith('# ')) {
          isHeading1 = true;
          cleanLine = cleanLine.substring(2);
        } else if (/^[-*]\s/.test(cleanLine)) {
          isBullet = true;
          cleanLine = cleanLine.substring(2);
        } else if (/^\d+\.\s/.test(cleanLine)) {
          isNumbered = true;
          cleanLine = cleanLine.replace(/^\d+\.\s/, '');
        }

        // Inline token parser: `code` first, then **bold**, then *italic*
        const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
        const segments = cleanLine.split(tokenRegex);

        const parts: React.ReactNode[] = [];
        segments.forEach((seg, segIdx) => {
          if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
            parts.push(
              <code
                key={segIdx}
                className="bg-pink-950/60 border border-pink-500/40 px-2 py-0.5 rounded-md text-pink-300 font-mono text-[0.88em] font-semibold tracking-tight shadow-[0_0_8px_rgba(236,72,153,0.3)]"
              >
                {seg.slice(1, -1)}
              </code>
            );
          } else if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            parts.push(
              <strong key={segIdx} className="font-black text-pink-300">
                {applyMathNotation(seg.slice(2, -2), `b-${lineIdx}-${segIdx}`)}
              </strong>
            );
          } else if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
            parts.push(
              <em key={segIdx} className="italic text-cyan-300">
                {applyMathNotation(seg.slice(1, -1), `i-${lineIdx}-${segIdx}`)}
              </em>
            );
          } else {
            parts.push(
              <React.Fragment key={segIdx}>
                {applyMathNotation(seg, `t-${lineIdx}-${segIdx}`)}
              </React.Fragment>
            );
          }
        });

        if (isHeading1) {
          return (
            <h3 key={lineIdx} className="text-sm font-black text-white mt-4 mb-1 border-b border-pink-500/30 pb-0.5">
              {parts}
            </h3>
          );
        }
        if (isHeading2) {
          return (
            <h4 key={lineIdx} className="text-xs font-black text-pink-400 mt-3 mb-0.5 uppercase tracking-wide">
              {parts}
            </h4>
          );
        }
        if (isBullet) {
          return (
            <div key={lineIdx} className="flex items-start gap-2 text-xs md:text-sm pl-1 py-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-pink-500 shrink-0 mt-[7px] shadow-[0_0_6px_rgba(236,72,153,0.8)]" />
              <div className="flex-1 text-slate-100 font-medium leading-relaxed flex flex-wrap items-baseline gap-x-0.5">
                {parts}
              </div>
            </div>
          );
        }
        if (isNumbered) {
          const numMatch = line.trim().match(/^(\d+)\./);
          return (
            <div key={lineIdx} className="flex items-start gap-2 text-xs md:text-sm pl-1 py-0.5">
              <span className="text-pink-400 font-extrabold text-xs shrink-0 mt-0.5 font-mono">
                {numMatch?.[1]}.
              </span>
              <div className="flex-1 text-slate-100 font-medium leading-relaxed flex flex-wrap items-baseline gap-x-0.5">
                {parts}
              </div>
            </div>
          );
        }

        if (cleanLine === '') return <div key={lineIdx} className="h-1.5" />;

        const baseClass = isQuestion
          ? 'text-sm md:text-base font-extrabold text-white text-center leading-relaxed flex flex-wrap justify-center items-baseline gap-x-0.5'
          : 'text-xs md:text-sm font-semibold text-slate-200 leading-relaxed flex flex-wrap items-baseline gap-x-0.5';

        return (
          <p key={lineIdx} className={baseClass}>
            {parts}
          </p>
        );
      })}
    </div>
  );
}
