/**
 * Code editor layer — a thin wrapper over the vendored CodeMirror 5 build.
 * The CodeMirror scripts load as classic <script> tags in index.html; this
 * module owns the editor configuration so the snippet modal and the Code
 * Editor page highlight and behave the same way.
 */

const MODE_BY_LANGUAGE = {
  JavaScript: { name: "javascript" },
  TypeScript: "text/typescript",
  Python: "text/x-python",
  HTML: "text/html",
  CSS: "text/css",
  SQL: "text/x-sql",
  Bash: "text/x-sh",
  Swift: "text/x-swift",
  Go: "text/x-go",
  Rust: "text/rust",
  Java: "text/x-java",
  "C#": "text/x-csharp",
  "C++": "text/x-c++src",
  PHP: "application/x-httpd-php",
  Ruby: "text/x-ruby",
  JSON: { name: "javascript", json: true },
  YAML: "text/x-yaml",
  Markdown: "text/markdown",
  Other: "text/plain",
};

export function isEditorAvailable() {
  return typeof window !== "undefined" && Boolean(window.CodeMirror);
}

export function modeForLanguage(language) {
  return MODE_BY_LANGUAGE[language] || "text/plain";
}

export function attachCodeEditor(textarea, options = {}) {
  const CodeMirror = typeof window !== "undefined" ? window.CodeMirror : null;
  if (!CodeMirror || !textarea) return null;

  const { language = "Other", onSave = null, onChange = null } = options;
  const extraKeys = {
    Tab: "indentMore",
    "Shift-Tab": "indentLess",
  };
  if (typeof onSave === "function") {
    extraKeys["Cmd-S"] = () => onSave();
    extraKeys["Ctrl-S"] = () => onSave();
  }

  const editor = CodeMirror.fromTextArea(textarea, {
    mode: modeForLanguage(language),
    theme: "kn",
    lineNumbers: true,
    lineWrapping: false,
    indentUnit: 2,
    tabSize: 2,
    indentWithTabs: false,
    smartIndent: true,
    matchBrackets: true,
    autoCloseBrackets: true,
    styleActiveLine: true,
    spellcheck: false,
    autocorrect: false,
    autocapitalize: false,
    extraKeys,
  });

  editor.getWrapperElement().classList.add("kn-editor");

  const controller = {
    editor,
    setLanguage(nextLanguage) {
      editor.setOption("mode", modeForLanguage(nextLanguage));
    },
    getValue() {
      return editor.getValue();
    },
    setValue(value) {
      editor.setValue(String(value ?? ""));
    },
    save() {
      editor.save();
    },
    focus() {
      editor.focus();
    },
    exec(command) {
      editor.execCommand(command);
    },
    replaceSelection(text) {
      editor.replaceSelection(text);
    },
    refresh() {
      editor.refresh();
    },
    destroy() {
      try {
        editor.toTextArea();
      } catch {
        /* The modal or page was already removed from the document. */
      }
    },
  };

  if (typeof onChange === "function") {
    editor.on("change", () => onChange(editor.getValue()));
  }

  return controller;
}
