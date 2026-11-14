import { view, bindings, cell, derived, afterPaint, withDefaults, classes } from "@shared/state";
import { copyToClipboard } from "@/utils/clipboard";
import { renderMarkdown } from "@/utils/markdown";
import { useThemeStore } from "@/stores/theme";
import mermaid from "mermaid";
import Panzoom from "panzoom";
import "./MarkdownViewer.css";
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

  // Use Mermaid's built-in themes - they're designed properly
  const getMermaidConfig = (dark) => ({
    startOnLoad: false,
    securityLevel: "loose",
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
    theme: dark ? "dark" : "default",
    logLevel: "fatal", // Only log fatal errors, suppress warnings
  });

  // Initialize Mermaid
  mermaid.initialize(getMermaidConfig(isDark.value));

  // Render mermaid diagrams after content updates
  async function renderMermaidDiagrams() {
    await afterPaint();
    if (!markdownContainer.value) return;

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
        try {
          // Create wrapper for diagram + controls
          const wrapper = document.createElement("div");
          wrapper.className = "mermaid-wrapper";
          wrapper.setAttribute("data-mermaid-code", code); // Store code for re-rendering

          // Replace immediately
          pre.replaceWith(wrapper);

          // Render diagram into wrapper
          await renderSingleDiagram(wrapper, code, i);
        } catch (err) {
          console.error("Mermaid rendering error:", err);
          const errorDiv = document.createElement("div");
          errorDiv.className = "mermaid-error";
          errorDiv.innerHTML = `
          <div class="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-4 text-sm">
            <div class="font-semibold text-red-600 dark:text-red-400 mb-2">Mermaid Rendering Error</div>
            <div class="text-red-700 dark:text-red-300">${err.message}</div>
          </div>
        `;
          pre.parentElement?.insertBefore(errorDiv, pre);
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

  // Helper function to render a single diagram
  async function renderSingleDiagram(wrapper, code, index) {
    // Create container for mermaid diagram
    const id = `mermaid-${Date.now()}-${index}`;
    const container = document.createElement("div");
    container.className = "mermaid-diagram";
    container.id = id;

    // Render mermaid with current theme
    let svg;
    try {
      const result = await mermaid.render(id, code);
      svg = result.svg;
    } catch (err) {
      // Don't show Mermaid's error diagram, show our own error message
      console.error("Mermaid render error:", err);
      container.innerHTML = `
      <div class="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-4 text-sm">
        <div class="font-semibold text-red-600 dark:text-red-400 mb-2">Diagram Syntax Error</div>
        <div class="text-red-700 dark:text-red-300 text-xs">This diagram has a syntax error and cannot be rendered.</div>
      </div>
    `;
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
    controls.innerHTML = `
    <button class="mermaid-zoom-btn mermaid-zoom-in" title="Zoom In">
      <div class="i-carbon-zoom-in"></div>
    </button>
    <button class="mermaid-zoom-btn mermaid-zoom-out" title="Zoom Out">
      <div class="i-carbon-zoom-out"></div>
    </button>
    <button class="mermaid-zoom-btn mermaid-zoom-reset" title="Reset Zoom">
      <div class="i-carbon-zoom-reset"></div>
    </button>
    <button class="mermaid-zoom-btn mermaid-fullscreen" title="Fullscreen">
      <div class="i-carbon-maximize"></div>
    </button>
  `;

    // Initialize panzoom on SVG element
    let panzoomInstance = null;
    if (svgElement) {
      panzoomInstance = Panzoom(svgElement, {
        maxZoom: 3,
        minZoom: 0.3,
        bounds: false,
        boundsPadding: 0.1,
      });

      // Enable mouse wheel zoom on container
      container.addEventListener("wheel", (e) =>
        panzoomInstance.zoomWithWheel(e),
      );
    }

    // Zoom button handlers
    controls
      .querySelector(".mermaid-zoom-in")
      .addEventListener("click", (e) => {
        e.stopPropagation();
        if (panzoomInstance) panzoomInstance.zoomIn();
      });
    controls
      .querySelector(".mermaid-zoom-out")
      .addEventListener("click", (e) => {
        e.stopPropagation();
        if (panzoomInstance) panzoomInstance.zoomOut();
      });
    controls
      .querySelector(".mermaid-zoom-reset")
      .addEventListener("click", (e) => {
        e.stopPropagation();
        if (panzoomInstance) {
          panzoomInstance.moveTo(0, 0);
          panzoomInstance.zoomAbs(0, 0, 1);
        }
      });
    controls
      .querySelector(".mermaid-fullscreen")
      .addEventListener("click", (e) => {
        e.stopPropagation();
        if (!document.fullscreenElement) {
          wrapper.requestFullscreen?.() || wrapper.webkitRequestFullscreen?.();
        } else {
          document.exitFullscreen?.() || document.webkitExitFullscreen?.();
        }
      });

    // Assemble and insert
    wrapper.appendChild(controls);
    wrapper.appendChild(container);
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
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "复制";
      button.setAttribute("aria-label", "复制代码");
      button.addEventListener("click", async () => {
        button.textContent = (await copyToClipboard(block.textContent))
          ? "已复制"
          : "复制失败";
      });
      toolbar.append(language, button);
      pre.prepend(toolbar);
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
    </>
  );
});
