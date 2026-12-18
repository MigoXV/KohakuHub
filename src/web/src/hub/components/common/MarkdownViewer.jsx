import { useState, lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import { observer } from "mobx-react-lite";
import { Button, Loading } from "@eacsu/mina-ui";
import {
  view,
  bindings,
  cell,
  shallowCell,
  derived,
  afterPaint,
  withDefaults,
  classes,
} from "@shared/state";
import { copyToClipboard } from "@/utils/clipboard";
import { renderMarkdown } from "@/utils/markdown";
import "./MarkdownViewer.css";
function CopyCode({ block }) {
  const [label, setLabel] = useState("复制");
  return (
    <Button
      variant="ghost"
      data-size="small"
      aria-label="复制代码"
      onClick={async () =>
        setLabel(
          (await copyToClipboard(block.textContent)) ? "已复制" : "复制失败",
        )
      }
    >
      {label}
    </Button>
  );
}
const MermaidRenderer = lazy(() =>
  import("@eacsu/mina-charts/mermaid").then((m) => ({
    default: m.MermaidRenderer,
  })),
);
function Diagram({ source }) {
  const [failed, setFailed] = useState(false);
  return (
    <Suspense fallback={<Loading label="绘制图形…" />}>
      <MermaidRenderer source={source} onError={() => setFailed(true)} />
      {failed && (
        <details>
          <summary>原始 Mermaid 代码</summary>
          <pre>
            <code>{source}</code>
          </pre>
        </details>
      )}
    </Suspense>
  );
}
// Keep the rendered document stable when individual control portals change.
const MarkdownControls = observer(({ controls }) =>
  controls.value.map((item) => item.portal),
);
export default view(function Page_MarkdownViewer({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  /**
   * @typedef {Object} Props
   * @property {string} content - Markdown content to render
   * @property {boolean} stripFrontmatter - Strip YAML frontmatter (default: true for repo cards)
   * @property {string} repoType - Repository type (model/dataset/space) for image path resolution
   * @property {string} namespace - Repository namespace for image path resolution
   * @property {string} name - Repository name for image path resolution
   * @property {string} branch - Repository branch for image path resolution (default: 'main')
   */
  const props = withDefaults(__props, {
    content: {
      type: String,
      default: "",
    },
    stripFrontmatter: {
      type: Boolean,
      default: true,
    },
    repoType: {
      type: String,
      default: "",
    },
    namespace: {
      type: String,
      default: "",
    },
    name: {
      type: String,
      default: "",
    },
    branch: {
      type: String,
      default: "main",
    },
  });
  const markdownContainer = cell(null);
  const portals = shallowCell([]);
  let nextKey = 0;
  function mountControls(host, content) {
    if (!host.isConnected) return;
    portals.value = [
      ...portals.value.filter((item) => item.host.isConnected),
      { host, portal: createPortal(content, host, String(++nextKey)) },
    ];
  }
  const renderedHTML = derived(() => {
    return renderMarkdown(props.content, {
      stripFrontmatter: props.stripFrontmatter,
      repoContext:
        props.repoType && props.namespace && props.name
          ? {
              repoType: props.repoType,
              namespace: props.namespace,
              name: props.name,
              branch: props.branch,
            }
          : null,
    });
  });

  async function renderMermaidDiagrams() {
    await afterPaint();
    const root = markdownContainer.value;
    if (!root) return;
    portals.value = portals.value.filter((item) => item.host.isConnected);
    addCodeControls();
    for (const block of root.querySelectorAll("pre > code.language-mermaid")) {
      const host = document.createElement("div");
      host.className = "repository-diagram";
      block.parentElement.replaceWith(host);
      mountControls(host, <Diagram source={block.textContent} />);
    }
  }

  function addCodeControls() {
    if (!props.repoType) return;
    for (const block of markdownContainer.value.querySelectorAll(
      "pre > code:not(.language-mermaid)",
    )) {
      const pre = block.parentElement;
      if (pre.querySelector(".repo-code-toolbar")) continue;
      const toolbar = document.createElement("div");
      toolbar.className = "repo-code-toolbar";
      const language = document.createElement("span");
      language.textContent = (
        block.className.match(/language-([\w-]+)/)?.[1] || "code"
      ).toUpperCase();
      const host = document.createElement("span");
      toolbar.append(language, host);
      pre.prepend(toolbar);
      mountControls(host, <CopyCode block={block} />);
    }
  }

  __life.observe(() => renderedHTML.value, renderMermaidDiagrams, {
    flush: "post",
  });
  __life.onMount(() => {
    void renderMermaidDiagrams();
  });
  const _ctx = bindings(
    {
      get renderedHTML() {
        return renderedHTML;
      },
      get markdownContainer() {
        return markdownContainer;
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
        data-r495adda8={""}
        ref={(node) => {
          _ctx.$refs["markdownContainer"] = node;
          _ctx["markdownContainer"] = node;
        }}
        className={classes("markdown-body markdown-container")}
        dangerouslySetInnerHTML={{
          __html: _ctx.renderedHTML,
        }}
      ></div>
      <MarkdownControls controls={portals} />
    </>
  );
});
