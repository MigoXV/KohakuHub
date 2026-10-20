import {
  view,
  bindings,
  cell,
  derived,
  classes,
  display,
  each,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElButton,
  ElCard,
  ElBreadcrumb,
  ElBreadcrumbItem,
  ElEmpty,
  ElTable,
  ElTableColumn,
  ElTag,
  LoadingMask,
} = UI;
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
import { ElMessage, ElMessageBox } from "@shared/ui";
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
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to load storage objects",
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
      await ElMessageBox.confirm(`Delete object: ${key}?`, "Confirm Delete", {
        type: "warning",
      });
      await deleteS3Object(adminStore.token, key);
      ElMessage.success("Object deleted");
      loadObjects(currentPath.value); // Refresh
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error("Failed to delete object");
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
      ElMessage.error("Failed to prepare deletion");
      return;
    }

    // Step 2: Confirm with count
    try {
      await ElMessageBox.confirm(
        `Delete ${prepareResult.estimated_objects} objects under ${prefix}? This is IRREVERSIBLE!`,
        "Confirm Folder Deletion",
        {
          type: "error",
          confirmButtonText: "Delete All",
        },
      );

      // Step 3: Execute deletion
      const result = await deleteS3Prefix(
        adminStore.token,
        prefix,
        prepareResult.confirm_token,
      );
      ElMessage.success(`Deleted ${result.deleted_count} objects`);
      loadObjects(currentPath.value); // Refresh
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error(
          err.response?.data?.detail || "Failed to delete folder",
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
      get ElMessage() {
        return ElMessage;
      },
      get ElMessageBox() {
        return ElMessageBox;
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
    <>
      <AdminLayout data-r22c0c050={""}>
        <div data-r22c0c050={""} className={classes("page-container")}>
          <div
            data-r22c0c050={""}
            className={classes("flex justify-between items-center mb-6")}
          >
            <h1
              data-r22c0c050={""}
              className={classes(
                "text-3xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {" Storage Browser "}
            </h1>
            <ElButton
              data-r22c0c050={""}
              onClick={(_$event) => {
                _ctx.loadObjects("");
              }}
              icon={"Refresh"}
              loading={_ctx.loading}
            >
              {" Refresh "}
            </ElButton>
          </div>
          <ElCard
            data-r22c0c050={""}
            slots={{
              header: (__slot) => (
                <>
                  <div
                    data-r22c0c050={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <div
                      data-r22c0c050={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r22c0c050={""}
                        className={classes(
                          "i-carbon-folder-open text-2xl text-blue-600",
                        )}
                      ></div>
                      <span
                        data-r22c0c050={""}
                        className={classes("font-bold")}
                      >
                        {"Storage Explorer"}
                      </span>
                    </div>
                    <div
                      data-r22c0c050={""}
                      className={classes(
                        "flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <span data-r22c0c050={""}>
                        {display(_ctx.folderStructure.folders.length)}
                        {" folders"}
                      </span>
                      <span data-r22c0c050={""}>{"•"}</span>
                      <span data-r22c0c050={""}>
                        {display(_ctx.folderStructure.files.length)}
                        {" files"}
                      </span>
                      <span data-r22c0c050={""}>{"•"}</span>
                      <span data-r22c0c050={""}>
                        {display(_ctx.objects.length)}
                        {" total objects"}
                      </span>
                    </div>
                  </div>
                </>
              ),
            }}
          >
            <div
              data-r22c0c050={""}
              className={classes("breadcrumb-container")}
            >
              <ElButton
                data-r22c0c050={""}
                size={"small"}
                onClick={_ctx.navigateUp}
                icon={"ArrowLeft"}
                className={classes("mr-2")}
                disabled={_ctx.pathParts.length === 0}
              >
                {" Up "}
              </ElButton>
              <ElBreadcrumb
                data-r22c0c050={""}
                separator={"/"}
                className={classes("flex-1")}
              >
                <ElBreadcrumbItem
                  data-r22c0c050={""}
                  onClick={(_$event) => {
                    _ctx.navigateToBreadcrumb(-1);
                  }}
                  className={classes("breadcrumb-item")}
                >
                  <div
                    data-r22c0c050={""}
                    className={classes("i-carbon-home text-blue-600")}
                  ></div>
                  <span data-r22c0c050={""} className={classes("ml-1")}>
                    {"Root"}
                  </span>
                </ElBreadcrumbItem>
                <>
                  {each(
                    _ctx.pathParts,
                    (part, index) => (
                      <ElBreadcrumbItem
                        data-r22c0c050={""}
                        key={index}
                        onClick={(_$event) => {
                          _ctx.navigateToBreadcrumb(index);
                        }}
                        className={classes("breadcrumb-item")}
                      >
                        <div
                          data-r22c0c050={""}
                          className={classes("i-carbon-folder text-orange-600")}
                        ></div>
                        <span data-r22c0c050={""} className={classes("ml-1")}>
                          {display(part)}
                        </span>
                      </ElBreadcrumbItem>
                    ),
                    undefined,
                  )}
                </>
              </ElBreadcrumb>
            </div>
            <div data-r22c0c050={""} data-loading={_ctx.loading}>
              {!_ctx.loading && _ctx.objects.length === 0 ? (
                <ElEmpty
                  data-r22c0c050={""}
                  description={"Storage is empty"}
                ></ElEmpty>
              ) : (
                <div
                  data-r22c0c050={""}
                  className={classes("explorer-container")}
                >
                  {_ctx.folderStructure.folders.length > 0 ? (
                    <div data-r22c0c050={""} className={classes("mb-4")}>
                      <div
                        data-r22c0c050={""}
                        className={classes("section-header")}
                      >
                        <div
                          data-r22c0c050={""}
                          className={classes("i-carbon-folder text-orange-600")}
                        ></div>
                        <span data-r22c0c050={""}>
                          {"Folders ("}
                          {display(_ctx.folderStructure.folders.length)}
                          {")"}
                        </span>
                      </div>
                      <div
                        data-r22c0c050={""}
                        className={classes("folder-grid")}
                      >
                        <>
                          {each(
                            _ctx.folderStructure.folders,
                            (folder, ___index) => (
                              <div
                                data-r22c0c050={""}
                                key={folder}
                                className={classes("folder-item")}
                              >
                                <div
                                  data-r22c0c050={""}
                                  onClick={(_$event) => {
                                    _ctx.navigateToFolder(folder);
                                  }}
                                  className={classes(
                                    "flex items-center gap-2 flex-1 cursor-pointer",
                                  )}
                                >
                                  <div
                                    data-r22c0c050={""}
                                    className={classes(
                                      "i-carbon-folder text-4xl text-orange-500",
                                    )}
                                  ></div>
                                  <span
                                    data-r22c0c050={""}
                                    className={classes("folder-name")}
                                  >
                                    {display(folder)}
                                  </span>
                                </div>
                                <ElButton
                                  data-r22c0c050={""}
                                  size={"small"}
                                  type={"danger"}
                                  text={true}
                                  onClick={withEvent(
                                    (_$event) => {
                                      _ctx.confirmDeleteFolder(folder);
                                    },
                                    ["stop"],
                                  )}
                                >
                                  {" Delete "}
                                </ElButton>
                              </div>
                            ),
                            undefined,
                          )}
                        </>
                      </div>
                    </div>
                  ) : null}
                  {_ctx.folderStructure.files.length > 0 ? (
                    <div data-r22c0c050={""}>
                      <div
                        data-r22c0c050={""}
                        className={classes("section-header")}
                      >
                        <div
                          data-r22c0c050={""}
                          className={classes("i-carbon-document text-blue-600")}
                        ></div>
                        <span data-r22c0c050={""}>
                          {"Files ("}
                          {display(_ctx.folderStructure.files.length)}
                          {")"}
                        </span>
                      </div>
                      <ElTable
                        data-r22c0c050={""}
                        data={_ctx.folderStructure.files}
                        stripe={true}
                        maxHeight={"500"}
                      >
                        <ElTableColumn
                          data-r22c0c050={""}
                          label={"Name"}
                          minWidth={"300"}
                          slots={{
                            default: ({ row }) => (
                              <>
                                <div
                                  data-r22c0c050={""}
                                  className={classes("flex items-center gap-2")}
                                >
                                  <div
                                    data-r22c0c050={""}
                                    className={classes(
                                      "text-lg text-gray-600 dark:text-gray-400",
                                    )}
                                  ></div>
                                  <code
                                    data-r22c0c050={""}
                                    className={classes("text-sm font-mono")}
                                  >
                                    {display(row.name)}
                                  </code>
                                </div>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r22c0c050={""}
                          label={"Size"}
                          width={"120"}
                          align={"right"}
                          slots={{
                            default: ({ row }) => (
                              <>
                                <span
                                  data-r22c0c050={""}
                                  className={classes("font-mono text-sm")}
                                >
                                  {display(_ctx.formatBytes(row.size))}
                                </span>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r22c0c050={""}
                          label={"Storage Class"}
                          width={"150"}
                          slots={{
                            default: ({ row }) => (
                              <>
                                <ElTag
                                  data-r22c0c050={""}
                                  size={"small"}
                                  type={"info"}
                                >
                                  {display(row.storage_class)}
                                </ElTag>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r22c0c050={""}
                          label={"Last Modified"}
                          width={"180"}
                          slots={{
                            default: ({ row }) => (
                              <>{display(_ctx.formatDate(row.last_modified))}</>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r22c0c050={""}
                          label={"Actions"}
                          width={"100"}
                          fixed={"right"}
                          slots={{
                            default: ({ row }) => (
                              <>
                                <ElButton
                                  data-r22c0c050={""}
                                  size={"small"}
                                  type={"danger"}
                                  text={true}
                                  onClick={(_$event) => {
                                    _ctx.confirmDeleteObject(row.key);
                                  }}
                                >
                                  {" Delete "}
                                </ElButton>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                      </ElTable>
                    </div>
                  ) : null}
                  {_ctx.folderStructure.folders.length === 0 &&
                  _ctx.folderStructure.files.length === 0 ? (
                    <ElEmpty
                      data-r22c0c050={""}
                      description={"This folder is empty"}
                    ></ElEmpty>
                  ) : null}
                </div>
              )}
              {_ctx.loading ? <LoadingMask /> : null}
            </div>
          </ElCard>
        </div>
      </AdminLayout>
    </>
  );
});
