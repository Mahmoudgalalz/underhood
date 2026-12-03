"use client";
import Editor, { loader, type Monaco } from "@monaco-editor/react";
import { tokens } from "@underhood/ui/tokens";
import { useMe } from "@/lib/client/me";
import { Cube } from "../ui/Cube";

// Self-hosted Monaco from static assets (no CDN).
loader.config({ paths: { vs: "/monaco/vs" } });

const hex = (v: string) => v.replace("#", "");
let themed = false;
/** DESIGN-GAP: design/editor/underhood-theme.json (D1) will replace this token-derived theme. */
function defineTheme(monaco: Monaco) {
  if (themed) return;
  themed = true;
  const c = tokens.color;
  monaco.editor.defineTheme("underhood", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "", foreground: hex(c.text.primary) },
      { token: "comment", foreground: hex(c.text.subtle), fontStyle: "italic" },
      { token: "keyword", foreground: hex(c.echo.violet) },
      { token: "string", foreground: hex(c.data.cyan) },
      { token: "number", foreground: hex(c.brand.amber) },
      { token: "type", foreground: hex(c.status.success) },
      { token: "identifier", foreground: hex(c.text.primary) },
      { token: "delimiter", foreground: hex(c.text.secondary) },
    ],
    colors: {
      "editor.background": c.bg.surface,
      "editor.foreground": c.text.primary,
      "editorLineNumber.foreground": c.text.muted,
      "editorLineNumber.activeForeground": c.text.secondary,
      "editor.lineHighlightBackground": c.bg.raised,
      "editorCursor.foreground": c.brand.amber,
      "editor.selectionBackground": c.border.strong,
      "editorIndentGuide.background1": c.border.default,
      "editorWidget.background": c.bg.raised,
      "editorWidget.border": c.border.default,
      "focusBorder": c.brand.amber,
    },
  });
}

export function CodeEditor({ path, value, onChange, readOnly }: { path: string; value: string; onChange?: (v: string) => void; readOnly?: boolean }) {
  // Settings → Accessibility → "Screen reader optimizations". "auto" lets Monaco detect one.
  const { me } = useMe();
  const screenReader = !!me?.user?.settings.screenReader;
  return (
    <Editor
      path={path}
      value={value}
      language="typescript"
      theme="underhood"
      beforeMount={(monaco) => {
        defineTheme(monaco);
        // Player files only: keep TS diagnostics quiet about the virtual `api` module.
        const ts = (monaco.languages as any).typescript;
        ts?.typescriptDefaults?.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
      }}
      onChange={(v) => onChange?.(v ?? "")}
      loading={<Cube size={48} pulse label="Loading the editor" />}
      options={{
        readOnly,
        fontFamily: tokens.font.mono.join(", "),
        fontSize: 14,
        lineHeight: 22,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        renderLineHighlight: "line",
        padding: { top: 12 },
        tabSize: 2,
        accessibilitySupport: screenReader ? "on" : "auto",
        ariaLabel: `Code editor: ${path}`,
      }}
    />
  );
}
