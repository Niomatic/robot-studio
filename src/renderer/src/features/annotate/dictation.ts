import { client } from '@/state/api';
import { useApp } from '@/state/store';

/**
 * Speaking a note (brief 204) with what the system has, not a speech engine of our own. In a browser (Chrome, Edge) the page's
 * own speech recognition turns speech into text as it comes. Electron has that interface but no service behind it, so the
 * desktop app on Windows opens Windows voice typing instead — it types into the note's field, in the language of Windows.
 */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionClass = new () => Recognition;

const recognitionClass = (): RecognitionClass | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** How this window can take a spoken note: the page's own recognition, the system's voice typing, or not at all. */
export function dictationKind(): 'web' | 'system' | null {
  const electron = /\bElectron\//.test(navigator.userAgent);
  if (!electron && recognitionClass()) return 'web';
  if (electron && useApp.getState().info?.desktop && /Windows/.test(navigator.userAgent)) return 'system';
  return null;
}

export interface Listening { stop(): void }

/**
 * Listens and hands on what was said: `heard(final, interim)` with everything said so far that is settled, and what is still
 * being heard. Calls `ended` when it stops (by itself, by stop(), or on an error, which it names).
 */
export function listen(lang: string, heard: (final: string, interim: string) => void, ended: (error?: string) => void): Listening {
  const Kind = recognitionClass();
  if (!Kind) { ended('This window cannot listen.'); return { stop() {} }; }
  const recognition = new Kind();
  recognition.lang = lang === 'auto' ? navigator.language : lang;
  recognition.continuous = true;
  recognition.interimResults = true;
  let settled = '';
  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) settled += result[0].transcript;
      else interim += result[0].transcript;
    }
    heard(settled, interim);
  };
  recognition.onerror = (event) => ended(event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'The microphone is not allowed for this page.' : event.error === 'no-speech' ? undefined : `Listening stopped: ${event.error}.`);
  recognition.onend = () => ended();
  recognition.start();
  return { stop: () => recognition.stop() };
}

/** Opens Windows voice typing on the field that has the focus: the desktop app presses Win+H for the person. */
export const openSystemDictation = (): Promise<unknown> => client.call('ui.dictate');
