import { useRef } from 'react';
import Editor from '@monaco-editor/react';

export interface EditorHandle {
  setValue: (v: string) => void;
  getValue: () => string;
  setLanguage: (l: string) => void;
}

interface Props {
  path: string | null;
  language: string;
  initialValue: string;
  onReady: (h: EditorHandle) => void;
}

export default function EditorView({ path, language, initialValue, onReady }: Props) {
  const ref = useRef<any>(null);
  return (
    <div className="h-full w-full">
      <Editor
        path={path || 'untitled.txt'}
        height="100%"
        language={language}
        defaultValue={initialValue}
        theme="vs-dark"
        options={{ fontSize: 13, minimap: { enabled: false }, automaticLayout: true, scrollBeyondLastLine: false, padding: { top: 12 } }}
        onMount={(ed) => {
          ref.current = ed;
          onReady({
            setValue: (v) => ed.setValue(v),
            getValue: () => ed.getValue(),
            setLanguage: (l) => { const m = ed.getModel(); if (m) (window as any).monaco?.editor?.setModelLanguage(m, l); }
          });
        }}
      />
    </div>
  );
}