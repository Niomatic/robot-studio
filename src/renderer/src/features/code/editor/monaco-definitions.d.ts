// Monaco ships its Monarch grammars without type declarations; languages.ts reads two of them.
declare module 'monaco-editor/languages/definitions/*' {
  export const conf: unknown;
  export const language: unknown;
}
