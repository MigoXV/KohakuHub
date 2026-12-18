import { useContext } from "react";
import { Button } from "@eacsu/mina-ui";
import { RepositoryHeader } from "./RepositoryHeader";
import RepositoryTabs, { repositoryTabPath } from "./RepositoryTabs";
import RepositoryTags from "./RepositoryTags";
import ModelCardMetadata from "./ModelCardMetadata";
import RepositorySidebar from "./RepositorySidebar";
import RepositoryMetadata from "./RepositoryMetadata";
import RepositoryVersions from "./RepositoryVersions";
import DatasetReadingSurface from "@/features/dataset-detail/ReadingSurface";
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
const { ElIcon } = UI;
import { showMessage, dialogs } from "@shared/ui";
import { useAuthStore } from "@/stores/auth";
import { parseYAMLFrontmatter, normalizeMetadata } from "@/utils/yaml-parser";
import { resolveRepoTreeEntryPath } from "@/utils/repo-paths";
import { repoAPI } from "@/utils/api";
import MarkdownViewer from "@/components/common/MarkdownViewer.jsx";
import DetailedMetadataPanel from "@/components/repo/metadata/DetailedMetadataPanel.jsx";
import DatasetViewerTab from "@/components/repo/DatasetViewerTab.jsx";
import { RepositoryXetBadge } from "./XetBadge";
import { VersionSession } from "@/layout";

export default function RepoViewer(props) {
  const session = useContext(VersionSession);
  const branch = props.branch || "main";
  const auth = useAuthStore();
  const key = JSON.stringify([auth.username, branch]);
  if (session && !session.has(key)) {
    session.set(key, { folders: new Map() });
    if (session.size > 12) session.delete(session.keys().next().value);
  }
  const state = props.datasetState ?? session?.get(key);
  if (state && props.tab === "files") state.filePath = props.currentPath || "";
  return (
    <RepositoryView
      {...props}
      versionState={state}
      versionSession={session}
    />
  );
}

