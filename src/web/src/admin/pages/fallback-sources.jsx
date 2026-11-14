import { view, bindings, cell } from "@shared/state";
import * as UI from "@shared/ui";
const {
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
  ElTable,
  ElTableColumn,
  LoadingMask,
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
        ElMessage.success("回退源已创建");
      } else {
        const { id, ...updateData } = formData.value;
        await updateFallbackSource(adminStore.token, id, updateData);
        ElMessage.success("回退源已更新");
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
        "确认删除",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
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
        `Source "${source.name}" ${!source.enabled ? "已启用" : "已停用"}`,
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
        "确认清空缓存",
        {
          confirmButtonText: "清空缓存",
          cancelButtonText: "取消",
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
    <AdminLayout>
      <div className="page-container fallback-page">
        <div className="admin-page-heading">
          <div>
            <h1>回退源</h1>
            <p className="admin-page-description">
              管理外部来源及仓库数据缓存。
            </p>
          </div>
          <ElButton type="primary" onClick={_ctx.openCreateDialog}>
            添加来源
          </ElButton>
        </div>
        <div className="admin-summary-grid">
          {[
            ["缓存大小", _ctx.cacheStats?.size ?? "—"],
            ["最大容量", _ctx.cacheStats?.maxsize ?? "—"],
            [
              "缓存有效期",
              _ctx.cacheStats ? _ctx.cacheStats.ttl_seconds + " 秒" : "—",
            ],
            [
              "使用率",
              _ctx.cacheStats ? _ctx.cacheStats.usage_percent + "%" : "—",
            ],
          ].map(([label, value]) => (
            <div className="admin-summary-stat" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        <ElButton
          className="fallback-clear-cache"
          onClick={_ctx.handleClearCache}
          disabled={_ctx.loading}
        >
          清空缓存
        </ElButton>
        <section className="admin-data-section">
          <h2>已配置来源</h2>
          <div aria-busy={_ctx.loading}>
            {_ctx.loading && <LoadingMask />}
            <ElTable data={_ctx.sources}>
              <ElTableColumn
                label="来源"
                minWidth={300}
                slots={{
                  default: ({ row }) => (
                    <div className="admin-cell-stack">
                      <strong>{row.name}</strong>
                      <small>{row.url}</small>
                      <small>
                        {row.source_type === "huggingface"
                          ? "Hugging Face"
                          : "KohakuHub"}
                      </small>
                    </div>
                  ),
                }}
              />
              <ElTableColumn
                label="命名空间 / 优先级"
                minWidth={200}
                slots={{
                  default: ({ row }) => (
                    <div className="admin-cell-stack">
                      <span>{row.namespace || "全局"}</span>
                      <small>优先级 {row.priority}</small>
                    </div>
                  ),
                }}
              />
              <ElTableColumn
                label="状态"
                width={120}
                slots={{
                  default: ({ row }) => (
                    <ElTag>{row.enabled ? "已启用" : "已停用"}</ElTag>
                  ),
                }}
              />
              <ElTableColumn
                label="创建时间"
                width={200}
                slots={{
                  default: ({ row }) => (
                    <span>{_ctx.formatDate(row.created_at)}</span>
                  ),
                }}
              />
              <ElTableColumn
                label="操作"
                width={260}
                slots={{
                  default: ({ row }) => (
                    <div className="fallback-row-actions">
                      <ElButton
                        text
                        onClick={() => _ctx.handleToggleEnabled(row)}
                      >
                        {row.enabled ? "停用" : "启用"}
                      </ElButton>
                      <ElButton text onClick={() => _ctx.openEditDialog(row)}>
                        编辑
                      </ElButton>
                      <ElButton text onClick={() => _ctx.handleDelete(row)}>
                        删除
                      </ElButton>
                    </div>
                  ),
                }}
              />
            </ElTable>
          </div>
        </section>
        <ElDialog
          modelValue={_ctx.dialogVisible}
          onUpdateModelValue={(value) => {
            _ctx.dialogVisible = value;
          }}
          title={_ctx.dialogMode === "create" ? "添加回退源" : "编辑回退源"}
          width="736px"
          className="fallback-source-dialog"
          slots={{
            footer: () => (
              <>
                <ElButton
                  onClick={() => {
                    _ctx.dialogVisible = false;
                  }}
                >
                  取消
                </ElButton>
                <ElButton
                  type="primary"
                  loading={_ctx.loading}
                  onClick={_ctx.handleSubmit}
                >
                  {_ctx.dialogMode === "create" ? "创建" : "更新"}
                </ElButton>
              </>
            ),
          }}
        >
          <ElForm
            labelPosition="top"
            model={_ctx.formData}
            className="fallback-source-form"
          >
            <ElFormItem label="名称" required>
              <ElInput
                aria-label="来源名称"
                modelValue={_ctx.formData.name}
                onUpdateModelValue={(value) => {
                  _ctx.formData.name = value;
                }}
                placeholder="例如 Hugging Face"
              />
            </ElFormItem>
            <ElFormItem label="来源类型">
              <ElSelect
                aria-label="来源类型"
                modelValue={_ctx.formData.source_type}
                onUpdateModelValue={(value) => {
                  _ctx.formData.source_type = value;
                }}
              >
                <ElOption value="huggingface" label="Hugging Face" />
                <ElOption value="kohakuhub" label="KohakuHub" />
              </ElSelect>
            </ElFormItem>
            <ElFormItem label="URL" required className="fallback-field-wide">
              <ElInput
                aria-label="来源 URL"
                modelValue={_ctx.formData.url}
                onUpdateModelValue={(value) => {
                  _ctx.formData.url = value;
                }}
                placeholder="https://huggingface.co"
              />
            </ElFormItem>
            <ElFormItem label="令牌（可选）" className="fallback-field-wide">
              <ElInput
                aria-label="来源令牌"
                type="password"
                showPassword
                modelValue={_ctx.formData.token}
                onUpdateModelValue={(value) => {
                  _ctx.formData.token = value;
                }}
                placeholder="访问私有仓库时使用的 API 令牌"
              />
            </ElFormItem>
            <ElFormItem label="命名空间">
              <ElInput
                aria-label="来源命名空间"
                modelValue={_ctx.formData.namespace}
                onUpdateModelValue={(value) => {
                  _ctx.formData.namespace = value;
                }}
                placeholder="留空表示全局"
              />
            </ElFormItem>
            <ElFormItem label="优先级">
              <ElInputNumber
                aria-label="来源优先级"
                min={1}
                max={1000}
                modelValue={_ctx.formData.priority}
                onUpdateModelValue={(value) => {
                  _ctx.formData.priority = value;
                }}
              />
              <p className="fallback-field-help">数值越小，优先级越高。</p>
            </ElFormItem>
            <ElFormItem label="状态">
              <ElSwitch
                modelValue={_ctx.formData.enabled}
                onUpdateModelValue={(value) => {
                  _ctx.formData.enabled = value;
                }}
                activeText="已启用"
                inactiveText="已停用"
              />
            </ElFormItem>
          </ElForm>
        </ElDialog>
      </div>
    </AdminLayout>
  );
});
