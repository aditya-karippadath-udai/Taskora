import {Fragment} from 'react';

interface HighlightedTextProps {
  text: string;
  terms: string[];
  className?: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function HighlightedText({text, terms, className}: HighlightedTextProps) {
  const cleanTerms = Array.from(
    new Set(terms.map((t) => t.trim()).filter((t) => t.length > 0)),
  ).sort((a, b) => b.length - a.length);

  if (!text || cleanTerms.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const pattern = cleanTerms.map(escapeRegExp).join('|');
  const regex = new RegExp(`(${pattern})`, 'gi');
  const parts = text.split(regex);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;
        const isMatch = cleanTerms.some((t) => t.toLowerCase() === part.toLowerCase());
        if (!isMatch) {
          return <Fragment key={`${idx}-t`}>{part}</Fragment>;
        }
        return (
          <mark
            key={`${idx}-m`}
            className="rounded-xs bg-accent-primary-subtle px-0.5 font-semibold text-accent-primary"
          >
            {part}
          </mark>
        );
      })}
    </span>
  );
}
