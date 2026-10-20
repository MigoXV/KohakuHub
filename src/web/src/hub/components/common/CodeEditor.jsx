import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag, ElButton } = UI;
import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { oneDark } from "@codemirror/theme-one-dark";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { rust } from "@codemirror/lang-rust";
import { php } from "@codemirror/lang-php";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { xml } from "@codemirror/lang-xml";
import { sql } from "@codemirror/lang-sql";
import { ElMessage } from "@shared/ui";
import "./CodeEditor.css";
export default view(function Page_CodeEditor({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
  expose: __expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    modelValue: {
      type: String,
      default: "",
    },
    language: {
      type: String,
      default: "plaintext",
    },
    readOnly: {
      type: Boolean,
      default: false,
    },
    height: {
      type: String,
      default: "600px",
    },
  });
  const emit = __emit;
  const editorContainer = cell(null);
  const editor = cell(null);
  const originalContent = cell(props.modelValue);
  const currentContent = cell(props.modelValue);
  const saving = cell(false);
  const modified = derived(() => {
    return currentContent.value !== originalContent.value;
  });
  const lineCount = derived(() => {
    return currentContent.value ? currentContent.value.split("\n").length : 0;
  });
  function getLanguageExtension(lang) {
    const langMap = {
      javascript: javascript(),
      js: javascript(),
      jsx: javascript({
        jsx: true,
      }),
      typescript: javascript({
        typescript: true,
      }),
      ts: javascript({
        typescript: true,
      }),
      tsx: javascript({
        typescript: true,
        jsx: true,
      }),
      python: python(),
      py: python(),
      java: java(),
      cpp: cpp(),
      c: cpp(),
      rust: rust(),
      rs: rust(),
      php: php(),
      html: html(),
      htm: html(),
      css: css(),
      scss: css(),
      json: json(),
      markdown: markdown(),
      md: markdown(),
      xml: xml(),
      sql: sql(),
    };
    return langMap[lang] || [];
  }
  function initEditor() {
    if (!editorContainer.value) return;

    // Determine theme based on system preference
    const isDark =
      document.documentElement.classList.contains("dark") ||
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const extensions = [
      basicSetup,
      keymap.of([
        ...defaultKeymap,
        indentWithTab,
        {
          key: "Mod-s",
          run: () => {
            if (modified.value && !props.readOnly) {
              saveFile();
            }
            return true;
          },
        },
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          const value = update.state.doc.toString();
          currentContent.value = value;
          emit("update:modelValue", value);
          emit("change", value);
        }
      }),
      EditorView.editable.of(!props.readOnly),
      getLanguageExtension(props.language),
    ];
    if (isDark) {
      extensions.push(oneDark);
    }
    const state = EditorState.create({
      doc: props.modelValue,
      extensions,
    });
    editor.value = new EditorView({
      state,
      parent: editorContainer.value,
    });
  }
  function saveFile() {
    if (!modified.value || saving.value) return;
    saving.value = true;
    emit(
      "save",
      currentContent.value,
      () => {
        // Callback after save
        originalContent.value = currentContent.value;
        saving.value = false;
        ElMessage.success("File saved successfully");
      },
      (error) => {
        // Error callback
        saving.value = false;
        ElMessage.error(error.message || "Failed to save file");
      },
    );
  }
  function resetContent() {
    if (editor.value) {
      editor.value.dispatch({
        changes: {
          from: 0,
          to: editor.value.state.doc.length,
          insert: originalContent.value,
        },
      });
      currentContent.value = originalContent.value;
    }
  }
  function updateTheme() {
    if (!editor.value) return;

    // Recreate editor with new theme
    const currentValue = editor.value.state.doc.toString();
    editor.value.destroy();
    initEditor();

    // Restore content
    if (currentValue !== props.modelValue) {
      editor.value.dispatch({
        changes: {
          from: 0,
          to: editor.value.state.doc.length,
          insert: currentValue,
        },
      });
    }
  }

  // Watch for theme changes
  const observer = new MutationObserver(updateTheme);
  __life.observe(
    () => props.modelValue,
    (newValue) => {
      if (editor.value && newValue !== currentContent.value) {
        editor.value.dispatch({
          changes: {
            from: 0,
            to: editor.value.state.doc.length,
            insert: newValue,
          },
        });
        originalContent.value = newValue;
        currentContent.value = newValue;
      }
    },
  );
  __life.onMount(() => {
    initEditor();

    // Observe theme changes on document element
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  __life.onDispose(() => {
    observer.disconnect();
    if (editor.value) {
      editor.value.destroy();
    }
  });

  // Expose methods for parent component
  __expose({
    saveFile,
    resetContent,
    getValue: () => currentContent.value,
    setValue: (value) => {
      if (editor.value) {
        editor.value.dispatch({
          changes: {
            from: 0,
            to: editor.value.state.doc.length,
            insert: value,
          },
        });
      }
    },
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get editorContainer() {
        return editorContainer;
      },
      get editor() {
        return editor;
      },
      get originalContent() {
        return originalContent;
      },
      get currentContent() {
        return currentContent;
      },
      get saving() {
        return saving;
      },
      get modified() {
        return modified;
      },
      get lineCount() {
        return lineCount;
      },
      get getLanguageExtension() {
        return getLanguageExtension;
      },
      get initEditor() {
        return initEditor;
      },
      get saveFile() {
        return saveFile;
      },
      get resetContent() {
        return resetContent;
      },
      get updateTheme() {
        return updateTheme;
      },
      get observer() {
        return observer;
      },
      get EditorView() {
        return EditorView;
      },
      get basicSetup() {
        return basicSetup;
      },
      get EditorState() {
        return EditorState;
      },
      get keymap() {
        return keymap;
      },
      get defaultKeymap() {
        return defaultKeymap;
      },
      get indentWithTab() {
        return indentWithTab;
      },
      get oneDark() {
        return oneDark;
      },
      get javascript() {
        return javascript;
      },
      get python() {
        return python;
      },
      get java() {
        return java;
      },
      get cpp() {
        return cpp;
      },
      get rust() {
        return rust;
      },
      get php() {
        return php;
      },
      get html() {
        return html;
      },
      get css() {
        return css;
      },
      get json() {
        return json;
      },
      get markdown() {
        return markdown;
      },
      get xml() {
        return xml;
      },
      get sql() {
        return sql;
      },
      get ElMessage() {
        return ElMessage;
      },
    },
    __props,
    {
      $router,
      $route,
      $refs,
    },
  );
  return () => (
    <>
      <div
        data-r6e3841c2={""}
        className={classes("code-editor-wrapper")}
        style={{ "--data-r6e3841c2-height": _ctx.height }}
      >
        <div data-r6e3841c2={""} className={classes("editor-toolbar")}>
          <div
            data-r6e3841c2={""}
            className={classes("flex items-center gap-2")}
          >
            <ElTag data-r6e3841c2={""} size={"small"} type={"info"}>
              {display(_ctx.language)}
            </ElTag>
            <span
              data-r6e3841c2={""}
              className={classes("text-sm text-gray-600 dark:text-gray-400")}
            >
              {display(_ctx.lineCount)}
              {" lines "}
            </span>
            {_ctx.modified ? (
              <span
                data-r6e3841c2={""}
                className={classes("text-xs text-orange-500")}
              >
                {"● Modified"}
              </span>
            ) : null}
          </div>
          <div
            data-r6e3841c2={""}
            className={classes("flex items-center gap-2")}
          >
            {_ctx.modified ? (
              <ElButton
                data-r6e3841c2={""}
                size={"small"}
                onClick={_ctx.resetContent}
              >
                <div
                  data-r6e3841c2={""}
                  className={classes("i-carbon-reset inline-block mr-1")}
                ></div>
                {" Reset "}
              </ElButton>
            ) : null}
            <ElButton
              data-r6e3841c2={""}
              size={"small"}
              type={"primary"}
              disabled={!_ctx.modified || _ctx.saving}
              loading={_ctx.saving}
              onClick={_ctx.saveFile}
            >
              {!_ctx.saving ? (
                <div
                  data-r6e3841c2={""}
                  className={classes("i-carbon-save inline-block mr-1")}
                ></div>
              ) : null}

              {display(_ctx.saving ? "Saving..." : "Save")}
            </ElButton>
          </div>
        </div>
        <div
          data-r6e3841c2={""}
          ref={(node) => {
            _ctx.$refs["editorContainer"] = node;
            _ctx["editorContainer"] = node;
          }}
          className={classes("editor-container")}
        ></div>
      </div>
    </>
  );
});