const RepositoryView = view(function Page_RepoViewer({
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
   * @property {string} repoType - Repository type (model/dataset/space)
   * @property {string} namespace - Repository namespace
   * @property {string} name - Repository name
   * @property {string} [branch] - Current branch
   * @property {string} [currentPath] - Current folder path
   * @property {string} [tab] - Active tab (card/files/commits)
   */
  const props = withDefaults(__props, {
    repoType: {
      type: String,
      required: true,
    },
    namespace: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    branch: {
      type: String,
      default: "main",
    },
    currentPath: {
      type: String,
      default: "",
    },
    tab: {
      type: String,
      default: "card",
    },
  });
  const router = $router;
  const authStore = useAuthStore();

  // State
  const loading = cell(true);
  const error = cell(null);
  const repoInfo = cell(null);
  const currentBranch = cell(props.branch);
  const fileTree = cell([]);
  const commits = cell([]);
  const commitsLoading = cell(false);
  const commitsHasMore = cell(false);
  const commitsNextCursor = cell(null);
  const filesLoading = cell(true);
  const filesError = cell("");
  const nextFilePage = cell(null);
  const commitsError = cell("");
  const previewFacts = cell(null);
  let treeRequest = 0;
  let readmeRequest = 0;
  let commitsRequest = 0;
  const readmeContent = cell("");
  const readmePath = cell(null);
  const readmeLoading = cell(true);
  const readmeError = cell("");
  const readmeMetadata = cell({});
  const deletingFolder = cell(false);

  // Computed
  const activeTab = derived(() => props.tab);
  const datasetDetail = derived(() => Boolean(props.datasetState));
  const datasetWorkbench = derived(
    () => datasetDetail.value && activeTab.value === "viewer",
  );
  const workbenchHeaderExpanded = cell(false);
  const repoHeaderHidden = derived(
    () => datasetWorkbench.value && !workbenchHeaderExpanded.value,
  );
  const repositoryBase = () =>
    `/${props.repoType}s/${encodeURIComponent(props.namespace)}/${encodeURIComponent(props.name)}`;
  const encodePath = (path) =>
    path.split("/").map(encodeURIComponent).join("/");
  const datasetTree = (path = "", revision = currentBranch.value) =>
    repositoryTabPath(repositoryBase(), "files", revision, path);
  const openDatasetFolder = (path) => router.push(datasetTree(path));

  function previewReporter(state) {
    return (facts) => recordPreview(facts, state);
  }

  function recordPreview(facts, state) {
    if (state !== props.datasetState) return;
    state.facts = facts;
    previewFacts.value = facts;
  }

  function openDatasetRow(target) {
    if (props.datasetState) props.datasetState.viewer.rowTarget = target;
    return navigateToTab("viewer");
  }

  function changeDatasetRevision(revision) {
    if (revision === currentBranch.value) return;
    const tab = activeTab.value;
    if (tab === "files") {
      const state = props.datasetSession?.get(revision) ??
        props.versionSession?.get(JSON.stringify([authStore.username, revision]));
      return router.push(datasetTree(state?.filePath, revision));
    }
    if (tab === "commits") {
      return router.push(
        `${repositoryBase()}/commits/${encodeURIComponent(revision)}`,
      );
    }
    router.push({
      path: repositoryBase(),
      query: {
        tab: tab === "card" ? undefined : tab,
        revision: revision === "main" ? undefined : revision,
      },
    });
  }
  const isOwner = derived(() => {
    return authStore.canWriteToNamespace(props.namespace);
  });
  const isNamespaceOrg = cell(false);
  const namespaceLink = derived(() => {
    if (isNamespaceOrg.value) {
      return `/organizations/${props.namespace}`;
    }
    return `/${props.namespace}`;
  });
  const pathSegments = derived(() => {
    return props.currentPath
      ? props.currentPath.split("/").filter(Boolean)
      : [];
  });
  const mainRepoInfo = derived(() =>
    currentBranch.value === "main" ? repoInfo.value : null,
  );
  const repositoryMetadata = derived(() => ({
    ...normalizeMetadata(mainRepoInfo.value?.cardData),
    ...readmeMetadata.value,
  }));
  const hasSafetensors = derived(
    () =>
      props.repoType === "model" &&
      (fileTree.value.some(
        (file) => file.type === "file" && /\.safetensors$/i.test(file.path),
      ) ||
        mainRepoInfo.value?.siblings?.some(({ rfilename }) =>
          /\.safetensors$/i.test(rfilename),
        )),
  );
  const hasDetailedMetadata = derived(() => {
    return Object.keys(repositoryMetadata.value).length > 0;
  });

  // Check if repo is from external source
  const isExternalRepo = derived(() => {
    return repoInfo.value?._source && repoInfo.value._source !== "local";
  });
  function formatSize(bytes) {
    if (!bytes || bytes === 0) return "-";
    if (bytes < 1000) return bytes + " B";
    if (bytes < 1000 * 1000) return (bytes / 1000).toFixed(1) + " KB";
    if (bytes < 1000 * 1000 * 1000)
      return (bytes / (1000 * 1000)).toFixed(1) + " MB";
    return (bytes / (1000 * 1000 * 1000)).toFixed(1) + " GB";
  }
  function navigateToTab(tab) {
    return router.push(
      repositoryTabPath(repositoryBase(), tab, currentBranch.value, props.versionState?.filePath),
    );
  }
  function navigateToUpload() {
    router.push(
      `${repositoryBase()}/upload/${encodeURIComponent(currentBranch.value)}`,
    );
  }
  const commitUrl = (commitId) => {
    const url = `${repositoryBase()}/commit/${encodeURIComponent(commitId)}`;
    return currentBranch.value === "main"
      ? url
      : url + "?revision=" + encodeURIComponent(currentBranch.value);
  };
  async function checkIfNamespaceIsOrg() {
    try {
      // Check namespace type (works with fallback sources)
      const { data } = await repoAPI.getNamespaceType(props.namespace);
      isNamespaceOrg.value = data.type === "org";
    } catch {
      // If unknown, assume user
      isNamespaceOrg.value = false;
    }
  }
  async function loadRepoInfo() {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await repoAPI.getInfo(
        props.repoType,
        props.namespace,
        props.name,
      );
      repoInfo.value = data;
      checkIfNamespaceIsOrg();
    } catch (err) {
      error.value = err.response?.data?.detail || "Failed to load repository";
      console.error("Failed to load repo info:", err);
    } finally {
      loading.value = false;
    }
  }
  async function loadFileTree({ cursor = null, force = false } = {}) {
    const request = ++treeRequest;
    const dataset = datasetDetail.value;
    const path = props.currentPath;
    const paginated =
      activeTab.value === "files" && (dataset || props.repoType === "model");
    const folders = activeTab.value === "files" ? props.versionState?.folders : null;
    const folder = folders ? (folders.get(path) ?? {}) : null;
    if (folder) folders.set(path, folder);
    if (folder?.entries && !cursor && !force) {
      fileTree.value = folder.entries;
      nextFilePage.value = folder.nextCursor;
      filesError.value = "";
      filesLoading.value = false;
      return;
    }

    filesLoading.value = true;
    filesError.value = "";
    if (paginated && !cursor) {
      fileTree.value = [];
      nextFilePage.value = null;
    }
    const revision = encodeURIComponent(currentBranch.value);
    const directory = path ? "/" + encodePath(path) : "";
    const args = [
      props.repoType,
      props.namespace,
      props.name,
      revision,
      directory,
    ];
    try {
      const { entries, nextCursor } = paginated
        ? await repoAPI.listTreePage(...args, { cursor, expand: true })
        : {
            entries: (await repoAPI.listTree(...args, { recursive: false }))
              .data,
          };
      if (request !== treeRequest) return;
      const merged = cursor ? [...fileTree.value, ...entries] : entries;
      fileTree.value = merged.sort((a, b) => {
        if (a.type === "directory" && b.type !== "directory") return -1;
        if (a.type !== "directory" && b.type === "directory") return 1;
        return a.path.localeCompare(b.path);
      });
      if (paginated) nextFilePage.value = nextCursor;
      if (folder) {
        folder.entries = fileTree.value;
        folder.nextCursor = nextCursor;
      }
    } catch (err) {
      if (request !== treeRequest) return;
      console.error("Failed to load file tree:", err);
      if (!cursor) {
        fileTree.value = [];
        nextFilePage.value = null;
      }
      filesError.value = cursor
        ? "无法加载更多文件。"
        : "无法读取这个版本的文件。";
    } finally {
      if (request === treeRequest) filesLoading.value = false;
    }
  }

  function loadMoreRepositoryFiles() {
    if (nextFilePage.value && !filesLoading.value) {
      return loadFileTree({ cursor: nextFilePage.value });
    }
  }

  async function loadReadme() {
    const request = ++readmeRequest;
    readmeLoading.value = true;
    readmeError.value = "";
    const sameOrigin = datasetDetail.value && !isExternalRepo.value;
    try {
      const filename = fileTree.value.find(
        (f) =>
          f.type === "file" &&
          (sameOrigin
            ? f.path.toLowerCase() === "readme.md"
            : f.path.toLowerCase().endsWith("readme.md")),
      )?.path;
      readmePath.value = filename;
      if (!filename) {
        readmeContent.value = "";
        readmeMetadata.value = {};
        if (datasetDetail.value && filesError.value)
          readmeError.value = "暂时无法读取 README.md。";
        return;
      }
      let rawContent;
      if (sameOrigin) {
        const { data } = await repoAPI.readDatasetReadme(
          props.namespace,
          props.name,
          currentBranch.value,
          filename,
        );
        rawContent = data;
      } else {
        const downloadUrl = `${repositoryBase()}/resolve/${encodeURIComponent(currentBranch.value)}/${encodePath(filename)}`;
        const response = await fetch(downloadUrl);
        if (!response.ok) {
          if (datasetDetail.value) throw new Error("README download failed");
          return;
        }
        rawContent = await response.text();
      }
      if (request !== readmeRequest) return;
      const { metadata, content } = parseYAMLFrontmatter(rawContent);
      readmeMetadata.value = normalizeMetadata(metadata);
      readmeContent.value = content || " ";
    } catch (err) {
      if (request !== readmeRequest) return;
      if (datasetDetail.value) {
        readmeError.value =
          err.response?.status === 413
            ? "README.md 超过预览大小上限。"
            : "暂时无法读取 README.md。";
      } else {
        console.error("Failed to load README:", err);
      }
      readmeContent.value = "";
      readmeMetadata.value = {};
    } finally {
      if (request === readmeRequest) readmeLoading.value = false;
    }
  }
  async function loadCommits(force = false, append = false) {
    const request = ++commitsRequest;
    const state = props.versionState;
    commitsError.value = "";
    if (!force && !append && state?.historyPage) {
      commits.value = state.historyPage.commits;
      commitsHasMore.value = state.historyPage.hasMore;
      commitsNextCursor.value = state.historyPage.nextCursor;
      commitsLoading.value = false;
      return;
    }
    commitsLoading.value = true;
    if (force) delete state.historyPage;
    try {
      const { data } = await repoAPI.listCommits(
        props.repoType,
        props.namespace,
        props.name,
        encodeURIComponent(currentBranch.value),
        { limit: 20, "expand[]": "parents", after: append ? commitsNextCursor.value : undefined },
      );
      if (request !== commitsRequest) return;
      const page = data.commits || [];
      commits.value = append ? [...commits.value, ...page] : page;
      commitsHasMore.value = data.hasMore || false;
      commitsNextCursor.value = data.nextCursor || null;
      state.historyPage = {
        commits: commits.value,
        nextCursor: commitsNextCursor.value,
        hasMore: commitsHasMore.value,
      };
    } catch (err) {
      if (request !== commitsRequest) return;
      console.error("Failed to load commits:", err);
      if (!append) {
        commits.value = [];
        commitsHasMore.value = false;
      }
      commitsError.value = append
        ? "无法加载更多提交。"
        : "无法读取这个版本的提交。";
    } finally {
      if (request === commitsRequest) commitsLoading.value = false;
    }
  }
  function loadMoreCommits() {
    if (commitsHasMore.value && !commitsLoading.value)
      return loadCommits(false, true);
  }
  function repositoryEntryUrl(file, action) {
    const path = resolveRepoTreeEntryPath(props.currentPath, file.path);
    return `${repositoryBase()}/${action}/${encodeURIComponent(currentBranch.value)}/${encodePath(path)}`;
  }
  function handleFileClick(file) {
    router.push(
      repositoryEntryUrl(file, file.type === "directory" ? "tree" : "blob"),
    );
  }
  const downloadFileUrl = (file) => repositoryEntryUrl(file, "resolve");
  async function createReadme() {
    try {
      const readmeContent = `# ${props.name}\n\nAdd your project description here.\n`;
      console.log("Creating README with content:", readmeContent);
      console.log("Using branch:", currentBranch.value);

      // Commit the README file using the commit API
      const result = await repoAPI.commitFiles(
        props.repoType,
        props.namespace,
        props.name,
        currentBranch.value,
        {
          message: "创建 README.md",
          files: [
            {
              path: "README.md",
              content: readmeContent,
            },
          ],
        },
      );
      console.log("Commit result:", result);
      showMessage.success("README.md created successfully");

      if (datasetDetail.value) return loadDatasetView(true);

      // Reload file tree and README
      await loadFileTree();
      await loadReadme();
    } catch (err) {
      console.error("Failed to create README:", err);
      console.error("Error response:", err.response);
      console.error("Error data:", err.response?.data);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to create README.md";
      showMessage.error(errorMsg);
    }
  }
  async function confirmDeleteFolder() {
    const folderName = pathSegments.value[pathSegments.value.length - 1];
    try {
      await dialogs.confirm(
        `确定删除文件夹“${folderName}”及其中的所有内容吗？此操作无法撤销。`,
        "删除文件夹",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );

      // User confirmed, proceed with deletion
      await deleteFolder();
    } catch {
      // User cancelled - do nothing
    }
  }
  async function deleteFolder() {
    deletingFolder.value = true;
    try {
      // Create commit with deletedFolder operation
      await repoAPI.commitFiles(
        props.repoType,
        props.namespace,
        props.name,
        currentBranch.value,
        {
          message: `Delete folder ${props.currentPath}`,
          operations: [
            {
              operation: "deletedFolder",
              path: props.currentPath,
            },
          ],
        },
      );
      const folderName = pathSegments.value[pathSegments.value.length - 1];
      showMessage.success(`文件夹“${folderName}”已删除`);

      props.versionState.folders.clear();
      delete props.versionState.historyPage;
      loadedHistoryBranch = null;
      if (datasetDetail.value) {
        return openDatasetFolder(pathSegments.value.slice(0, -1).join("/"));
      }

      // Navigate back to parent folder or repo root
      if (pathSegments.value.length > 1) {
        const parentPath = pathSegments.value.slice(0, -1).join("/");
        router.push(
          `/${props.repoType}s/${props.namespace}/${props.name}/tree/${currentBranch.value}/${parentPath}`,
        );
      } else {
        router.push(
          `/${props.repoType}s/${props.namespace}/${props.name}/tree/${currentBranch.value}`,
        );
      }
    } catch (err) {
      console.error("Failed to delete folder:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "删除文件夹失败";
      showMessage.error(errorMsg);
    } finally {
      deletingFolder.value = false;
    }
  }

  let datasetViewRequest = 0;
  let loadedReadmeBranch = null;
  let loadedHistoryBranch = null;

  async function loadDatasetView(force = false) {
    const request = ++datasetViewRequest;
    const branch = props.branch;
    const tab = props.tab;
    if (currentBranch.value !== branch) {
      ++treeRequest;
      ++readmeRequest;
      ++commitsRequest;
      loadedHistoryBranch = null;
      commitsLoading.value = false;
      currentBranch.value = branch;
      previewFacts.value = props.datasetState.facts ?? null;
      readmeContent.value = "";
      readmeMetadata.value = {};
      readmeLoading.value = true;
    }
    if (tab === "card" || tab === "metadata") {
      if (
        !force &&
        loadedReadmeBranch === branch &&
        !readmeLoading.value &&
        readmeContent.value
      )
        return;
      readmeLoading.value = true;
      await loadFileTree();
      if (request !== datasetViewRequest) return;
      await loadReadme();
      if (request === datasetViewRequest) loadedReadmeBranch = branch;
    } else if (tab === "files" || tab === "commits") {
      const tree = tab === "files" ? loadFileTree({ force }) : null;
      if (!isExternalRepo.value && (force || loadedHistoryBranch !== branch)) {
        loadedHistoryBranch = branch;
        commits.value = [];
        commitsHasMore.value = false;
        await loadCommits(force);
      }
      await tree;
    }
  }

  // Watchers
  __life.observe(
    () => JSON.stringify([props.branch, props.currentPath, props.tab]),
    () => {
      if (datasetDetail.value && repoInfo.value) loadDatasetView();
    },
  );
  __life.observe(
    () => props.currentPath,
    () => {
      if (!datasetDetail.value && activeTab.value === "files") {
        loadFileTree();
      }
    },
  );
  __life.observe(
    () => props.branch,
    (newBranch) => {
      if (datasetDetail.value) return;
      currentBranch.value = newBranch;
      if (
        ["files", "commits"].includes(activeTab.value) &&
        !isExternalRepo.value
      ) {
        commits.value = [];
        void loadCommits();
      }
      if (activeTab.value === "files") {
        loadFileTree();
      }
    },
  );
  __life.observe(
    () => props.tab,
    async (newTab) => {
      if (datasetDetail.value) {
        if (newTab !== "viewer") workbenchHeaderExpanded.value = false;
        return;
      }
      if (
        newTab === "files" &&
        (props.repoType === "model" || fileTree.value.length === 0)
      ) {
        await loadFileTree();
      } else if (
        (newTab === "card" || newTab === "metadata") &&
        !readmeContent.value
      ) {
        if (fileTree.value.length === 0) {
          await loadFileTree();
        }
        await loadReadme();
      } else if (newTab === "commits" && commits.value.length === 0) {
        await loadCommits();
      }
    },
  );
  __life.observe(
    fileTree,
    () => {
      if (
        !datasetDetail.value &&
        activeTab.value === "card" &&
        !readmeContent.value
      ) {
        loadReadme();
      }
    },
    {
      immediate: false,
    },
  );

  // Lifecycle
  __life.onMount(async () => {
    await loadRepoInfo();
    if (datasetDetail.value) return loadDatasetView();
    if (activeTab.value === "files") {
      if (!isExternalRepo.value) void loadCommits();
      await loadFileTree();
    } else if (activeTab.value === "card" || activeTab.value === "metadata") {
      await loadFileTree();
      await loadReadme();
    } else if (activeTab.value === "commits") {
      await loadCommits();
    }
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get router() {
        return router;
      },
      get authStore() {
        return authStore;
      },
      get loading() {
        return loading;
      },
      get error() {
        return error;
      },
      get repoInfo() {
        return repoInfo;
      },
      get currentBranch() {
        return currentBranch;
      },
      get fileTree() {
        return fileTree;
      },
      get commits() {
        return commits;
      },
      get commitsLoading() {
        return commitsLoading;
      },
      get commitsHasMore() {
        return commitsHasMore;
      },
      get commitsNextCursor() {
        return commitsNextCursor;
      },
      get filesLoading() {
        return filesLoading;
      },
      get readmeContent() {
        return readmeContent;
      },
      get readmeLoading() {
        return readmeLoading;
      },
      get readmeError() {
        return readmeError;
      },
      get readmePath() { return readmePath; },
      get readmeMetadata() {
        return readmeMetadata;
      },
      get deletingFolder() {
        return deletingFolder;
      },
      get datasetState() {
        return props.datasetState;
      },
      get previewFacts() {
        return previewFacts;
      },
      get previewReporter() {
        return previewReporter;
      },
      get nextFilePage() {
        return nextFilePage;
      },
      get loadMoreRepositoryFiles() {
        return loadMoreRepositoryFiles;
      },
      get filesError() {
        return filesError;
      },
      get commitsError() {
        return commitsError;
      },
      get folderHref() {
        return datasetTree;
      },
      get loadDatasetView() {
        return loadDatasetView;
      },
      get datasetDetail() {
        return datasetDetail;
      },
      get datasetWorkbench() {
        return datasetWorkbench;
      },
      get workbenchHeaderExpanded() {
        return workbenchHeaderExpanded;
      },
      get repoHeaderHidden() {
        return repoHeaderHidden;
      },
      get changeDatasetRevision() {
        return changeDatasetRevision;
      },
      get activeTab() {
        return activeTab;
      },
      get isOwner() {
        return isOwner;
      },
      get isNamespaceOrg() {
        return isNamespaceOrg;
      },
      get namespaceLink() {
        return namespaceLink;
      },
      get openDatasetRow() {
        return openDatasetRow;
      },
      get pathSegments() {
        return pathSegments;
      },
      get mainRepoInfo() {
        return mainRepoInfo;
      },
      get repositoryMetadata() {
        return repositoryMetadata;
      },
      get hasSafetensors() {
        return hasSafetensors;
      },
      get hasDetailedMetadata() {
        return hasDetailedMetadata;
      },
      get isExternalRepo() {
        return isExternalRepo;
      },
      get formatSize() {
        return formatSize;
      },
      get navigateToTab() {
        return navigateToTab;
      },
      get repositoryBase() {
        return repositoryBase;
      },
      get navigateToUpload() {
        return navigateToUpload;
      },
      get commitUrl() {
        return commitUrl;
      },
      get downloadFileUrl() {
        return downloadFileUrl;
      },
      get checkIfNamespaceIsOrg() {
        return checkIfNamespaceIsOrg;
      },
      get loadRepoInfo() {
        return loadRepoInfo;
      },
      get loadFileTree() {
        return loadFileTree;
      },
      get loadReadme() {
        return loadReadme;
      },
      get loadCommits() {
        return loadCommits;
      },
      get loadMoreCommits() {
        return loadMoreCommits;
      },
      get handleFileClick() {
        return handleFileClick;
      },
      get createReadme() {
        return createReadme;
      },
      get confirmDeleteFolder() {
        return confirmDeleteFolder;
      },
      get deleteFolder() {
        return deleteFolder;
      },
      get showMessage() {
        return showMessage;
      },
      get dialogs() {
        return dialogs;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get parseYAMLFrontmatter() {
        return parseYAMLFrontmatter;
      },
      get normalizeMetadata() {
        return normalizeMetadata;
      },
      get repoAPI() {
        return repoAPI;
      },
      get MarkdownViewer() {
        return MarkdownViewer;
      },
      get DetailedMetadataPanel() {
        return DetailedMetadataPanel;
      },
      get DatasetViewerTab() {
        return DatasetViewerTab;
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
        className={classes([
          "container-main repo-page",
          (_ctx.datasetDetail || ["files", "commits"].includes(_ctx.activeTab)) && "dataset-detail",
          _ctx.datasetWorkbench && "repo-workbench",
          "repo-page-reading",
        ])}
      >
        {_ctx.loading ? (
          <div data-rafe6623f={""} className={classes("text-center py-20")}>
            <ElIcon
              data-rafe6623f={""}
              className={classes("is-loading")}
              size={40}
            >
              <div
                data-rafe6623f={""}
                className={classes("i-carbon-loading")}
              ></div>
            </ElIcon>
          </div>
        ) : _ctx.error ? (
          <div data-rafe6623f={""} className={classes("text-center py-20")}>
            <div
              data-rafe6623f={""}
              className={classes("i-carbon-warning text-6xl text-accent mb-4")}
            ></div>
            <h2
              data-rafe6623f={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {"仓库不存在"}
            </h2>
            <p data-rafe6623f={""} className={classes("text-muted mb-4")}>
              {display(_ctx.error)}
            </p>
            <Button
              data-rafe6623f={""}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
            >
              {"返回"}
            </Button>
          </div>
        ) : (
          <>
            {_ctx.repoHeaderHidden && (
              <h1 className="sr-only">
                {_ctx.namespace} / {_ctx.name}
              </h1>
            )}
            <div
              id={_ctx.datasetDetail ? "dataset-repository-header" : undefined}
              className={_ctx.datasetDetail ? "dataset-header-motion" : undefined}
              inert={_ctx.repoHeaderHidden || undefined}
              aria-hidden={_ctx.repoHeaderHidden || undefined}
            >
              <div
                className={_ctx.datasetDetail ? "dataset-header-content" : undefined}
              >
                <RepositoryHeader
                  type={_ctx.repoType}
                  namespace={_ctx.namespace}
                  name={_ctx.name}
                  namespaceLink={_ctx.namespaceLink}
                  info={_ctx.repoInfo}
                  revision={_ctx.currentBranch}
                />
              </div>
            </div>
            <RepositoryTabs
              type={_ctx.repoType}
              tab={_ctx.activeTab}
              base={_ctx.repositoryBase()}
              revision={_ctx.currentBranch}
              filePath={_ctx.props.versionState?.filePath}
              canWrite={_ctx.isOwner}
              external={_ctx.isExternalRepo}
              headerAction={
                _ctx.datasetWorkbench && (
                  <Button
                    variant="ghost"
                    type="button"
                    className="repo-header-toggle"
                    aria-controls="dataset-repository-header"
                    aria-expanded={_ctx.workbenchHeaderExpanded}
                    aria-label={
                      _ctx.repoHeaderHidden ? "展开仓库页头" : "收起仓库页头"
                    }
                    onClick={() => {
                      _ctx.workbenchHeaderExpanded =
                        !_ctx.workbenchHeaderExpanded;
                    }}
                  >
                    <span
                      className={
                        _ctx.repoHeaderHidden
                          ? "i-carbon-chevron-down"
                          : "i-carbon-chevron-up"
                      }
                      aria-hidden="true"
                    />
                    <span className="repo-header-toggle-label">
                      {_ctx.repoHeaderHidden ? "展开页头" : "收起页头"}
                    </span>
                  </Button>
                )
              }
              filesBadge={
                (_ctx.datasetDetail || _ctx.repoType === "model") && (
                  <RepositoryXetBadge
                    repo={_ctx.repoInfo}
                    type={_ctx.repoType}
                    namespace={_ctx.namespace}
                    name={_ctx.name}
                    revision={_ctx.currentBranch}
                  />
                )
              }
            />
            <div className="repo-workspace">
              <div
                className={classes([
                  "repo-body",
                  (_ctx.activeTab === "card" || (_ctx.activeTab === "metadata" && _ctx.repoType === "space"))
                    ? "repo-body-reading"
                    : "repo-body-wide",
                ])}
              >
                <DatasetReadingSurface
                  key={
                    _ctx.datasetDetail
                      ? JSON.stringify([_ctx.currentBranch, _ctx.activeTab])
                      : "repo"
                  }
                  overview={_ctx.datasetDetail && _ctx.activeTab === "card"}
                  memory={
                    _ctx.datasetState &&
                    (_ctx.activeTab === "card"
                      ? _ctx.datasetState.overview
                      : _ctx.activeTab === "metadata"
                        ? (_ctx.datasetState.metadata ??= {})
                        : null)
                  }
                  loading={_ctx.readmeLoading}
                >
                  {_ctx.activeTab === "card" &&
                    _ctx.repoType === "dataset" &&
                    !_ctx.isExternalRepo && (
                      <DatasetViewerTab
                        compact
                        namespace={_ctx.namespace}
                        name={_ctx.name}
                        branch={_ctx.currentBranch}
                        onOpen={() => _ctx.navigateToTab("viewer")}
                        onOpenRow={_ctx.openDatasetRow}
                        viewState={_ctx.datasetState?.overview}
                        onPreview={
                          _ctx.datasetState
                            ? _ctx.previewReporter(_ctx.datasetState)
                            : undefined
                        }
                      />
                    )}
                  {_ctx.activeTab === "card" ? (
                    <div
                      data-rafe6623f={""}
                      className="card overflow-hidden repo-readme"
                    >
                      <div
                        data-rafe6623f={""}
                        className={classes("max-w-full overflow-x-auto")}
                      >
                        {_ctx.readmeLoading ? (
                          <div
                            data-rafe6623f={""}
                            className={classes("text-center py-12")}
                          >
                            <ElIcon
                              data-rafe6623f={""}
                              className={classes("is-loading")}
                              size={40}
                            >
                              <div
                                data-rafe6623f={""}
                                className={classes("i-carbon-loading")}
                              ></div>
                            </ElIcon>
                            <p
                              data-rafe6623f={""}
                              className={classes(
                                "mt-4 text-muted dark:text-muted",
                              )}
                            >
                              {" Loading README... "}
                            </p>
                          </div>
                        ) : _ctx.readmeError ? (
                          <div className="dataset-readme-error" role="alert">
                            <p>{_ctx.readmeError}</p>
                            <Button
                              variant="ghost"
                              onClick={() => _ctx.loadDatasetView(true)}
                            >
                              重试
                            </Button>
                          </div>
                        ) : _ctx.readmeContent ? (
                          <div data-rafe6623f={""}>
                            <MarkdownViewer
                              data-rafe6623f={""}
                              content={_ctx.readmeContent}
                              repoType={_ctx.repoType}
                              namespace={_ctx.namespace}
                              name={_ctx.name}
                              branch={_ctx.currentBranch}
                            ></MarkdownViewer>
                          </div>
                        ) : (
                          <div
                            data-rafe6623f={""}
                            className={classes(
                              "text-center py-12 text-muted dark:text-muted",
                            )}
                          >
                            <div
                              data-rafe6623f={""}
                              className={classes(
                                "i-carbon-document-blank text-6xl mb-4 inline-block",
                              )}
                            ></div>
                            <p data-rafe6623f={""}>{"未找到 README.md"}</p>
                            {_ctx.isOwner ? (
                              <Button
                                variant="primary"
                                data-rafe6623f={""}
                                className={classes("mt-4")}
                                onClick={_ctx.createReadme}
                              >
                                {" 创建 README.md "}
                              </Button>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}
                  {_ctx.repoType === "model" &&
                    _ctx.activeTab === "card" &&
                    !_ctx.readmeLoading && (
                      <ModelCardMetadata metadata={_ctx.repositoryMetadata} />
                    )}
                  {_ctx.activeTab === "metadata" && _ctx.repoType === "space" && (
                    <RepositoryTags
                      metadata={_ctx.repositoryMetadata}
                      info={_ctx.mainRepoInfo}
                      hasSafetensors={_ctx.hasSafetensors}
                    />
                  )}
                  {_ctx.activeTab === "metadata" && _ctx.repoType !== "space" ? (
                    <RepositoryMetadata
                      readmePath={_ctx.readmeLoading ? null : _ctx.readmePath}
                      type={_ctx.repoType}
                      info={_ctx.mainRepoInfo}
                      onRevision={_ctx.changeDatasetRevision}
                      namespaceLink={_ctx.namespaceLink}
                      hasSafetensors={_ctx.hasSafetensors}
                      key={_ctx.currentBranch}
                      namespace={_ctx.namespace}
                      name={_ctx.name}
                      revision={_ctx.currentBranch}
                      metadata={_ctx.repositoryMetadata}
                      facts={_ctx.previewFacts}
                      readmeLoading={_ctx.readmeLoading}
                      readmeError={_ctx.readmeError}
                      external={_ctx.isExternalRepo}
                    />
                  ) : _ctx.activeTab === "metadata" ? (
                    <div data-rafe6623f={""}>
                      {_ctx.hasDetailedMetadata ? (
                        <DetailedMetadataPanel
                          data-rafe6623f={""}
                          metadata={_ctx.repositoryMetadata}
                          repoType={_ctx.repoType}
                        ></DetailedMetadataPanel>
                      ) : (
                        <div
                          data-rafe6623f={""}
                          className={classes(
                            "card text-center py-12 text-muted dark:text-muted",
                          )}
                        >
                          <div
                            data-rafe6623f={""}
                            className={classes(
                              "i-carbon-information text-6xl mb-4 inline-block",
                            )}
                          ></div>
                          <p data-rafe6623f={""}>
                            {"README.md 中未找到元数据"}
                          </p>
                          <p
                            data-rafe6623f={""}
                            className={classes("text-sm mt-2")}
                          >
                            {
                              " 在 README.md 中添加 YAML frontmatter 以展示元数据。 "
                            }
                          </p>
                        </div>
                      )}
                    </div>
                  ) : null}
                  {_ctx.activeTab === "viewer" &&
                  _ctx.repoType === "dataset" ? (
                    <div className="dataset-full-viewer" data-rafe6623f={""}>
                      <DatasetViewerTab
                        data-rafe6623f={""}
                        namespace={_ctx.namespace}
                        name={_ctx.name}
                        branch={_ctx.currentBranch}
                        viewState={_ctx.datasetState?.viewer}
                        onRevisionChange={_ctx.changeDatasetRevision}
                      ></DatasetViewerTab>
                    </div>
                  ) : null}
                  {["files", "commits"].includes(_ctx.activeTab) && (
                    <RepositoryVersions
                      type={_ctx.repoType}
                      key={JSON.stringify([
                        _ctx.currentBranch,
                        _ctx.props.currentPath,
                        _ctx.activeTab,
                      ])}
                      namespace={_ctx.namespace}
                      name={_ctx.name}
                      branch={_ctx.currentBranch}
                      path={_ctx.props.currentPath}
                      history={_ctx.activeTab === "commits"}
                      external={_ctx.isExternalRepo}
                      isOwner={_ctx.isOwner}
                      state={_ctx.props.versionState}
                      files={_ctx.fileTree}
                      filesLoading={_ctx.filesLoading}
                      filesError={_ctx.filesError}
                      hasMoreFiles={Boolean(_ctx.nextFilePage)}
                      onMoreFiles={_ctx.loadMoreRepositoryFiles}
                      commits={_ctx.commits}
                      commitsLoading={_ctx.commitsLoading}
                      commitsError={_ctx.commitsError}
                      hasMore={_ctx.commitsHasMore}
                      onBranch={_ctx.changeDatasetRevision}
                      onRefresh={
                        _ctx.datasetDetail
                          ? () => _ctx.loadDatasetView(true)
                          : () => {
                              if (_ctx.activeTab === "files") _ctx.loadFileTree({force:true});
                              if (!_ctx.isExternalRepo) _ctx.loadCommits(true);
                            }
                      }
                      folderHref={_ctx.folderHref}
                      onFile={_ctx.handleFileClick}
                      downloadHref={_ctx.downloadFileUrl}
                      commitHref={
                        _ctx.isExternalRepo ? undefined : _ctx.commitUrl
                      }
                      onMore={_ctx.loadMoreCommits}
                      onUpload={_ctx.navigateToUpload}
                      onDelete={_ctx.confirmDeleteFolder}
                      deleting={_ctx.deletingFolder}
                      formatSize={_ctx.formatSize}
                    />
                  )}
                </DatasetReadingSurface>
                {(_ctx.activeTab === "card" || (_ctx.activeTab === "metadata" && _ctx.repoType === "space")) && (
                  <RepositorySidebar
                    type={_ctx.repoType}
                    external={_ctx.isExternalRepo}
                    hasSafetensors={_ctx.hasSafetensors}
                    onRevision={_ctx.changeDatasetRevision}
                    namespace={_ctx.namespace}
                    namespaceLink={_ctx.namespaceLink}
                    name={_ctx.name}
                    revision={_ctx.currentBranch}
                    info={_ctx.repoInfo}
                    metadata={_ctx.repositoryMetadata}
                    facts={_ctx.previewFacts}
                    readmeContent={_ctx.readmeContent}
                    tab={_ctx.activeTab}
                    onTab={_ctx.navigateToTab}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
});
