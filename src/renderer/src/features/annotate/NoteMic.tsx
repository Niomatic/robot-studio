import { Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useSetting } from '@/state/settings';
import { useApp } from '@/state/store';
import { dictationKind, listen, openSystemDictation, type Listening } from './dictation';

/**
 * The microphone of a note (brief 204). In a browser it listens and writes what is said into the note as it is heard; in the
 * desktop app on Windows it opens Windows voice typing on the note's field. `said` hands on the note's text with what was said.
 */
export function NoteMic({ field, text, said, onState }: { field: RefObject<HTMLTextAreaElement | null>; text: string; said(text: string): void; onState(state: string | null): void }) {
  const lang = useSetting('general.dictation');
  const kind = dictationKind();
  const [listening, setListening] = useState(false);
  const session = useRef<Listening | null>(null);
  useEffect(() => () => session.current?.stop(), []);
  if (!kind) return null;
  const start = () => {
    field.current?.focus();
    if (kind === 'system') {
      onState('Windows voice typing — speak; Win+H or a click on the note stops it');
      void openSystemDictation().catch((error) => { onState(null); useApp.getState().toast('error', (error as Error).message); });
      return;
    }
    // What is said goes after what is written; what is still being heard shows, and is replaced as it settles.
    const before = text.trim() ? `${text.trimEnd()} ` : '';
    setListening(true);
    onState('Listening… speak, then click the microphone again');
    session.current = listen(lang, (final, interim) => said(before + final + interim), (error) => {
      session.current = null;
      setListening(false);
      onState(null);
      if (error) useApp.getState().toast('error', error);
    });
  };
  const stop = () => session.current?.stop();
  return (
    <button
      type="button"
      className={`note-mic ${listening ? 'on' : ''}`}
      title={kind === 'system' ? 'Speak the note: Windows voice typing (Win+H) types it in' : listening ? 'Stop listening' : 'Speak the note — what you say is written in'}
      aria-pressed={listening}
      onClick={listening ? stop : start}
    >
      {listening ? <MicOff size={15} /> : <Mic size={15} />}
    </button>
  );
}
