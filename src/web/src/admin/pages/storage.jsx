import { Button, Loading } from "@eacsu/mina-ui";
import { view, bindings, cell, derived } from "@shared/state";

import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  listS3Buckets,
  listS3Objects,
  deleteS3Object,
  prepareDeleteS3Prefix,
  deleteS3Prefix,
} from "@admin/utils/api";
import { formatBytes } from "@admin/utils/api";
import { showMessage, dialogs } from "@shared/ui";
import dayjs from "dayjs";
import "./storage.css";
export default view(function Page_storage({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const router = $router;
  const adminStore = useAdminStore();
  const objects = cell([]);
  const loading = cell(false);
  const currentPath = cell("");
  const pathParts = cell([]);
  const selectedItem = cell(null);

  // Computed: Parse objects into folders and files
  const folderStructure = derived(() => {
    if (!objects.value || objects.value.length === 0) {
      return {
        folders: [],
        files: [],
      };
    }
    const folders = new Set();
    const files = [];
    const prefix = currentPath.value;
    objects.value.forEach((obj) => {
      const key = obj.key;

      // Skip if doesn't start with current path
      if (prefix && !key.startsWith(prefix)) return;

      // Get relative path from current prefix
      const relativePath = prefix ? key.substring(prefix.length) : key;

      // Check if this is a folder or file in current directory
      const slashIndex = relativePath.indexOf("/");
      if (slashIndex === -1) {
        // It's a file in current directory
        files.push({
          ...obj,
          name: relativePath,
        });
      } else {
        // It's inside a subfolder
        const folderName = relativePath.substring(0, slashIndex);
        folders.add(folderName);
      }
    });
    return {
      folders: Array.from(folders).sort(),
      files: files.sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function loadObjects(prefix = "") {
    if (!checkAuth()) return;
    loading.value = true;
    currentPath.value = prefix;
    selectedItem.value = null;

    // Update breadcrumb path parts
    if (prefix) {
      pathParts.value = prefix.split("/").filter((p) => p);
    } else {
      pathParts.value = [];
    }
    try {
      // Just list objects from the default configured bucket
      const response = await listS3Objects(adminStore.token, "", {
        prefix,
        limit: 1000,
      });
      objects.value = response.objects;
    } catch (error) {
      console.error("Failed to load objects:", error);
      showMessage.error(
        error.response?.data?.detail?.error || "加载存储对象失败",
      );
    } finally {
      loading.value = false;
    }
  }
  function navigateToFolder(folderName) {
    const newPath = currentPath.value + folderName + "/";
    loadObjects(newPath);
  }
  function navigateToBreadcrumb(index) {
    if (index === -1) {
      // Navigate to root
      loadObjects("");
    } else {
      // Navigate to specific path level
      const newPath = pathParts.value.slice(0, index + 1).join("/") + "/";
      loadObjects(newPath);
    }
  }
  function navigateUp() {
    if (pathParts.value.length === 0) {
      // Already at root
      return;
    } else {
      // Go up one level
      navigateToBreadcrumb(pathParts.value.length - 2);
    }
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm:ss");
  }
  function getFileIcon(fileName) {
    const ext = fileName.split(".").pop().toLowerCase();
    const iconMap = {
      // Archives
      zip: "i-carbon-archive",
      tar: "i-carbon-archive",
      gz: "i-carbon-archive",
      // Images
      jpg: "i-carbon-image",
      jpeg: "i-carbon-image",
      png: "i-carbon-image",
      gif: "i-carbon-image",
      // Documents
      pdf: "i-carbon-document-pdf",
      txt: "i-carbon-document",
      md: "i-carbon-document",
      // Code
      py: "i-carbon-logo-python",
      js: "i-carbon-code",
      json: "i-carbon-code",
      // Default
      default: "i-carbon-document",
    };
    return iconMap[ext] || iconMap.default;
  }
  async function confirmDeleteObject(key) {
    try {
      await dialogs.confirm(`确认删除对象 ${key}？`, "确认删除", {
        type: "warning",
      });
      await deleteS3Object(adminStore.token, key);
      showMessage.success("对象已删除");
      loadObjects(currentPath.value); // Refresh
    } catch (err) {
      if (err !== "cancel") {
        showMessage.error("删除对象失败，请重试");
      }
    }
  }
  async function confirmDeleteFolder(folderName) {
    const prefix = currentPath.value + folderName + "/";

    // Step 1: Prepare deletion (get count)
    let prepareResult;
    try {
      prepareResult = await prepareDeleteS3Prefix(adminStore.token, prefix);
    } catch {
      showMessage.error("无法准备删除，请重试");
      return;
    }

    // Step 2: Confirm with count
    try {
      await dialogs.confirm(
        `确认删除 ${prefix} 下的 ${prepareResult.estimated_objects} 个对象？此操作无法撤销。`,
        "确认删除文件夹",
        {
          type: "error",
          confirmButtonText: "全部删除",
        },
      );

      // Step 3: Execute deletion
      const result = await deleteS3Prefix(
        adminStore.token,
        prefix,
        prepareResult.confirm_token,
      );
      showMessage.success(`已删除 ${result.deleted_count} 个对象`);
      loadObjects(currentPath.value); // Refresh
    } catch (err) {
      if (err !== "cancel") {
        showMessage.error(
          err.response?.data?.detail || "删除文件夹失败，请重试",
        );
      }
    }
  }
  __life.onMount(() => {
    loadObjects(""); // Load root directly
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get selectedItem() {
        return selectedItem;
      },
      get objects() {
        return objects;
      },
      get loading() {
        return loading;
      },
      get currentPath() {
        return currentPath;
      },
      get pathParts() {
        return pathParts;
      },
      get folderStructure() {
        return folderStructure;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadObjects() {
        return loadObjects;
      },
      get navigateToFolder() {
        return navigateToFolder;
      },
      get navigateToBreadcrumb() {
        return navigateToBreadcrumb;
      },
      get navigateUp() {
        return navigateUp;
      },
      get formatDate() {
        return formatDate;
      },
      get getFileIcon() {
        return getFileIcon;
      },
      get confirmDeleteObject() {
        return confirmDeleteObject;
      },
      get confirmDeleteFolder() {
        return confirmDeleteFolder;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get listS3Buckets() {
        return listS3Buckets;
      },
      get listS3Objects() {
        return listS3Objects;
      },
      get deleteS3Object() {
        return deleteS3Object;
      },
      get prepareDeleteS3Prefix() {
        return prepareDeleteS3Prefix;
      },
      get deleteS3Prefix() {
        return deleteS3Prefix;
      },
      get formatBytes() {
        return formatBytes;
      },
      get showMessage() {
        return showMessage;
      },
      get dialogs() {
        return dialogs;
      },
      get dayjs() {
        return dayjs;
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
    <AdminLayout>
      <div className="page-container storage-page">
        <div className="admin-page-heading">
          <div>
            <h1>S3 存储</h1>
            <p className="admin-page-description">浏览已存储的对象与文件夹。</p>
          </div>
          <Button
            aria-busy={!!_ctx.loading}
            disabled={_ctx.loading}
            onClick={() => _ctx.loadObjects(_ctx.currentPath)}
          >
            {_ctx.loading && <Loading label="" />}
            刷新
          </Button>
        </div>
        <div className="storage-toolbar">
          <Button disabled={!_ctx.pathParts.length} onClick={_ctx.navigateUp}>
            上一级
          </Button>
          <Button
            variant="ghost"
            className="storage-root"
            onClick={() => _ctx.navigateToBreadcrumb(-1)}
          >
            根目录
          </Button>
          <nav aria-label="存储路径" className="storage-path">
            <span>/</span>
            {_ctx.pathParts.map((part, index) => (
              <span key={index}>
                <Button
                  variant="ghost"
                  onClick={() => _ctx.navigateToBreadcrumb(index)}
                >
                  {part}
                </Button>
                <span>/</span>
              </span>
            ))}
          </nav>
          <Button
            disabled={!_ctx.selectedItem || _ctx.loading}
            className="storage-delete"
            onClick={() =>
              _ctx.selectedItem.kind === "folder"
                ? _ctx.confirmDeleteFolder(_ctx.selectedItem.name)
                : _ctx.confirmDeleteObject(_ctx.selectedItem.key)
            }
          >
            删除
          </Button>
        </div>
        <div className="storage-table-wrap" aria-busy={_ctx.loading}>
          {_ctx.loading && <Loading label="加载中" />}
          <table className="storage-table admin-table admin-compact-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>类型</th>
                <th>修改时间</th>
                <th>大小</th>
              </tr>
            </thead>
            <tbody>
              {_ctx.folderStructure.folders.map((folder) => (
                <tr
                  key={folder}
                  className={
                    _ctx.selectedItem?.name === folder ? "is-selected" : ""
                  }
                >
                  <td>
                    <div className="storage-name">
                      <input
                        type="radio"
                        name="storage-selection"
                        aria-label={"选择文件夹 " + folder}
                        checked={_ctx.selectedItem?.name === folder}
                        onChange={() => {
                          _ctx.selectedItem = { kind: "folder", name: folder };
                        }}
                      />
                      <Button
                        variant="ghost"
                        className="storage-folder"
                        onClick={() => _ctx.navigateToFolder(folder)}
                      >
                        {folder}/
                      </Button>
                    </div>
                  </td>
                  <td>文件夹</td>
                  <td>—</td>
                  <td>—</td>
                </tr>
              ))}
              {_ctx.folderStructure.files.map((file) => (
                <tr
                  key={file.key}
                  className={
                    _ctx.selectedItem?.key === file.key ? "is-selected" : ""
                  }
                >
                  <td>
                    <label className="storage-name">
                      <input
                        type="radio"
                        name="storage-selection"
                        aria-label={"选择文件 " + file.name}
                        checked={_ctx.selectedItem?.key === file.key}
                        onChange={() => {
                          _ctx.selectedItem = { kind: "file", key: file.key };
                        }}
                      />
                      <span>{file.name}</span>
                    </label>
                  </td>
                  <td>文件</td>
                  <td>
                    {file.last_modified
                      ? _ctx.formatDate(file.last_modified)
                      : "—"}
                  </td>
                  <td>{_ctx.formatBytes(file.size)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!_ctx.loading && !_ctx.objects.length && (
            <div className="admin-empty-panel">
              <h3>存储为空</h3>
              <p>当前目录中没有对象。</p>
            </div>
          )}
        </div>
        <p className="storage-summary">
          {_ctx.folderStructure.folders.length} 个文件夹 ·{" "}
          {_ctx.folderStructure.files.length} 个文件 · {_ctx.objects.length}{" "}
          个对象
        </p>
      </div>
    </AdminLayout>
  );
});
