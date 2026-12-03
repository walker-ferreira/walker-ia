import { useRef } from 'react';
import Editor from '@monaco-editor/react';

export interface EditorHandle {
  setValue: (v: string) => void;
  getValue: () => string;
  setLanguage: (l: string) => void;
}

interface Props {
  onReady: (h: EditorHandle) => void;
}

export default function EditorView({ onReady }: Props) {
  const ref = useRef<any>(null);
  return (
    <div className="h-full w-full">
      <Editor
        height="100%"
        defaultLanguage="javascript"
        defaultValue={'// WALKER IA 8.1 - editor integrado\n// Abra um arquivo pelo explorador\n\nfunction hello() {\n  return "WALKER IA";\n}\n'}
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