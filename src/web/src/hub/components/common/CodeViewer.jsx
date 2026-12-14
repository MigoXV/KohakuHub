import { Button } from "@eacsu/mina-ui";
import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag } = UI;
import hljs from "highlight.js/lib/core";
import { copyToClipboard } from "@/utils/clipboard";
import { showMessage } from "@shared/ui";
// Import languages (same as markdown.js)
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import java from "highlight.js/lib/languages/java";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import go from "highlight.js/lib/languages/go";
import rust from "highlight.js/lib/languages/rust";
import php from "highlight.js/lib/languages/php";
import ruby from "highlight.js/lib/languages/ruby";
import swift from "highlight.js/lib/languages/swift";
import kotlin from "highlight.js/lib/languages/kotlin";
import shell from "highlight.js/lib/languages/shell";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import markdown from "highlight.js/lib/languages/markdown";
import css from "highlight.js/lib/languages/css";
import sql from "highlight.js/lib/languages/sql";

// Register languages
import "./CodeViewer.css";
export default view(function Page_CodeViewer({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  // Register languages
  hljs.registerLanguage("javascript", javascript);
  hljs.registerLanguage("js", javascript);
  hljs.registerLanguage("typescript", typescript);
  hljs.registerLanguage("ts", typescript);
  hljs.registerLanguage("python", python);
  hljs.registerLanguage("py", python);
  hljs.registerLanguage("java", java);
  hljs.registerLanguage("cpp", cpp);
  hljs.registerLanguage("csharp", csharp);
  hljs.registerLanguage("cs", csharp);
  hljs.registerLanguage("go", go);
  hljs.registerLanguage("rust", rust);
  hljs.registerLanguage("rs", rust);
  hljs.registerLanguage("php", php);
  hljs.registerLanguage("ruby", ruby);
  hljs.registerLanguage("rb", ruby);
  hljs.registerLanguage("swift", swift);
  hljs.registerLanguage("kotlin", kotlin);
  hljs.registerLanguage("kt", kotlin);
  hljs.registerLanguage("shell", shell);
  hljs.registerLanguage("sh", shell);
  hljs.registerLanguage("bash", bash);
  hljs.registerLanguage("json", json);
  hljs.registerLanguage("xml", xml);
  hljs.registerLanguage("yaml", yaml);
  hljs.registerLanguage("yml", yaml);
  hljs.registerLanguage("markdown", markdown);
  hljs.registerLanguage("md", markdown);
  hljs.registerLanguage("css", css);
  hljs.registerLanguage("sql", sql);
  const props = withDefaults(__props, {
    code: {
      type: String,
      required: true,
    },
    language: {
      type: String,
      default: "text",
    },
  });
  const codeLines = cell([]);
  const lineCount = derived(() => {
    return props.code ? props.code.split("\n").length : 0;
  });
  function highlightCode() {
    try {
      const lang = props.language || "text";
      let highlighted = "";
      if (hljs.getLanguage(lang)) {
        const result = hljs.highlight(props.code, {
          language: lang,
        });
        highlighted = result.value;
      } else {
        // Fallback to plain text
        highlighted = escapeHtml(props.code);
      }

      // Split into lines for line numbering
      codeLines.value = highlighted.split("\n");
    } catch (error) {
      console.error("Failed to highlight code:", error);
      codeLines.value = escapeHtml(props.code).split("\n");
    }
  }
  function escapeHtml(unsafe) {
    return unsafe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
  async function copyCode() {
    const success = await copyToClipboard(props.code);
    if (success) {
      showMessage.success("Code copied to clipboard");
    } else {
      showMessage.error("Failed to copy");
    }
  }

  // Watch for code or language changes
  __life.observe([() => props.code, () => props.language], highlightCode, {
    immediate: true,
  });
  __life.onMount(() => {
    highlightCode();
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get codeLines() {
        return codeLines;
      },
      get lineCount() {
        return lineCount;
      },
      get highlightCode() {
        return highlightCode;
      },
      get escapeHtml() {
        return escapeHtml;
      },
      get copyCode() {
        return copyCode;
      },
      get hljs() {
        return hljs;
      },
      get copyToClipboard() {
        return copyToClipboard;
      },
      get showMessage() {
        return showMessage;
      },
      get javascript() {
        return javascript;
      },
      get typescript() {
        return typescript;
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
      get csharp() {
        return csharp;
      },
      get go() {
        return go;
      },
      get rust() {
        return rust;
      },
      get php() {
        return php;
      },
      get ruby() {
        return ruby;
      },
      get swift() {
        return swift;
      },
      get kotlin() {
        return kotlin;
      },
      get shell() {
        return shell;
      },
      get bash() {
        return bash;
      },
      get json() {
        return json;
      },
      get xml() {
        return xml;
      },
      get yaml() {
        return yaml;
      },
      get markdown() {
        return markdown;
      },
      get css() {
        return css;
      },
      get sql() {
        return sql;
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
      <div data-r1c75080d={""} className={classes("code-viewer")}>
        <div
          data-r1c75080d={""}
          className={classes(
            "flex items-center justify-between mb-3 pb-3 border-b border-line dark:border-line",
          )}
        >
          <div
            data-r1c75080d={""}
            className={classes("flex items-center gap-2 min-w-0 flex-1")}
          >
            <ElTag data-r1c75080d={""} size={"small"} type={"info"}>
              {display(_ctx.language)}
            </ElTag>
            <span
              data-r1c75080d={""}
              className={classes(
                "text-xs sm:text-sm text-muted dark:text-muted whitespace-nowrap",
              )}
            >
              {display(_ctx.lineCount)}
              {" lines"}
            </span>
          </div>
          <Button
            data-size={"small"}
            data-r1c75080d={""}
            onClick={_ctx.copyCode}
            className={classes("flex-shrink-0")}
          >
            <div
              data-r1c75080d={""}
              className={classes("i-carbon-copy inline-block mr-1")}
            ></div>
            <span data-r1c75080d={""} className={classes("hidden sm:inline")}>
              {"复制"}
            </span>
            <span data-r1c75080d={""} className={classes("sm:hidden")}>
              {"复制"}
            </span>
          </Button>
        </div>
        <div data-r1c75080d={""} className={classes("code-container")}>
          <table data-r1c75080d={""} className={classes("code-table")}>
            <thead data-r1c75080d={""} className={classes("sr-only")}>
              <tr data-r1c75080d={""}>
                <th data-r1c75080d={""} scope={"col"}>
                  {"Line Number"}
                </th>
                <th data-r1c75080d={""} scope={"col"}>
                  {"Code Content"}
                </th>
              </tr>
            </thead>
            <tbody data-r1c75080d={""}>
              <>
                {each(
                  _ctx.codeLines,
                  (line, index) => (
                    <tr
                      data-r1c75080d={""}
                      key={index}
                      className={classes("code-line")}
                    >
                      <td
                        data-r1c75080d={""}
                        className={classes("line-number")}
                      >
                        {display(index + 1)}
                      </td>
                      <td
                        data-r1c75080d={""}
                        className={classes("line-content")}
                        dangerouslySetInnerHTML={{
                          __html: line,
                        }}
                      ></td>
                    </tr>
                  ),
                  undefined,
                )}
              </>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
});
