import {
  view,
  bindings,
  cell,
  classes,
  styleObject,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElCard,
  ElButton,
  ElTag,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElSelect,
  ElOption,
  ElInputNumber,
  ElSwitch,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  listFallbackSources,
  createFallbackSource,
  updateFallbackSource,
  deleteFallbackSource,
  getFallbackCacheStats,
  clearFallbackCache,
} from "@admin/utils/api";
import { ElMessage, ElMessageBox } from "@shared/ui";
import dayjs from "dayjs";
import "./fallback-sources.css";
export default view(function Page_fallback_sources({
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
  const sources = cell([]);
  const cacheStats = cell(null);
  const loading = cell(false);

  // Form dialog
  const dialogVisible = cell(false);
  const dialogMode = cell("create"); // 'create' or 'edit'
  const formData = cell({
    id: null,
    namespace: "",
    url: "",
    token: "",
    priority: 100,
    name: "",
    source_type: "huggingface",
    enabled: true,
  });
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function loadSources() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      sources.value = await listFallbackSources(adminStore.token);
    } catch (error) {
      console.error("Failed to load fallback sources:", error);
      ElMessage.error(
        error.response?.data?.detail?.error ||
          "Failed to load fallback sources",
      );
    } finally {
      loading.value = false;
    }
  }
  async function loadCacheStats() {
    if (!checkAuth()) return;
    try {
      cacheStats.value = await getFallbackCacheStats(adminStore.token);
    } catch (error) {
      console.error("Failed to load cache stats:", error);
    }
  }
  function openCreateDialog() {
    dialogMode.value = "create";
    formData.value = {
      id: null,
      namespace: "",
      url: "",
      token: "",
      priority: 100,
      name: "",
      source_type: "huggingface",
      enabled: true,
    };
    dialogVisible.value = true;
  }
  function openEditDialog(source) {
    dialogMode.value = "edit";
    formData.value = {
      id: source.id,
      namespace: source.namespace,
      url: source.url,
      token: source.token || "",
      priority: source.priority,
      name: source.name,
      source_type: source.source_type,
      enabled: source.enabled,
    };
    dialogVisible.value = true;
  }
  async function handleSubmit() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      if (dialogMode.value === "create") {
        await createFallbackSource(adminStore.token, formData.value);
        ElMessage.success("Fallback source created successfully");
      } else {
        const { id, ...updateData } = formData.value;
        await updateFallbackSource(adminStore.token, id, updateData);
        ElMessage.success("Fallback source updated successfully");
      }
      dialogVisible.value = false;
      await loadSources();
      await loadCacheStats();
    } catch (error) {
      console.error("Failed to save fallback source:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to save fallback source",
      );
    } finally {
      loading.value = false;
    }
  }
  async function handleDelete(source) {
    if (!checkAuth()) return;
    try {
      await ElMessageBox.confirm(
        `Are you sure you want to delete "${source.name}"? This action cannot be undone.`,
        "Confirm Delete",
        {
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
          type: "warning",
        },
      );
      loading.value = true;
      await deleteFallbackSource(adminStore.token, source.id);
      ElMessage.success(`Fallback source "${source.name}" deleted`);
      await loadSources();
      await loadCacheStats();
    } catch (error) {
      if (error !== "cancel") {
        console.error("Failed to delete fallback source:", error);
        ElMessage.error(
          error.response?.data?.detail?.error ||
            "Failed to delete fallback source",
        );
      }
    } finally {
      loading.value = false;
    }
  }
  async function handleToggleEnabled(source) {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      await updateFallbackSource(adminStore.token, source.id, {
        enabled: !source.enabled,
      });
      ElMessage.success(
        `Source "${source.name}" ${!source.enabled ? "enabled" : "disabled"}`,
      );
      await loadSources();
    } catch (error) {
      console.error("Failed to toggle source:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to toggle source",
      );
    } finally {
      loading.value = false;
    }
  }
  async function handleClearCache() {
    if (!checkAuth()) return;
    try {
      await ElMessageBox.confirm(
        "Are you sure you want to clear the fallback cache? This will remove all cached repository→source mappings.",
        "Confirm Clear Cache",
        {
          confirmButtonText: "Clear Cache",
          cancelButtonText: "Cancel",
          type: "warning",
        },
      );
      loading.value = true;
      const result = await clearFallbackCache(adminStore.token);
      ElMessage.success(result.message);
      await loadCacheStats();
    } catch (error) {
      if (error !== "cancel") {
        console.error("Failed to clear cache:", error);
        ElMessage.error(
          error.response?.data?.detail?.error || "Failed to clear cache",
        );
      }
    } finally {
      loading.value = false;
    }
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm:ss");
  }
  __life.onMount(() => {
    loadSources();
    loadCacheStats();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get sources() {
        return sources;
      },
      get cacheStats() {
        return cacheStats;
      },
      get loading() {
        return loading;
      },
      get dialogVisible() {
        return dialogVisible;
      },
      get dialogMode() {
        return dialogMode;
      },
      get formData() {
        return formData;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadSources() {
        return loadSources;
      },
      get loadCacheStats() {
        return loadCacheStats;
      },
      get openCreateDialog() {
        return openCreateDialog;
      },
      get openEditDialog() {
        return openEditDialog;
      },
      get handleSubmit() {
        return handleSubmit;
      },
      get handleDelete() {
        return handleDelete;
      },
      get handleToggleEnabled() {
        return handleToggleEnabled;
      },
      get handleClearCache() {
        return handleClearCache;
      },
      get formatDate() {
        return formatDate;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get listFallbackSources() {
        return listFallbackSources;
      },
      get createFallbackSource() {
        return createFallbackSource;
      },
      get updateFallbackSource() {
        return updateFallbackSource;
      },
      get deleteFallbackSource() {
        return deleteFallbackSource;
      },
      get getFallbackCacheStats() {
        return getFallbackCacheStats;
      },
      get clearFallbackCache() {
        return clearFallbackCache;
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
      <AdminLayout data-rda7f1c57={""}>
        <div data-rda7f1c57={""} className={classes("fallback-sources-page")}>
          <div data-rda7f1c57={""} className={classes("page-header")}>
            <h1 data-rda7f1c57={""}>{"Fallback Sources"}</h1>
            <p data-rda7f1c57={""}>
              {
                " Manage external repository sources (HuggingFace, other KohakuHub instances) "
              }
            </p>
          </div>
          {_ctx.cacheStats ? (
            <ElCard
              data-rda7f1c57={""}
              className={classes("stats-card")}
              shadow={"hover"}
              slots={{
                header: (__slot) => (
                  <>
                    <div data-rda7f1c57={""} className={classes("card-header")}>
                      <span data-rda7f1c57={""}>{"Cache Statistics"}</span>
                      <ElButton
                        data-rda7f1c57={""}
                        type={"danger"}
                        size={"small"}
                        onClick={_ctx.handleClearCache}
                        loading={_ctx.loading}
                      >
                        <i
                          data-rda7f1c57={""}
                          className={classes("i-carbon-trash-can mr-1")}
                        ></i>
                        {" Clear Cache "}
                      </ElButton>
                    </div>
                  </>
                ),
              }}
            >
              <div data-rda7f1c57={""} className={classes("stats-grid")}>
                <div data-rda7f1c57={""} className={classes("stat-item")}>
                  <div data-rda7f1c57={""} className={classes("stat-label")}>
                    {"Size"}
                  </div>
                  <div data-rda7f1c57={""} className={classes("stat-value")}>
                    {display(_ctx.cacheStats.size)}
                  </div>
                </div>
                <div data-rda7f1c57={""} className={classes("stat-item")}>
                  <div data-rda7f1c57={""} className={classes("stat-label")}>
                    {"Max Size"}
                  </div>
                  <div data-rda7f1c57={""} className={classes("stat-value")}>
                    {display(_ctx.cacheStats.maxsize)}
                  </div>
                </div>
                <div data-rda7f1c57={""} className={classes("stat-item")}>
                  <div data-rda7f1c57={""} className={classes("stat-label")}>
                    {"TTL"}
                  </div>
                  <div data-rda7f1c57={""} className={classes("stat-value")}>
                    {display(_ctx.cacheStats.ttl_seconds)}
                    {"s"}
                  </div>
                </div>
                <div data-rda7f1c57={""} className={classes("stat-item")}>
                  <div data-rda7f1c57={""} className={classes("stat-label")}>
                    {"Usage"}
                  </div>
                  <div data-rda7f1c57={""} className={classes("stat-value")}>
                    {display(_ctx.cacheStats.usage_percent)}
                    {"%"}
                  </div>
                </div>
              </div>
            </ElCard>
          ) : null}
          <ElCard
            data-rda7f1c57={""}
            className={classes("sources-card")}
            shadow={"hover"}
            slots={{
              header: (__slot) => (
                <>
                  <div data-rda7f1c57={""} className={classes("card-header")}>
                    <span data-rda7f1c57={""}>{"Configured Sources"}</span>
                    <ElButton
                      data-rda7f1c57={""}
                      type={"primary"}
                      size={"small"}
                      onClick={_ctx.openCreateDialog}
                      loading={_ctx.loading}
                    >
                      <i
                        data-rda7f1c57={""}
                        className={classes("i-carbon-add mr-1")}
                      ></i>
                      {" Add Source "}
                    </ElButton>
                  </div>
                </>
              ),
            }}
          >
            {_ctx.loading && _ctx.sources.length === 0 ? (
              <div data-rda7f1c57={""} className={classes("empty-state")}>
                <i
                  data-rda7f1c57={""}
                  className={classes("i-carbon-loading animate-spin text-4xl")}
                ></i>
                <p data-rda7f1c57={""}>{"Loading..."}</p>
              </div>
            ) : _ctx.sources.length === 0 ? (
              <div data-rda7f1c57={""} className={classes("empty-state")}>
                <i
                  data-rda7f1c57={""}
                  className={classes(
                    "i-carbon-cloud-offline text-6xl opacity-30",
                  )}
                ></i>
                <p data-rda7f1c57={""}>{"No fallback sources configured"}</p>
                <p
                  data-rda7f1c57={""}
                  className={classes("text-sm opacity-60")}
                >
                  {
                    " Add a source to enable fallback to HuggingFace or other hubs "
                  }
                </p>
              </div>
            ) : (
              <div data-rda7f1c57={""} className={classes("sources-list")}>
                <>
                  {each(
                    _ctx.sources,
                    (source, ___index) => (
                      <div
                        data-rda7f1c57={""}
                        key={source.id}
                        className={classes([
                          "source-item",
                          {
                            disabled: !source.enabled,
                          },
                        ])}
                      >
                        <div
                          data-rda7f1c57={""}
                          className={classes("source-header")}
                        >
                          <div
                            data-rda7f1c57={""}
                            className={classes("source-title")}
                          >
                            <h3 data-rda7f1c57={""}>{display(source.name)}</h3>
                            <div
                              data-rda7f1c57={""}
                              className={classes("badges")}
                            >
                              <ElTag
                                data-rda7f1c57={""}
                                type={
                                  source.source_type === "huggingface"
                                    ? "primary"
                                    : "success"
                                }
                                size={"small"}
                              >
                                {display(source.source_type)}
                              </ElTag>
                              <ElTag
                                data-rda7f1c57={""}
                                type={source.enabled ? "success" : "info"}
                                size={"small"}
                              >
                                {display(
                                  source.enabled ? "Enabled" : "Disabled",
                                )}
                              </ElTag>
                              {source.namespace ? (
                                <ElTag
                                  data-rda7f1c57={""}
                                  type={"warning"}
                                  size={"small"}
                                >
                                  {display(source.namespace)}
                                </ElTag>
                              ) : null}
                            </div>
                          </div>
                          <div
                            data-rda7f1c57={""}
                            className={classes("source-actions")}
                          >
                            <ElButton
                              data-rda7f1c57={""}
                              type={source.enabled ? "default" : "success"}
                              size={"small"}
                              onClick={(_$event) => {
                                _ctx.handleToggleEnabled(source);
                              }}
                              loading={_ctx.loading}
                            >
                              {display(source.enabled ? "Disable" : "Enable")}
                            </ElButton>
                            <ElButton
                              data-rda7f1c57={""}
                              type={"primary"}
                              size={"small"}
                              onClick={(_$event) => {
                                _ctx.openEditDialog(source);
                              }}
                              loading={_ctx.loading}
                            >
                              <i
                                data-rda7f1c57={""}
                                className={classes("i-carbon-edit")}
                              ></i>
                            </ElButton>
                            <ElButton
                              data-rda7f1c57={""}
                              type={"danger"}
                              size={"small"}
                              onClick={(_$event) => {
                                _ctx.handleDelete(source);
                              }}
                              loading={_ctx.loading}
                            >
                              <i
                                data-rda7f1c57={""}
                                className={classes("i-carbon-trash-can")}
                              ></i>
                            </ElButton>
                          </div>
                        </div>
                        <div
                          data-rda7f1c57={""}
                          className={classes("source-details")}
                        >
                          <div
                            data-rda7f1c57={""}
                            className={classes("detail-row")}
                          >
                            <span
                              data-rda7f1c57={""}
                              className={classes("detail-label")}
                            >
                              {"URL:"}
                            </span>
                            <code data-rda7f1c57={""}>
                              {display(source.url)}
                            </code>
                          </div>
                          <div
                            data-rda7f1c57={""}
                            className={classes("detail-row")}
                          >
                            <span
                              data-rda7f1c57={""}
                              className={classes("detail-label")}
                            >
                              {"Priority:"}
                            </span>
                            <span data-rda7f1c57={""}>
                              {display(source.priority)}
                              {" (lower = higher priority)"}
                            </span>
                          </div>
                          <div
                            data-rda7f1c57={""}
                            className={classes("detail-row")}
                          >
                            <span
                              data-rda7f1c57={""}
                              className={classes("detail-label")}
                            >
                              {"Namespace:"}
                            </span>
                            <span data-rda7f1c57={""}>
                              {display(source.namespace || "(global)")}
                            </span>
                          </div>
                          <div
                            data-rda7f1c57={""}
                            className={classes("detail-row")}
                          >
                            <span
                              data-rda7f1c57={""}
                              className={classes("detail-label")}
                            >
                              {"Created:"}
                            </span>
                            <span data-rda7f1c57={""}>
                              {display(_ctx.formatDate(source.created_at))}
                            </span>
                          </div>
                        </div>
                      </div>
                    ),
                    undefined,
                  )}
                </>
              </div>
            )}
          </ElCard>
          <ElDialog
            data-rda7f1c57={""}
            modelValue={_ctx.dialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.dialogVisible = $event;
            }}
            title={
              _ctx.dialogMode === "create"
                ? "Create Fallback Source"
                : "Edit Fallback Source"
            }
            width={"600px"}
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton
                    data-rda7f1c57={""}
                    onClick={(_$event) => {
                      _ctx.dialogVisible = false;
                    }}
                  >
                    {"Cancel"}
                  </ElButton>
                  <ElButton
                    data-rda7f1c57={""}
                    type={"primary"}
                    onClick={_ctx.handleSubmit}
                    loading={_ctx.loading}
                  >
                    {display(
                      _ctx.dialogMode === "create" ? "Create" : "Update",
                    )}
                  </ElButton>
                </>
              ),
            }}
          >
            <ElForm
              data-rda7f1c57={""}
              model={_ctx.formData}
              labelWidth={"120px"}
            >
              <ElFormItem data-rda7f1c57={""} label={"Name"} required={true}>
                <ElInput
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.name ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.name = $event;
                  }}
                  placeholder={"HuggingFace"}
                ></ElInput>
              </ElFormItem>
              <ElFormItem data-rda7f1c57={""} label={"URL"} required={true}>
                <ElInput
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.url ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.url = $event;
                  }}
                  placeholder={"https://huggingface.co"}
                ></ElInput>
              </ElFormItem>
              <ElFormItem
                data-rda7f1c57={""}
                label={"Source Type"}
                required={true}
              >
                <ElSelect
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.source_type ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.source_type = $event;
                  }}
                  style={styleObject("width: 100%")}
                >
                  <ElOption
                    data-rda7f1c57={""}
                    label={"HuggingFace"}
                    value={"huggingface"}
                  ></ElOption>
                  <ElOption
                    data-rda7f1c57={""}
                    label={"KohakuHub"}
                    value={"kohakuhub"}
                  ></ElOption>
                </ElSelect>
              </ElFormItem>
              <ElFormItem data-rda7f1c57={""} label={"Token"}>
                <ElInput
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.token ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.token = $event;
                  }}
                  type={"password"}
                  placeholder={"Optional API token (hf_xxx...)"}
                  showPassword={true}
                ></ElInput>
                <div data-rda7f1c57={""} className={classes("form-help")}>
                  {" Admin-configured token for accessing private repos "}
                </div>
              </ElFormItem>
              <ElFormItem
                data-rda7f1c57={""}
                label={"Priority"}
                required={true}
              >
                <ElInputNumber
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.priority ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.priority = $event;
                  }}
                  min={1}
                  max={1000}
                  style={styleObject("width: 100%")}
                ></ElInputNumber>
                <div data-rda7f1c57={""} className={classes("form-help")}>
                  {" Lower values = higher priority (checked first) "}
                </div>
              </ElFormItem>
              <ElFormItem data-rda7f1c57={""} label={"Namespace"}>
                <ElInput
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.namespace ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.namespace = $event;
                  }}
                  placeholder={"(empty for global)"}
                ></ElInput>
                <div data-rda7f1c57={""} className={classes("form-help")}>
                  {" Empty = global, or specify user/org name "}
                </div>
              </ElFormItem>
              <ElFormItem data-rda7f1c57={""} label={"Enabled"}>
                <ElSwitch
                  data-rda7f1c57={""}
                  modelValue={_ctx.formData.enabled ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.formData.enabled = $event;
                  }}
                ></ElSwitch>
              </ElFormItem>
            </ElForm>
          </ElDialog>
        </div>
      </AdminLayout>
    </>
  );
});
