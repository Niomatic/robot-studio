import { Bot } from 'lucide-react';
import type { ReactNode } from 'react';

/** A robot's picture on a soft stage; a quiet robot icon until a picture has been taken. */
export function Thumb({ src, children }: { src: string | null | undefined; children?: ReactNode }) {
  return (
    <div className="thumb">
      {src ? <img src={src} alt="" draggable={false} /> : <Bot className="thumb-empty" size={34} strokeWidth={1.5} />}
      {children}
    </div>
  );
}
