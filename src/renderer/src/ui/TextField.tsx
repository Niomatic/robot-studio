import { useEffect, useState } from 'react';

interface TextFieldProps {
  value: string;
  onCommit(v: string): void;
  className?: string;
  placeholder?: string;
  /** Let the field be cleared (commits ""); otherwise an empty value reverts. */
  allowEmpty?: boolean;
  /** Take the keyboard when it appears, and tell when it is left (for a field that stands in for something else while editing). */
  autoFocus?: boolean;
  onDone?(): void;
}

/** Text input that commits on Enter or blur and reverts on Escape. */
export function TextField({ value, onCommit, className = 'input', placeholder, allowEmpty = false, autoFocus = false, onDone }: TextFieldProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      className={className}
      value={text}
      placeholder={placeholder}
      spellCheck={false}
      autoFocus={autoFocus}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if ((text.trim() || allowEmpty) && text.trim() !== value) onCommit(text.trim());
        else setText(value);
        onDone?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setText(value);
          (e.target as HTMLInputElement).blur();
        }
        e.stopPropagation();
      }}
    />
  );
}
