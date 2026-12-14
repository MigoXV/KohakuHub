import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { observer } from "mobx-react-lite";
import { Button, IconButton, Toolbar, Tooltip } from "@eacsu/mina-ui";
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
import { useThemeStore } from "@shared/theme";
import mermaid from "mermaid";
import Panzoom from "panzoom";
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
function DiagramTools({ pan, wrapper }) {
  useEffect(() => () => pan?.dispose(), [pan]);
  const zoom = (factor) =>
    pan?.zoomTo(wrapper.clientWidth / 2, wrapper.clientHeight / 2, factor);
  const actions = [
    ["放大", "i-carbon-zoom-in", () => zoom(1.25)],
    ["缩小", "i-carbon-zoom-out", () => zoom(0.8)],
    [
      "重置缩放",
      "i-carbon-zoom-reset",
      () => {
        pan?.moveTo(0, 0);
        pan?.zoomAbs(0, 0, 1);
      },
    ],
    [
      "切换全屏",
      "i-carbon-maximize",
      () => {
        if (!document.fullscreenElement)
          wrapper.requestFullscreen?.() || wrapper.webkitRequestFullscreen?.();
        else document.exitFullscreen?.() || document.webkitExitFullscreen?.();
      },
    ],
  ];
  return (
    <Toolbar label="图表工具">
      {actions.map(([label, icon, run]) => (
        <Tooltip
          key={icon}
          content={label}
          trigger={
            <IconButton
              variant="ghost"
              label={label}
              onClick={(event) => {
                event.stopPropagation();
                run();
              }}
            >
              <span className={icon} aria-hidden="true" />
            </IconButton>
          }
        />
      ))}
    </Toolbar>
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
  const themeStore = useThemeStore();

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

  // Get theme from store (reactive)
  const isDark = derived(() => themeStore.isDark);

  const getMermaidConfig = (dark) => {
    const styles = getComputedStyle(document.documentElement);
    const token = (name) => styles.getPropertyValue(name).trim();
    return {
      startOnLoad: false,
      securityLevel: "loose",
      fontFamily: token("--font-sans"),
      theme: "base",
      themeVariables: {
        darkMode: dark,
        background: token("--bg-primary"),
        mainBkg: token("--surface"),
        primaryColor: token("--surface"),
        primaryBorderColor: token("--border-strong"),
        primaryTextColor: token("--text-primary"),
        secondaryColor: token("--surface-subtle"),
        tertiaryColor: token("--selected"),
        lineColor: token("--text-secondary"),
        textColor: token("--text-primary"),
      },
      logLevel: "fatal",
    };
  };

  // Initialize Mermaid
  mermaid.initialize(getMermaidConfig(isDark.value));

  // Render mermaid diagrams after content updates
  async function renderMermaidDiagrams() {
    await afterPaint();
    if (!markdownContainer.value) return;

    portals.value = portals.value.filter((item) => item.host.isConnected);
    addCodeControls();

    // Re-initialize with current theme before rendering
    mermaid.initialize(getMermaidConfig(isDark.value));

    // Check if this is initial render or theme change
    const mermaidBlocks = markdownContainer.value.querySelectorAll(
      "pre code.language-mermaid",
    );
    const existingWrappers =
      markdownContainer.value.querySelectorAll(".mermaid-wrapper");
    if (mermaidBlocks.length > 0) {
      // Initial render: convert code blocks to wrappers
      for (let i = 0; i < mermaidBlocks.length; i++) {
        const block = mermaidBlocks[i];
        const code = block.textContent;
        const pre = block.parentElement;
        const wrapper = document.createElement("div");
        wrapper.className = "mermaid-wrapper";
        wrapper.setAttribute("data-mermaid-code", code);
        try {
          pre.replaceWith(wrapper);
          await renderSingleDiagram(wrapper, code, i);
        } catch (err) {
          console.error("Mermaid rendering error:", err);
          const errorDiv = document.createElement("div");
          errorDiv.className = "mermaid-error";
          errorDiv.setAttribute("role", "status");
          errorDiv.textContent = `无法渲染 Mermaid 图表。${err.message}`;
          wrapper.replaceWith(errorDiv, pre);
        }
      }
    } else if (existingWrappers.length > 0) {
      // Theme change: re-render existing diagrams
      for (let i = 0; i < existingWrappers.length; i++) {
        const wrapper = existingWrappers[i];
        const code = wrapper.getAttribute("data-mermaid-code");
        if (code) {
          // Remove old diagram and controls
          wrapper
            .querySelectorAll(".mermaid-diagram, .mermaid-controls")
            .forEach((el) => el.remove());
          // Re-render with new theme
          await renderSingleDiagram(wrapper, code, i);
        }
      }
    }
  }

  // Theme and content updates can start before the previous render resolves.
  const renders = new WeakMap();
  async function renderSingleDiagram(wrapper, code, index) {
    // Create container for mermaid diagram
    const id = `mermaid-${Date.now()}-${index}`;
    const container = document.createElement("div");
    renders.set(wrapper, container);
    container.className = "mermaid-diagram";

    // Render mermaid with current theme
    let svg;
    try {
      const result = await mermaid.render(id, code);
      if (renders.get(wrapper) !== container || !wrapper.isConnected) return;
      svg = result.svg;
    } catch (err) {
      if (renders.get(wrapper) !== container || !wrapper.isConnected) return;
      console.error("Mermaid render error:", err);
      container.classList.add("mermaid-error");
      container.textContent = "Mermaid 图表的语法有误，无法渲染。";
      wrapper.appendChild(container);
      return; // Exit early
    }
    container.innerHTML = svg;

    // Get SVG element
    const svgElement = container.querySelector("svg");
    if (svgElement) {
      // Remove any inline background from Mermaid
      svgElement.style.backgroundColor = "transparent";
    }

    // Create zoom controls
    const controls = document.createElement("div");
    controls.className = "mermaid-controls";
    // Initialize panzoom on SVG element
    let panzoomInstance = null;
    if (svgElement) {
      panzoomInstance = Panzoom(svgElement, {
        maxZoom: 3,
        minZoom: 0.3,
        bounds: false,
        boundsPadding: 0.1,
      });
    }

    wrapper.appendChild(controls);
    wrapper.appendChild(container);
    mountControls(
      controls,
      <DiagramTools pan={panzoomInstance} wrapper={wrapper} />,
    );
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

  // Watch for content changes and re-render mermaid
  __life.observe(
    () => props.content,
    async () => {
      await afterPaint();
      await renderMermaidDiagrams();
    },
    {
      flush: "post",
    },
  );

  // Watch for theme changes and re-initialize mermaid
  __life.observe(isDark, (newValue) => {
    mermaid.initialize(getMermaidConfig(newValue));
    // Re-render diagrams when theme changes
    renderMermaidDiagrams();
  });
  __life.onMount(() => {
    renderMermaidDiagrams();
  });
  const _ctx = bindings(
    {
      get themeStore() {
        return themeStore;
      },
      get props() {
        return props;
      },
      get markdownContainer() {
        return markdownContainer;
      },
      get renderedHTML() {
        return renderedHTML;
      },
      get isDark() {
        return isDark;
      },
      get getMermaidConfig() {
        return getMermaidConfig;
      },
      get renderMermaidDiagrams() {
        return renderMermaidDiagrams;
      },
      get renderSingleDiagram() {
        return renderSingleDiagram;
      },
      get renderMarkdown() {
        return renderMarkdown;
      },
      get useThemeStore() {
        return useThemeStore;
      },
      get mermaid() {
        return mermaid;
      },
      get Panzoom() {
        return Panzoom;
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
