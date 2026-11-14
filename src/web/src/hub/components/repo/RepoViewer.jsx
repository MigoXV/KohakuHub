import { DesignIcon } from "@shared/DesignIcon";
import "./RepoViewer.css";
import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  display,
  each,
  withEvent,
} from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const {
  ElBreadcrumb,
  ElBreadcrumbItem,
  ElIcon,
  ElButton,
  ElTag,
  ElSelect,
  ElOption,
  ElInput,
  ElProgress,
  ElDialog,
} = UI;
import { ElMessage, ElMessageBox } from "@shared/ui";
import axios from "axios";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useAuthStore } from "@/stores/auth";
import { copyToClipboard } from "@/utils/clipboard";
import { parseYAMLFrontmatter, normalizeMetadata } from "@/utils/yaml-parser";
import { parseTags } from "@/utils/tag-parser";
import { likesAPI, repoAPI } from "@/utils/api";
import MarkdownViewer from "@/components/common/MarkdownViewer.jsx";
import MetadataHeader from "@/components/repo/metadata/MetadataHeader.jsx";
import DetailedMetadataPanel from "@/components/repo/metadata/DetailedMetadataPanel.jsx";
import ReferencedDatasetsCard from "@/components/repo/metadata/ReferencedDatasetsCard.jsx";
import SidebarRelationshipsCard from "@/components/repo/metadata/SidebarRelationshipsCard.jsx";
import DatasetViewerTab from "@/components/repo/DatasetViewerTab.jsx";
export default view(function Page_RepoViewer({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  dayjs.extend(relativeTime);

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
  const readmeContent = cell("");
  const readmeLoading = cell(true);
  const readmeMetadata = cell({});
  const showCloneDialog = cell(false);
  const fileSearchQuery = cell("");
  const isLiked = cell(false);
  const likesCount = cell(0);
  const likingInProgress = cell(false);
  const deletingFolder = cell(false);
  const baseUrl = window.location.origin;

  // Computed
  const activeTab = derived(() => props.tab);
  const repoTypeLabel = derived(() => {
    const labels = {
      model: "模型",
      dataset: "数据集",
      space: "应用空间",
    };
    return labels[props.repoType] || "Models";
  });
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
  const cloneUrl = derived(() => {
    return `${baseUrl}/${repoInfo.value?.id}.git`;
  });
  const gitCloneUrl = derived(() => {
    return `${baseUrl}/${props.namespace}/${props.name}.git`;
  });
  const pathSegments = derived(() => {
    return props.currentPath
      ? props.currentPath.split("/").filter(Boolean)
      : [];
  });
  const filteredFiles = derived(() => {
    // Backend now provides folder stats, so just filter
    if (!fileSearchQuery.value) return fileTree.value;
    const query = fileSearchQuery.value.toLowerCase();
    return fileTree.value.filter((file) =>
      getFileName(file.path).toLowerCase().includes(query),
    );
  });

  // Parse tags from repo info
  const parsedTags = derived(() => {
    return parseTags(repoInfo.value?.tags || []);
  });
  const referencedDatasets = derived(() => {
    return parsedTags.value.datasets;
  });
  const cleanTags = derived(() => {
    return parsedTags.value.cleanTags;
  });
  const showTagsCard = derived(() => {
    return cleanTags.value.length > 0;
  });
  const showReferencedDatasetsCard = derived(() => {
    return referencedDatasets.value.length > 0;
  });

  // Metadata visibility
  const hasMetadataHeader = derived(() => {
    return (
      readmeMetadata.value.license ||
      readmeMetadata.value.language ||
      readmeMetadata.value.library_name ||
      readmeMetadata.value.pipeline_tag ||
      readmeMetadata.value.task_categories ||
      readmeMetadata.value.size_categories
    );
  });
  const hasDetailedMetadata = derived(() => {
    return Object.keys(readmeMetadata.value).length > 0;
  });

  // Check if repo is from external source
  const isExternalRepo = derived(() => {
    return repoInfo.value?._source && repoInfo.value._source !== "local";
  });
  const externalSourceName = derived(() => {
    return repoInfo.value?._source || "external source";
  });

  // Methods
  function getIconClass(type) {
    const icons = {
      model: "i-carbon-model text-accent",
      dataset: "i-carbon-data-table text-accent",
      space: "i-carbon-application text-accent",
    };
    return icons[type] || icons.model;
  }
  function openExternalRepo() {
    if (!repoInfo.value?._source_url) return;

    // Check if source is HuggingFace
    const isHF =
      repoInfo.value._source &&
      (repoInfo.value._source.toLowerCase().includes("huggingface") ||
        repoInfo.value._source_url.includes("huggingface.co"));
    let url;
    if (isHF) {
      // HuggingFace URLs: models have no prefix, datasets and spaces have prefix
      if (props.repoType === "model") {
        url = `${repoInfo.value._source_url}/${props.namespace}/${props.name}`;
      } else {
        url = `${repoInfo.value._source_url}/${props.repoType}s/${props.namespace}/${props.name}`;
      }
    } else {
      // KohakuHub and other sources: always use type prefix
      url = `${repoInfo.value._source_url}/${props.repoType}s/${props.namespace}/${props.name}`;
    }
    window.open(url, "_blank");
  }
  function formatDate(date) {
    return date ? dayjs(date).fromNow() : "Unknown";
  }
  function formatSize(bytes) {
    if (!bytes || bytes === 0) return "-";
    if (bytes < 1000) return bytes + " B";
    if (bytes < 1000 * 1000) return (bytes / 1000).toFixed(1) + " KB";
    if (bytes < 1000 * 1000 * 1000)
      return (bytes / (1000 * 1000)).toFixed(1) + " MB";
    return (bytes / (1000 * 1000 * 1000)).toFixed(1) + " GB";
  }
  function formatLastModified(dateString) {
    if (!dateString) return "-";
    try {
      return dayjs(dateString).fromNow();
    } catch {
      return "-";
    }
  }
  function getFileName(path) {
    const parts = path.split("/");
    return parts[parts.length - 1] || path;
  }
  function navigateToTab(tab) {
    switch (tab) {
      case "files":
        router.push(
          `/${props.repoType}s/${props.namespace}/${props.name}/tree/${currentBranch.value}`,
        );
        break;
      case "commits":
        router.push(
          `/${props.repoType}s/${props.namespace}/${props.name}/commits/${currentBranch.value}`,
        );
        break;
      case "metadata":
        router.push({
          path: `/${props.repoType}s/${props.namespace}/${props.name}`,
          query: {
            tab: "metadata",
          },
        });
        break;
      case "viewer":
        router.push({
          path: `/${props.repoType}s/${props.namespace}/${props.name}`,
          query: {
            tab: "viewer",
          },
        });
        break;
      default:
        router.push(`/${props.repoType}s/${props.namespace}/${props.name}`);
    }
  }
  function navigateToSettings() {
    router.push(
      `/${props.repoType}s/${props.namespace}/${props.name}/settings`,
    );
  }
  function navigateToUpload() {
    router.push(
      `/${props.repoType}s/${props.namespace}/${props.name}/upload/${currentBranch.value}`,
    );
  }
  function viewCommit(commitId) {
    router.push(
      `/${props.repoType}s/${props.namespace}/${props.name}/commit/${commitId}`,
    );
  }
  function handleBranchChange() {
    if (activeTab.value === "files") {
      router.push(
        `/${props.repoType}s/${props.namespace}/${props.name}/tree/${currentBranch.value}`,
      );
    }
  }
  async function checkIfNamespaceIsOrg() {
    try {
      // Check namespace type (works with fallback sources)
      const { data } = await axios.get(`/api/users/${props.namespace}/type`, {
        params: {
          fallback: true,
        },
      });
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
      likesCount.value = data.likes || 0;

      // Check if namespace is an org (for correct linking)
      checkIfNamespaceIsOrg();

      // Check if current user has liked (only if authenticated)
      if (authStore.isAuthenticated) {
        try {
          const { data: likeData } = await likesAPI.checkLiked(
            props.repoType,
            props.namespace,
            props.name,
          );
          isLiked.value = likeData.liked;
        } catch (err) {
          console.error("Failed to check liked status:", err);
        }
      }
    } catch (err) {
      error.value = err.response?.data?.detail || "Failed to load repository";
      console.error("Failed to load repo info:", err);
    } finally {
      loading.value = false;
    }
  }
  async function toggleLike() {
    if (!authStore.isAuthenticated) {
      ElMessage.warning("Please login to like repositories");
      return;
    }
    if (likingInProgress.value) return;
    likingInProgress.value = true;
    try {
      if (isLiked.value) {
        // Unlike
        const { data } = await likesAPI.unlike(
          props.repoType,
          props.namespace,
          props.name,
        );
        isLiked.value = false;
        likesCount.value = data.likes_count;
        ElMessage.success("Repository unliked");
      } else {
        // Like
        const { data } = await likesAPI.like(
          props.repoType,
          props.namespace,
          props.name,
        );
        isLiked.value = true;
        likesCount.value = data.likes_count;
        ElMessage.success("Repository liked");
      }
    } catch (err) {
      console.error("Failed to toggle like:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to update like status";
      ElMessage.error(errorMsg);
    } finally {
      likingInProgress.value = false;
    }
  }
  async function loadFileTree() {
    filesLoading.value = true;
    try {
      const { data } = await repoAPI.listTree(
        props.repoType,
        props.namespace,
        props.name,
        currentBranch.value,
        props.currentPath ? `/${props.currentPath}` : "",
        {
          recursive: false,
        },
      );
      fileTree.value = data.sort((a, b) => {
        if (a.type === "directory" && b.type !== "directory") return -1;
        if (a.type !== "directory" && b.type === "directory") return 1;
        return a.path.localeCompare(b.path);
      });
    } catch (err) {
      console.error("Failed to load file tree:", err);
      fileTree.value = [];
    } finally {
      filesLoading.value = false;
    }
  }
  async function loadReadme() {
    readmeLoading.value = true;
    try {
      const readmeFile = fileTree.value.find(
        (f) => f.type === "file" && f.path.toLowerCase().endsWith("readme.md"),
      );
      if (!readmeFile) {
        readmeContent.value = "";
        readmeMetadata.value = {};
        return;
      }
      const downloadUrl = `/${props.repoType}s/${props.namespace}/${props.name}/resolve/${currentBranch.value}/${readmeFile.path}`;
      const response = await fetch(downloadUrl);
      if (response.ok) {
        const rawContent = await response.text();

        // Parse YAML frontmatter
        const { metadata, content } = parseYAMLFrontmatter(rawContent);
        readmeMetadata.value = normalizeMetadata(metadata);
        readmeContent.value = content ? content : " "; // Content without frontmatter for display, single space if remainder empty
      }
    } catch (err) {
      console.error("Failed to load README:", err);
      readmeContent.value = "";
      readmeMetadata.value = {};
    } finally {
      readmeLoading.value = false;
    }
  }
  async function loadCommits() {
    commitsLoading.value = true;
    try {
      const { data } = await repoAPI.listCommits(
        props.repoType,
        props.namespace,
        props.name,
        currentBranch.value,
        {
          limit: 20,
        },
      );
      commits.value = data.commits || [];
      commitsHasMore.value = data.hasMore || false;
      commitsNextCursor.value = data.nextCursor || null;
    } catch (err) {
      console.error("Failed to load commits:", err);
      commits.value = [];
    } finally {
      commitsLoading.value = false;
    }
  }
  async function loadMoreCommits() {
    if (!commitsHasMore.value || commitsLoading.value) return;
    commitsLoading.value = true;
    try {
      const { data } = await repoAPI.listCommits(
        props.repoType,
        props.namespace,
        props.name,
        currentBranch.value,
        {
          limit: 20,
          after: commitsNextCursor.value,
        },
      );
      commits.value.push(...(data.commits || []));
      commitsHasMore.value = data.hasMore || false;
      commitsNextCursor.value = data.nextCursor || null;
    } catch (err) {
      console.error("Failed to load more commits:", err);
    } finally {
      commitsLoading.value = false;
    }
  }
  function handleFileClick(file) {
    if (file.type === "directory") {
      // Navigate to folder using tree route
      const newPath = props.currentPath
        ? `${props.currentPath}/${file.path}`
        : file.path;
      router.push(
        `/${props.repoType}s/${props.namespace}/${props.name}/tree/${currentBranch.value}/${newPath}`,
      );
    } else {
      // Navigate to file viewer using blob route
      const fullPath = props.currentPath
        ? `${props.currentPath}/${file.path}`
        : file.path;
      router.push(
        `/${props.repoType}s/${props.namespace}/${props.name}/blob/${currentBranch.value}/${fullPath}`,
      );
    }
  }
  function downloadRepo() {
    ElMessage.info("Download functionality coming soon");
  }
  function formatCommitDate(timestamp) {
    if (!timestamp) return "Unknown";
    return dayjs.unix(timestamp).fromNow();
  }
  function getProgressColor(percentage) {
    if (percentage >= 90) return "#f56c6c"; // Red
    if (percentage >= 75) return "#e6a23c"; // Orange
    return "#67c23a"; // Green
  }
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
      ElMessage.success("README.md created successfully");

      // Reload file tree and README
      await loadFileTree();
      await loadReadme();
    } catch (err) {
      console.error("Failed to create README:", err);
      console.error("Error response:", err.response);
      console.error("Error data:", err.response?.data);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to create README.md";
      ElMessage.error(errorMsg);
    }
  }
  async function copyCloneUrl() {
    const success = await copyToClipboard(cloneUrl.value);
    if (success) {
      ElMessage.success("Clone URL copied to clipboard");
    } else {
      ElMessage.error("Failed to copy");
    }
  }
  async function copyGitCloneUrl() {
    const success = await copyToClipboard(gitCloneUrl.value);
    if (success) {
      ElMessage.success("Git clone URL copied to clipboard");
    } else {
      ElMessage.error("Failed to copy");
    }
  }
  async function copyRepoId() {
    const repoId = `${props.namespace}/${props.name}`;
    const success = await copyToClipboard(repoId);
    if (success) {
      ElMessage.success("Repository ID copied to clipboard");
    } else {
      ElMessage.error("Failed to copy");
    }
  }
  async function confirmDeleteFolder() {
    const folderName = pathSegments.value[pathSegments.value.length - 1];
    try {
      await ElMessageBox.confirm(
        `Are you sure you want to delete the folder "${folderName}" and all its contents? This action cannot be undone.`,
        "删除文件夹",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
          confirmButtonClass: "el-button--danger",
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
      ElMessage.success(`Folder "${folderName}" deleted successfully`);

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
        err.response?.data?.detail?.error || "Failed to delete folder";
      ElMessage.error(errorMsg);
    } finally {
      deletingFolder.value = false;
    }
  }

  // Watchers
  __life.observe(
    () => props.currentPath,
    () => {
      if (activeTab.value === "files") {
        loadFileTree();
      }
    },
  );
  __life.observe(
    () => props.branch,
    (newBranch) => {
      currentBranch.value = newBranch;
      if (activeTab.value === "files") {
        loadFileTree();
      }
    },
  );
  __life.observe(
    () => props.tab,
    async (newTab) => {
      if (newTab === "files" && fileTree.value.length === 0) {
        await loadFileTree();
      } else if (newTab === "card" && !readmeContent.value) {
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
      if (activeTab.value === "card" && !readmeContent.value) {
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
    if (activeTab.value === "files") {
      await loadFileTree();
    } else if (activeTab.value === "card") {
      await loadFileTree();
      await loadReadme();
    } else if (activeTab.value === "viewer") {
      await loadFileTree();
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
      get readmeMetadata() {
        return readmeMetadata;
      },
      get showCloneDialog() {
        return showCloneDialog;
      },
      get fileSearchQuery() {
        return fileSearchQuery;
      },
      get isLiked() {
        return isLiked;
      },
      get likesCount() {
        return likesCount;
      },
      get likingInProgress() {
        return likingInProgress;
      },
      get deletingFolder() {
        return deletingFolder;
      },
      get baseUrl() {
        return baseUrl;
      },
      get activeTab() {
        return activeTab;
      },
      get repoTypeLabel() {
        return repoTypeLabel;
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
      get cloneUrl() {
        return cloneUrl;
      },
      get gitCloneUrl() {
        return gitCloneUrl;
      },
      get pathSegments() {
        return pathSegments;
      },
      get filteredFiles() {
        return filteredFiles;
      },
      get parsedTags() {
        return parsedTags;
      },
      get referencedDatasets() {
        return referencedDatasets;
      },
      get cleanTags() {
        return cleanTags;
      },
      get showTagsCard() {
        return showTagsCard;
      },
      get showReferencedDatasetsCard() {
        return showReferencedDatasetsCard;
      },
      get hasMetadataHeader() {
        return hasMetadataHeader;
      },
      get hasDetailedMetadata() {
        return hasDetailedMetadata;
      },
      get isExternalRepo() {
        return isExternalRepo;
      },
      get externalSourceName() {
        return externalSourceName;
      },
      get getIconClass() {
        return getIconClass;
      },
      get openExternalRepo() {
        return openExternalRepo;
      },
      get formatDate() {
        return formatDate;
      },
      get formatSize() {
        return formatSize;
      },
      get formatLastModified() {
        return formatLastModified;
      },
      get getFileName() {
        return getFileName;
      },
      get navigateToTab() {
        return navigateToTab;
      },
      get navigateToSettings() {
        return navigateToSettings;
      },
      get navigateToUpload() {
        return navigateToUpload;
      },
      get viewCommit() {
        return viewCommit;
      },
      get handleBranchChange() {
        return handleBranchChange;
      },
      get checkIfNamespaceIsOrg() {
        return checkIfNamespaceIsOrg;
      },
      get loadRepoInfo() {
        return loadRepoInfo;
      },
      get toggleLike() {
        return toggleLike;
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
      get downloadRepo() {
        return downloadRepo;
      },
      get formatCommitDate() {
        return formatCommitDate;
      },
      get getProgressColor() {
        return getProgressColor;
      },
      get createReadme() {
        return createReadme;
      },
      get copyCloneUrl() {
        return copyCloneUrl;
      },
      get copyGitCloneUrl() {
        return copyGitCloneUrl;
      },
      get copyRepoId() {
        return copyRepoId;
      },
      get confirmDeleteFolder() {
        return confirmDeleteFolder;
      },
      get deleteFolder() {
        return deleteFolder;
      },
      get ElMessage() {
        return ElMessage;
      },
      get ElMessageBox() {
        return ElMessageBox;
      },
      get axios() {
        return axios;
      },
      get dayjs() {
        return dayjs;
      },
      get relativeTime() {
        return relativeTime;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get copyToClipboard() {
        return copyToClipboard;
      },
      get parseYAMLFrontmatter() {
        return parseYAMLFrontmatter;
      },
      get normalizeMetadata() {
        return normalizeMetadata;
      },
      get parseTags() {
        return parseTags;
      },
      get likesAPI() {
        return likesAPI;
      },
      get repoAPI() {
        return repoAPI;
      },
      get MarkdownViewer() {
        return MarkdownViewer;
      },
      get MetadataHeader() {
        return MetadataHeader;
      },
      get DetailedMetadataPanel() {
        return DetailedMetadataPanel;
      },
      get ReferencedDatasetsCard() {
        return ReferencedDatasetsCard;
      },
      get SidebarRelationshipsCard() {
        return SidebarRelationshipsCard;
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
      <div data-rafe6623f={""} className={classes("container-main repo-page")}>
        <nav className="repo-location" aria-label="仓库位置">
          <RouterLink to={"/" + _ctx.repoType + "s"}>
            {_ctx.repoTypeLabel}
          </RouterLink>
          <span>/</span>
          <RouterLink to={_ctx.namespaceLink}>{_ctx.namespace}</RouterLink>
          <button
            onClick={_ctx.copyRepoId}
            aria-label="复制仓库 ID"
            className="repo-copy-id"
          >
            <span className="i-carbon-copy" />
          </button>
        </nav>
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
            <ElButton
              data-rafe6623f={""}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
            >
              {"返回"}
            </ElButton>
          </div>
        ) : (
          <div className="repo-workspace">
            <div className="repo-identity">
              <div>
                <div className="repo-name-line">
                  <h1>{_ctx.name}</h1>
                  <span className="repo-visibility-label">
                    {_ctx.repoInfo?.private ? "私有" : "公开"}
                  </span>
                  {_ctx.isExternalRepo && (
                    <ElTag>{_ctx.repoInfo._source}</ElTag>
                  )}
                </div>
                <div className="repo-activity">
                  {_ctx.readmeMetadata?.pipeline_tag && (
                    <ElTag>
                      {{
                        "text-generation": "文本生成",
                        "feature-extraction": "特征提取",
                        "image-classification": "图像分类",
                      }[_ctx.readmeMetadata.pipeline_tag] ||
                        _ctx.readmeMetadata.pipeline_tag}
                    </ElTag>
                  )}
                  <span>
                    <DesignIcon name="download" />
                    {Number(
                      _ctx.repoInfo?.downloads || 0,
                    ).toLocaleString()}{" "}
                    次下载
                  </span>
                  <button
                    disabled={
                      _ctx.likingInProgress || !_ctx.authStore.isAuthenticated
                    }
                    onClick={_ctx.toggleLike}
                    className="repo-like"
                    aria-label={_ctx.isLiked ? "取消喜欢" : "喜欢仓库"}
                    aria-pressed={_ctx.isLiked}
                  >
                    <span
                      className={
                        _ctx.isLiked
                          ? "i-carbon-favorite-filled"
                          : "i-carbon-favorite"
                      }
                    />
                    {_ctx.likesCount}
                  </button>
                  <span>
                    {_ctx.repoInfo?.lastModified
                      ? _ctx.formatDate(_ctx.repoInfo.lastModified) + "更新"
                      : ""}
                  </span>
                </div>
              </div>
              <div className="repo-identity-actions">
                <ElButton
                  type="primary"
                  onClick={() => {
                    _ctx.showCloneDialog = true;
                  }}
                >
                  <DesignIcon name="clone" />
                  克隆
                </ElButton>
                <ElButton onClick={_ctx.downloadRepo}>
                  <span className="i-carbon-document-download" />
                  下载
                </ElButton>
                {_ctx.isOwner && (
                  <ElButton onClick={_ctx.navigateToSettings}>
                    <span className="i-carbon-settings" />
                    设置
                  </ElButton>
                )}
                {_ctx.isExternalRepo && _ctx.repoInfo._source_url && (
                  <ElButton onClick={_ctx.openExternalRepo}>查看来源</ElButton>
                )}
              </div>
            </div>
            <div className="repo-tabs">
              <div
                data-rafe6623f={""}
                className={classes(
                  "mb-6 -mx-4 sm:mx-0 px-4 sm:px-0 overflow-x-auto",
                )}
              >
                <div
                  data-rafe6623f={""}
                  className={classes(
                    "flex gap-1 border-b border-line dark:border-line min-w-max sm:min-w-0",
                  )}
                >
                  <button
                    data-rafe6623f={""}
                    className={classes([
                      "px-4 py-2 font-medium transition-colors",
                      _ctx.activeTab === "card"
                        ? "border-b-2 border-emphasis text-accent dark:text-accent"
                        : "text-muted dark:text-muted hover:text-ink dark:hover:text-ink",
                    ])}
                    onClick={(_$event) => {
                      _ctx.navigateToTab("card");
                    }}
                  >
                    {display(
                      _ctx.repoType === "模型"
                        ? "模型说明"
                        : _ctx.repoType === "数据集"
                          ? "数据集说明"
                          : "应用",
                    )}
                  </button>
                  <button
                    data-rafe6623f={""}
                    className={classes([
                      "px-4 py-2 font-medium transition-colors",
                      _ctx.activeTab === "files"
                        ? "border-b-2 border-emphasis text-accent dark:text-accent"
                        : "text-muted dark:text-muted hover:text-ink dark:hover:text-ink",
                    ])}
                    onClick={(_$event) => {
                      _ctx.navigateToTab("files");
                    }}
                  >
                    {" 文件 "}
                  </button>
                  <button
                    data-rafe6623f={""}
                    className={classes([
                      "px-4 py-2 font-medium transition-colors",
                      _ctx.activeTab === "commits"
                        ? "border-b-2 border-emphasis text-accent dark:text-accent"
                        : "text-muted dark:text-muted hover:text-ink dark:hover:text-ink",
                      _ctx.isExternalRepo
                        ? "opacity-50 cursor-not-allowed"
                        : "",
                    ])}
                    onClick={(_$event) => {
                      !_ctx.isExternalRepo && _ctx.navigateToTab("commits");
                    }}
                    disabled={_ctx.isExternalRepo}
                    title={
                      _ctx.isExternalRepo
                        ? `Commits not available for ${_ctx.externalSourceName} repos`
                        : ""
                    }
                  >
                    {" 提交 "}
                  </button>
                  <button
                    data-rafe6623f={""}
                    className={classes([
                      "px-4 py-2 font-medium transition-colors",
                      _ctx.activeTab === "metadata"
                        ? "border-b-2 border-emphasis text-accent dark:text-accent"
                        : "text-muted dark:text-muted hover:text-ink dark:hover:text-ink",
                    ])}
                    onClick={(_$event) => {
                      _ctx.navigateToTab("metadata");
                    }}
                  >
                    {" 元数据 "}
                  </button>
                  {_ctx.repoType === "数据集" ? (
                    <button
                      data-rafe6623f={""}
                      className={classes([
                        "px-4 py-2 font-medium transition-colors",
                        _ctx.activeTab === "viewer"
                          ? "border-b-2 border-emphasis text-accent dark:text-accent"
                          : "text-muted dark:text-muted hover:text-ink dark:hover:text-ink",
                      ])}
                      onClick={(_$event) => {
                        _ctx.navigateToTab("viewer");
                      }}
                    >
                      <div
                        data-rafe6623f={""}
                        className={classes(
                          "i-carbon-data-table inline-block mr-1",
                        )}
                      ></div>
                      {" 数据预览 "}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
            <div
              className={
                _ctx.activeTab === "viewer"
                  ? "repo-body repo-body-wide"
                  : "repo-body"
              }
            >
              <main className="repo-reading-surface">
                {_ctx.activeTab === "card" ? (
                  <div
                    data-rafe6623f={""}
                    className={classes("card overflow-hidden")}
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
                            <ElButton
                              data-rafe6623f={""}
                              className={classes("mt-4")}
                              type={"primary"}
                              onClick={_ctx.createReadme}
                            >
                              {" 创建 README.md "}
                            </ElButton>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
                {_ctx.activeTab === "元数据" ? (
                  <div data-rafe6623f={""}>
                    {_ctx.hasDetailedMetadata ? (
                      <DetailedMetadataPanel
                        data-rafe6623f={""}
                        metadata={_ctx.readmeMetadata}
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
                        <p data-rafe6623f={""}>{"README.md 中未找到元数据"}</p>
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
                {_ctx.activeTab === "数据预览" && _ctx.repoType === "数据集" ? (
                  <div data-rafe6623f={""}>
                    <DatasetViewerTab
                      data-rafe6623f={""}
                      repoType={_ctx.repoType}
                      namespace={_ctx.namespace}
                      name={_ctx.name}
                      branch={_ctx.currentBranch}
                      files={_ctx.fileTree}
                    ></DatasetViewerTab>
                  </div>
                ) : null}
                {_ctx.activeTab === "文件" ? (
                  <div data-rafe6623f={""} className={classes("card")}>
                    <div
                      data-rafe6623f={""}
                      className={classes(
                        "mb-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3",
                      )}
                    >
                      <div
                        data-rafe6623f={""}
                        className={classes("flex items-center gap-2")}
                      >
                        <ElSelect
                          data-rafe6623f={""}
                          modelValue={_ctx.currentBranch ?? undefined}
                          onUpdateModelValue={($event) => {
                            _ctx.currentBranch = $event;
                          }}
                          size={"small"}
                          className={classes("w-full sm:w-37")}
                          onChange={_ctx.handleBranchChange}
                        >
                          <ElOption
                            data-rafe6623f={""}
                            label={"main"}
                            value={"main"}
                          ></ElOption>
                        </ElSelect>
                        <span
                          data-rafe6623f={""}
                          className={classes(
                            "text-sm text-muted dark:text-muted whitespace-nowrap",
                          )}
                        >
                          {display(_ctx.fileTree.length)}

                          {display(
                            _ctx.fileTree.length === 1 ? "文件" : "文件",
                          )}
                        </span>
                      </div>
                      <div
                        data-rafe6623f={""}
                        className={classes(
                          "flex flex-col sm:flex-row items-stretch sm:items-center gap-2",
                        )}
                      >
                        {_ctx.isOwner ? (
                          <ElButton
                            data-rafe6623f={""}
                            size={"small"}
                            type={"primary"}
                            onClick={_ctx.navigateToUpload}
                            className={classes("w-full sm:w-auto")}
                          >
                            <div
                              data-rafe6623f={""}
                              className={classes(
                                "i-carbon-cloud-upload inline-block mr-1",
                              )}
                            ></div>
                            {" 上传文件 "}
                          </ElButton>
                        ) : null}
                        <ElInput
                          data-rafe6623f={""}
                          modelValue={_ctx.fileSearchQuery ?? undefined}
                          onUpdateModelValue={($event) => {
                            _ctx.fileSearchQuery = $event;
                          }}
                          placeholder={"Search files..."}
                          size={"small"}
                          className={classes("w-full sm:w-50")}
                          clearable={true}
                          slots={{
                            prefix: (__slot) => (
                              <>
                                <div
                                  data-rafe6623f={""}
                                  className={classes("i-carbon-search")}
                                ></div>
                              </>
                            ),
                          }}
                        ></ElInput>
                      </div>
                    </div>
                    {_ctx.currentPath ? (
                      <div data-rafe6623f={""} className={classes("mb-3")}>
                        <div
                          data-rafe6623f={""}
                          className={classes(
                            "flex items-center justify-between",
                          )}
                        >
                          <ElBreadcrumb
                            data-rafe6623f={""}
                            separator={"/"}
                            className={classes(
                              "text-sm text-ink dark:text-muted",
                            )}
                          >
                            <ElBreadcrumbItem data-rafe6623f={""}>
                              <RouterLink
                                data-rafe6623f={""}
                                to={`/${_ctx.repoType}s/${_ctx.namespace}/${_ctx.name}/tree/${_ctx.currentBranch}`}
                                className={classes(
                                  "text-accent dark:text-accent hover:underline",
                                )}
                              >
                                {" 根目录 "}
                              </RouterLink>
                            </ElBreadcrumbItem>
                            <>
                              {each(
                                _ctx.pathSegments,
                                (segment, idx) => (
                                  <ElBreadcrumbItem
                                    data-rafe6623f={""}
                                    key={idx}
                                  >
                                    <RouterLink
                                      data-rafe6623f={""}
                                      to={`/${_ctx.repoType}s/${_ctx.namespace}/${_ctx.name}/tree/${_ctx.currentBranch}/${_ctx.pathSegments.slice(0, idx + 1).join("/")}`}
                                      className={classes(
                                        "text-accent dark:text-accent hover:underline",
                                      )}
                                    >
                                      {display(segment)}
                                    </RouterLink>
                                  </ElBreadcrumbItem>
                                ),
                                undefined,
                              )}
                            </>
                          </ElBreadcrumb>
                          {_ctx.isOwner ? (
                            <ElButton
                              data-rafe6623f={""}
                              onClick={_ctx.confirmDeleteFolder}
                              type={"danger"}
                              size={"small"}
                              loading={_ctx.deletingFolder}
                            >
                              <div
                                data-rafe6623f={""}
                                className={classes(
                                  "i-carbon-trash-can inline-block mr-1",
                                )}
                              ></div>
                              {" 删除文件夹 "}
                            </ElButton>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    <div
                      data-rafe6623f={""}
                      className={classes(
                        "divide-y divide-line dark:divide-line",
                      )}
                    >
                      {_ctx.filesLoading ? (
                        <div
                          data-rafe6623f={""}
                          className={classes("py-12 text-center")}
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
                            {" Loading files... "}
                          </p>
                        </div>
                      ) : (
                        <>
                          <div
                            data-rafe6623f={""}
                            className={classes(
                              "hidden md:grid md:grid-cols-[auto_1fr_120px_150px] gap-3 py-2 px-2 text-sm font-medium text-muted dark:text-muted border-b",
                            )}
                          >
                            <div data-rafe6623f={""}></div>
                            <div data-rafe6623f={""}>{"名称"}</div>
                            <div
                              data-rafe6623f={""}
                              className={classes("text-right")}
                            >
                              {"大小"}
                            </div>
                            <div
                              data-rafe6623f={""}
                              className={classes("text-right")}
                            >
                              {"最后修改"}
                            </div>
                          </div>
                          <>
                            {each(
                              _ctx.filteredFiles,
                              (file, ___index) => (
                                <div
                                  data-rafe6623f={""}
                                  key={file.path}
                                  className={classes(
                                    "py-3 grid grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1fr_120px_150px] gap-3 items-center hover:bg-page dark:hover:bg-page px-2 cursor-pointer transition-colors",
                                  )}
                                  onClick={(_$event) => {
                                    _ctx.handleFileClick(file);
                                  }}
                                >
                                  <div
                                    data-rafe6623f={""}
                                    className={classes("text-xl flex-shrink-0")}
                                  ></div>
                                  <div
                                    data-rafe6623f={""}
                                    className={classes("min-w-0")}
                                  >
                                    <div
                                      data-rafe6623f={""}
                                      className={classes(
                                        "font-medium truncate",
                                      )}
                                    >
                                      {display(_ctx.getFileName(file.path))}
                                    </div>
                                  </div>
                                  <div
                                    data-rafe6623f={""}
                                    className={classes(
                                      "text-sm text-muted dark:text-muted text-right",
                                    )}
                                  >
                                    {display(_ctx.formatSize(file.size))}
                                  </div>
                                  <div
                                    data-rafe6623f={""}
                                    className={classes(
                                      "hidden md:block text-sm text-muted dark:text-muted text-right",
                                    )}
                                  >
                                    {display(
                                      _ctx.formatLastModified(
                                        file.lastModified,
                                      ),
                                    )}
                                  </div>
                                </div>
                              ),
                              undefined,
                            )}
                          </>
                          {_ctx.filteredFiles.length === 0 ? (
                            <div
                              data-rafe6623f={""}
                              className={classes(
                                "py-12 text-center text-muted dark:text-muted",
                              )}
                            >
                              <div
                                data-rafe6623f={""}
                                className={classes(
                                  "i-carbon-document-blank text-6xl mb-4 inline-block",
                                )}
                              ></div>
                              <p data-rafe6623f={""}>{"No files found"}</p>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                ) : null}
                {_ctx.activeTab === "提交" ? (
                  <div data-rafe6623f={""}>
                    {_ctx.isExternalRepo ? (
                      <div
                        data-rafe6623f={""}
                        className={classes("card text-center py-12")}
                      >
                        <div
                          data-rafe6623f={""}
                          className={classes(
                            "i-carbon-warning text-6xl text-accent dark:text-accent mb-4 inline-block",
                          )}
                        ></div>
                        <h3
                          data-rafe6623f={""}
                          className={classes(
                            "text-xl font-semibold text-ink dark:text-white mb-2",
                          )}
                        >
                          {" Commits Not Available "}
                        </h3>
                        <p
                          data-rafe6623f={""}
                          className={classes("text-muted dark:text-muted mb-4")}
                        >
                          {" This repository is from "}
                          {display(_ctx.externalSourceName)}
                          {
                            ". Commit history is not available for external repositories. "
                          }
                        </p>
                        <p
                          data-rafe6623f={""}
                          className={classes(
                            "text-sm text-muted dark:text-muted",
                          )}
                        >
                          {" Visit the source repository to view commits. "}
                        </p>
                      </div>
                    ) : (
                      <div data-rafe6623f={""} className={classes("card")}>
                        <h2
                          data-rafe6623f={""}
                          className={classes("text-xl font-semibold mb-4")}
                        >
                          {"提交历史"}
                        </h2>
                        {_ctx.commitsLoading && _ctx.commits.length === 0 ? (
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
                                className={classes("i-carbon-renew")}
                              ></div>
                            </ElIcon>
                            <p
                              data-rafe6623f={""}
                              className={classes(
                                "mt-4 text-muted dark:text-muted",
                              )}
                            >
                              {" Loading commits... "}
                            </p>
                          </div>
                        ) : _ctx.commits.length > 0 ? (
                          <div
                            data-rafe6623f={""}
                            className={classes("space-y-3")}
                          >
                            <>
                              {each(
                                _ctx.commits,
                                (commit, ___index) => (
                                  <div
                                    data-rafe6623f={""}
                                    key={commit.id}
                                    className={classes(
                                      "border border-line dark:border-line rounded-lg p-4 hover:bg-page dark:hover:bg-page transition-colors cursor-pointer",
                                    )}
                                    onClick={(_$event) => {
                                      _ctx.viewCommit(commit.id);
                                    }}
                                  >
                                    <div
                                      data-rafe6623f={""}
                                      className={classes(
                                        "flex items-start gap-3",
                                      )}
                                    >
                                      <div
                                        data-rafe6623f={""}
                                        className={classes(
                                          "i-carbon-commit text-2xl text-accent flex-shrink-0 mt-1",
                                        )}
                                      ></div>
                                      <div
                                        data-rafe6623f={""}
                                        className={classes("flex-1 min-w-0")}
                                      >
                                        <div
                                          data-rafe6623f={""}
                                          className={classes(
                                            "font-medium text-sm mb-1 hover:text-accent dark:hover:text-accent transition-colors",
                                          )}
                                        >
                                          {display(commit.title)}
                                        </div>
                                        <div
                                          data-rafe6623f={""}
                                          className={classes(
                                            "flex items-center gap-3 text-xs text-muted dark:text-muted",
                                          )}
                                        >
                                          <div
                                            data-rafe6623f={""}
                                            className={classes(
                                              "flex items-center gap-1",
                                            )}
                                          >
                                            <div
                                              data-rafe6623f={""}
                                              className={classes(
                                                "i-carbon-user-avatar",
                                              )}
                                            ></div>
                                            <RouterLink
                                              data-rafe6623f={""}
                                              to={`/${commit.author}`}
                                              className={classes(
                                                "text-accent dark:text-accent hover:underline",
                                              )}
                                              onClick={withEvent(
                                                (_$event) => {},
                                                ["stop"],
                                              )}
                                            >
                                              {display(commit.author)}
                                            </RouterLink>
                                          </div>
                                          <div
                                            data-rafe6623f={""}
                                            className={classes(
                                              "flex items-center gap-1",
                                            )}
                                          >
                                            <div
                                              data-rafe6623f={""}
                                              className={classes(
                                                "i-carbon-calendar",
                                              )}
                                            ></div>
                                            <span data-rafe6623f={""}>
                                              {display(
                                                _ctx.formatCommitDate(
                                                  commit.date,
                                                ),
                                              )}
                                            </span>
                                          </div>
                                          <div
                                            data-rafe6623f={""}
                                            className={classes(
                                              "font-mono text-xs",
                                            )}
                                          >
                                            {display(commit.id.slice(0, 7))}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ),
                                undefined,
                              )}
                            </>
                            {_ctx.commitsHasMore ? (
                              <div
                                data-rafe6623f={""}
                                className={classes("text-center pt-4")}
                              >
                                <ElButton
                                  data-rafe6623f={""}
                                  onClick={_ctx.loadMoreCommits}
                                  loading={_ctx.commitsLoading}
                                  plain={true}
                                >
                                  {" 加载更多提交 "}
                                </ElButton>
                              </div>
                            ) : null}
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
                                "i-carbon-branch text-6xl mb-4 inline-block",
                              )}
                            ></div>
                            <p data-rafe6623f={""}>{"暂无提交"}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}
              </main>
              {_ctx.activeTab !== "数据预览" ? (
                <aside
                  data-rafe6623f={""}
                  className={classes(
                    "space-y-4 lg:sticky lg:top-20 lg:self-start",
                  )}
                >
                  <SidebarRelationshipsCard
                    data-rafe6623f={""}
                    namespace={_ctx.namespace}
                    namespaceLink={_ctx.namespaceLink}
                    metadata={_ctx.readmeMetadata}
                    repoType={_ctx.repoType}
                  ></SidebarRelationshipsCard>
                  <div data-rafe6623f={""} className={classes("card")}>
                    <h3
                      data-rafe6623f={""}
                      className={classes("font-semibold mb-3")}
                    >
                      {"信息"}
                    </h3>
                    <div
                      data-rafe6623f={""}
                      className={classes("space-y-2 text-sm")}
                    >
                      <div data-rafe6623f={""}>
                        <span
                          data-rafe6623f={""}
                          className={classes("text-muted dark:text-muted")}
                        >
                          {"类型："}
                        </span>
                        <span
                          data-rafe6623f={""}
                          className={classes("ml-2 font-medium")}
                        >
                          {display(_ctx.repoTypeLabel)}
                        </span>
                      </div>
                      <div data-rafe6623f={""}>
                        <span
                          data-rafe6623f={""}
                          className={classes("text-muted dark:text-muted")}
                        >
                          {"创建时间："}
                        </span>
                        <span data-rafe6623f={""} className={classes("ml-2")}>
                          {display(_ctx.formatDate(_ctx.repoInfo?.createdAt))}
                        </span>
                      </div>
                      {_ctx.repoInfo?.lastModified ? (
                        <div data-rafe6623f={""}>
                          <span
                            data-rafe6623f={""}
                            className={classes("text-muted dark:text-muted")}
                          >
                            {"更新时间："}
                          </span>
                          <span data-rafe6623f={""} className={classes("ml-2")}>
                            {display(
                              _ctx.formatDate(_ctx.repoInfo?.lastModified),
                            )}
                          </span>
                        </div>
                      ) : null}
                      {_ctx.repoInfo?.sha ? (
                        <div data-rafe6623f={""}>
                          <span
                            data-rafe6623f={""}
                            className={classes("text-muted dark:text-muted")}
                          >
                            {"提交："}
                          </span>
                          <span
                            data-rafe6623f={""}
                            className={classes("ml-2 font-mono text-xs")}
                          >
                            {display(_ctx.repoInfo.sha.slice(0, 7))}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {_ctx.repoInfo?.storage ? (
                    <div data-rafe6623f={""} className={classes("card")}>
                      <h3
                        data-rafe6623f={""}
                        className={classes("font-semibold mb-3")}
                      >
                        {"存储"}
                      </h3>
                      <div
                        data-rafe6623f={""}
                        className={classes("space-y-3 text-sm")}
                      >
                        <div data-rafe6623f={""}>
                          <div
                            data-rafe6623f={""}
                            className={classes(
                              "flex items-center justify-between mb-1",
                            )}
                          >
                            <span
                              data-rafe6623f={""}
                              className={classes("text-muted dark:text-muted")}
                            >
                              {"用量"}
                            </span>
                            <span
                              data-rafe6623f={""}
                              className={classes("font-medium")}
                            >
                              {display(
                                _ctx.formatSize(
                                  _ctx.repoInfo.storage.used_bytes,
                                ),
                              )}
                            </span>
                          </div>
                          {_ctx.repoInfo.storage.effective_quota_bytes ? (
                            <div
                              data-rafe6623f={""}
                              className={classes(
                                "flex items-center justify-between text-xs text-muted dark:text-muted",
                              )}
                            >
                              <span data-rafe6623f={""}>{"Limit:"}</span>
                              <span data-rafe6623f={""}>
                                {display(
                                  _ctx.formatSize(
                                    _ctx.repoInfo.storage.effective_quota_bytes,
                                  ),
                                )}
                              </span>
                            </div>
                          ) : null}
                          {_ctx.repoInfo.storage.percentage_used !== null &&
                          _ctx.repoInfo.storage.percentage_used !==
                            undefined ? (
                            <div
                              data-rafe6623f={""}
                              className={classes("mt-2")}
                            >
                              <ElProgress
                                data-rafe6623f={""}
                                percentage={Math.min(
                                  100,
                                  Math.round(
                                    _ctx.repoInfo.storage.percentage_used * 100,
                                  ) / 100,
                                )}
                                color={_ctx.getProgressColor(
                                  _ctx.repoInfo.storage.percentage_used,
                                )}
                                strokeWidth={6}
                                format={(percentage) =>
                                  `${percentage.toFixed(2)}%`
                                }
                              ></ElProgress>
                            </div>
                          ) : null}
                          {_ctx.repoInfo.storage.is_inheriting ? (
                            <div
                              data-rafe6623f={""}
                              className={classes(
                                "mt-2 text-xs text-muted dark:text-muted",
                              )}
                            >
                              <div
                                data-rafe6623f={""}
                                className={classes(
                                  "i-carbon-information inline-block mr-1",
                                )}
                              ></div>
                              {" Inheriting from "}
                              {display(_ctx.namespace)}
                              {" 配额 "}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </aside>
              ) : null}
            </div>
          </div>
        )}
        <ElDialog
          data-rafe6623f={""}
          modelValue={_ctx.showCloneDialog ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.showCloneDialog = $event;
          }}
          title={"克隆仓库"}
          width={"700px"}
        >
          <div data-rafe6623f={""} className={classes("space-y-4")}>
            <div data-rafe6623f={""}>
              <label
                data-rafe6623f={""}
                className={classes(
                  "block text-sm font-medium mb-2 flex items-center gap-2",
                )}
              >
                <div
                  data-rafe6623f={""}
                  className={classes("i-carbon-code text-lg")}
                ></div>
                {" Clone with Git (Recommended) "}
              </label>
              <ElInput
                data-rafe6623f={""}
                value={_ctx.gitCloneUrl}
                readonly={true}
                className={classes("font-mono text-sm")}
                slots={{
                  append: (__slot) => (
                    <>
                      <ElButton
                        data-rafe6623f={""}
                        onClick={_ctx.copyGitCloneUrl}
                      >
                        <div
                          data-rafe6623f={""}
                          className={classes("i-carbon-copy")}
                        ></div>
                      </ElButton>
                    </>
                  ),
                }}
              ></ElInput>
              <div
                data-rafe6623f={""}
                className={classes(
                  "bg-page dark:bg-page border border-emphasis dark:border-emphasis p-4 rounded mt-3 text-sm",
                )}
              >
                <p
                  data-rafe6623f={""}
                  className={classes(
                    "font-medium text-accent dark:text-accent mb-2",
                  )}
                >
                  <span
                    data-rafe6623f={""}
                    className={classes("i-carbon-terminal inline-block mr-1")}
                  ></span>
                  {" 快速开始 "}
                </p>
                <pre
                  data-rafe6623f={""}
                  className={classes(
                    "text-xs overflow-x-auto bg-surface dark:bg-page p-2 rounded mb-2 text-ink dark:text-ink",
                  )}
                >
                  {" Git 克隆 "}
                  {display(_ctx.gitCloneUrl)}
                </pre>
                <p
                  data-rafe6623f={""}
                  className={classes(
                    "text-accent dark:text-accent text-xs mt-2",
                  )}
                >
                  {
                    " This will clone the repository with all files and commit history. "
                  }
                </p>
              </div>
            </div>
            {_ctx.repoInfo?.private || _ctx.authStore.isLoggedIn ? (
              <div
                data-rafe6623f={""}
                className={classes(
                  "bg-page dark:bg-page border border-emphasis dark:border-emphasis p-4 rounded text-sm",
                )}
              >
                <p
                  data-rafe6623f={""}
                  className={classes(
                    "font-medium text-accent dark:text-accent mb-2",
                  )}
                >
                  <span
                    data-rafe6623f={""}
                    className={classes("i-carbon-locked inline-block mr-1")}
                  ></span>
                  {" Authentication Required "}
                </p>
                <p
                  data-rafe6623f={""}
                  className={classes(
                    "text-accent dark:text-accent text-xs mb-2",
                  )}
                >
                  {" For "}
                  {display(
                    _ctx.repoInfo?.private
                      ? "this private repository"
                      : "push operations",
                  )}
                  {", you'll need to authenticate using an access token: "}
                </p>
                <ol
                  data-rafe6623f={""}
                  className={classes(
                    "list-decimal list-inside space-y-1 text-xs text-accent dark:text-accent ml-2",
                  )}
                >
                  <li data-rafe6623f={""}>
                    {"Generate an access token in your settings"}
                  </li>
                  <li data-rafe6623f={""}>
                    {"Use your username and token when prompted"}
                  </li>
                  <li data-rafe6623f={""}>
                    {" 用户名 "}
                    <code
                      data-rafe6623f={""}
                      className={classes(
                        "bg-surface dark:bg-page px-1 py-0.5 rounded",
                      )}
                    >
                      {display(
                        _ctx.authStore.user?.username || "your-username",
                      )}
                    </code>
                  </li>
                  <li data-rafe6623f={""}>
                    {" 密码 "}
                    <code
                      data-rafe6623f={""}
                      className={classes(
                        "bg-surface dark:bg-page px-1 py-0.5 rounded",
                      )}
                    >
                      {"your-access-token"}
                    </code>
                  </li>
                </ol>
              </div>
            ) : null}
            <div data-rafe6623f={""}>
              <label
                data-rafe6623f={""}
                className={classes(
                  "block text-sm font-medium mb-2 flex items-center gap-2",
                )}
              >
                <div
                  data-rafe6623f={""}
                  className={classes("i-carbon-download text-lg")}
                ></div>
                {" 其他方式：HuggingFace CLI "}
              </label>
              <div
                data-rafe6623f={""}
                className={classes(
                  "bg-page dark:bg-page p-4 rounded text-sm border border-line dark:border-line",
                )}
              >
                <p
                  data-rafe6623f={""}
                  className={classes("mb-2 text-muted dark:text-muted")}
                >
                  {" Set the endpoint: "}
                </p>
                <pre
                  data-rafe6623f={""}
                  className={classes(
                    "text-xs overflow-x-auto bg-surface dark:bg-page p-2 rounded mb-3 text-ink dark:text-ink",
                  )}
                >
                  {" export HF_ENDPOINT="}
                  {display(_ctx.baseUrl)}
                </pre>
                <p
                  data-rafe6623f={""}
                  className={classes("text-muted dark:text-muted mb-1")}
                >
                  {" Download using "}
                  <code
                    data-rafe6623f={""}
                    className={classes(
                      "bg-surface dark:bg-page px-1 py-0.5 rounded",
                    )}
                  >
                    {"huggingface-cli"}
                  </code>
                  {": "}
                </p>
                <pre
                  data-rafe6623f={""}
                  className={classes(
                    "text-xs overflow-x-auto bg-surface dark:bg-page p-2 rounded text-ink dark:text-ink",
                  )}
                >
                  {" huggingface-cli download "}
                  {display(_ctx.repoInfo?.id)}
                </pre>
              </div>
            </div>
          </div>
        </ElDialog>
      </div>
    </>
  );
});
