/** A source file's kind at a glance, as small as JetBrains' file icons: a header, a sketch, Python, C/C++. */
export function FileIcon({ path }: { path: string }) {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? '';
  const [cls, text] = ext === 'py' ? ['py', 'py'] : ext === 'ino' ? ['ino', '∞'] : ext === 'h' || ext === 'hpp' || ext === 'hh' ? ['h', 'h'] : ['c', 'c'];
  return <span className={`ide-fi ${cls}`}>{text}</span>;
}
