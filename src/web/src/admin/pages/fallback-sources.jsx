import { Button, Dialog as MinaDialog, Loading } from "@eacsu/mina-ui";

import {
  ChoiceField,
  showMessage,
  dialogs,
  FormField,
  ModelInput,
  NumericField,
} from "@shared/ui";
import StatsCard from "@admin/components/StatsCard";
import { view, bindings, cell } from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag, ElForm, ElSwitch, ElTable, ElTableColumn } = UI;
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
      console.error("加载回退源失败:", error);
      showMessage.error(
        error.response?.data?.detail?.error || "加载回退源失败",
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
        showMessage.success("回退源已创建");
      } else {
        const { id, ...updateData } = formData.value;
        await updateFallbackSource(adminStore.token, id, updateData);
        showMessage.success("回退源已更新");
      }
      dialogVisible.value = false;
      await loadSources();
      await loadCacheStats();
    } catch (error) {
      console.error("保存回退源失败:", error);
      showMessage.error(
        error.response?.data?.detail?.error || "保存回退源失败",
      );
    } finally {
      loading.value = false;
    }
  }
  async function handleDelete(source) {
    if (!checkAuth()) return;
    try {
      await dialogs.confirm(
        `确定删除「${source.name}」？此操作无法撤销。`,
        "确认删除",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
      loading.value = true;
      await deleteFallbackSource(adminStore.token, source.id);
      showMessage.success(`已删除回退源「${source.name}」`);
      await loadSources();
      await loadCacheStats();
    } catch (error) {
      if (error !== "cancel") {
        console.error("删除回退源失败:", error);
        showMessage.error(
          error.response?.data?.detail?.error || "删除回退源失败",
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
      showMessage.success(
        `回退源「${source.name}」 ${!source.enabled ? "已启用" : "已停用"}`,
      );
      await loadSources();
    } catch (error) {
      console.error("更改回退源状态失败:", error);
      showMessage.error(
        error.response?.data?.detail?.error || "更改回退源状态失败",
      );
    } finally {
      loading.value = false;
    }
  }
  async function handleClearCache() {
    if (!checkAuth()) return;
    try {
      await dialogs.confirm(
        "将清除所有仓库与回退源的映射缓存。确定清空？",
        "确认清空缓存",
        {
          confirmButtonText: "清空缓存",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
      loading.value = true;
      await clearFallbackCache(adminStore.token);
      showMessage.success("缓存已清空");
      await loadCacheStats();
    } catch (error) {
      if (error !== "cancel") {
        console.error("清空缓存失败:", error);
        showMessage.error(
          error.response?.data?.detail?.error || "清空缓存失败",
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
      <div className="page-container fallback-page">
        <div className="admin-page-heading">
          <div>
            <h1>回退源</h1>
            <p className="admin-page-description">
              管理外部来源及仓库数据缓存。
            </p>
          </div>
          <Button variant="primary" onClick={_ctx.openCreateDialog}>
            添加来源
          </Button>
        </div>
        <section aria-label="已配置来源">
          <div aria-busy={_ctx.loading}>
            {_ctx.loading && <Loading label="加载中" />}
            <ElTable
              className="admin-fallback-sources-table admin-records"
              data={_ctx.sources}
            >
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
                width={206}
                slots={{
                  default: ({ row }) => (
                    <div className="fallback-row-actions">
                      <Button
                        variant="ghost"
                        onClick={() => _ctx.handleToggleEnabled(row)}
                      >
                        {row.enabled ? "停用" : "启用"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => _ctx.openEditDialog(row)}
                      >
                        编辑
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => _ctx.handleDelete(row)}
                      >
                        删除
                      </Button>
                    </div>
                  ),
                }}
              />
            </ElTable>
          </div>
        </section>
        <section className="admin-data-section">
          <div className="admin-section-heading">
            <h2>来源缓存</h2>
            <Button
              variant="ghost"
              data-tone="danger"
              disabled={_ctx.loading}
              onClick={_ctx.handleClearCache}
            >
              清空缓存
            </Button>
          </div>
          <dl className="admin-metrics">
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
              <StatsCard title={label} value={value} key={label} />
            ))}
          </dl>
        </section>
        <MinaDialog
          title={_ctx.dialogMode === "create" ? "添加回退源" : "编辑回退源"}
          size="lg"
          open={!!_ctx.dialogVisible}
          onOpenChange={(value) => {
            _ctx.dialogVisible = value;
          }}
          busy={!!_ctx.loading}
          footer={
            <>
              <Button
                onClick={() => {
                  _ctx.dialogVisible = false;
                }}
              >
                取消
              </Button>
              <Button
                variant="primary"
                aria-busy={!!_ctx.loading}
                disabled={_ctx.loading}
                onClick={_ctx.handleSubmit}
              >
                {_ctx.loading && <Loading label="" />}
                {_ctx.dialogMode === "create" ? "创建" : "更新"}
              </Button>
            </>
          }
        >
          <div className={"fallback-source-dialog"}>
            <ElForm
              labelPosition="top"
              model={_ctx.formData}
              className="fallback-source-form"
            >
              <FormField label="名称" required>
                <ModelInput
                  aria-label="来源名称"
                  value={_ctx.formData.name}
                  onValueChange={(value) => {
                    _ctx.formData.name = value;
                  }}
                  placeholder="例如 Hugging Face"
                />
              </FormField>
              <FormField label="来源类型">
                <ChoiceField
                  label={"来源类型"}
                  value={_ctx.formData.source_type}
                  onValueChange={(value) => {
                    _ctx.formData.source_type = value;
                  }}
                  options={[
                    { value: "huggingface", label: "Hugging Face" },
                    { value: "kohakuhub", label: "KohakuHub" },
                  ]}
                />
              </FormField>
              <FormField label="URL" required className="fallback-field-wide">
                <ModelInput
                  aria-label="来源 URL"
                  value={_ctx.formData.url}
                  onValueChange={(value) => {
                    _ctx.formData.url = value;
                  }}
                  placeholder="https://huggingface.co"
                />
              </FormField>
              <FormField label="令牌（可选）" className="fallback-field-wide">
                <ModelInput
                  aria-label="来源令牌"
                  type="password"
                  showPassword
                  value={_ctx.formData.token}
                  onValueChange={(value) => {
                    _ctx.formData.token = value;
                  }}
                  placeholder="访问私有仓库时使用的 API 令牌"
                />
              </FormField>
              <FormField label="命名空间">
                <ModelInput
                  aria-label="来源命名空间"
                  value={_ctx.formData.namespace}
                  onValueChange={(value) => {
                    _ctx.formData.namespace = value;
                  }}
                  placeholder="留空表示全局"
                />
              </FormField>
              <FormField label="优先级">
                <NumericField
                  aria-label="来源优先级"
                  min={1}
                  max={1000}
                  value={_ctx.formData.priority}
                  onValueChange={(value) => {
                    _ctx.formData.priority = value;
                  }}
                />
                <p className="fallback-field-help">数值越小，优先级越高。</p>
              </FormField>
              <FormField label="状态">
                <ElSwitch
                  modelValue={_ctx.formData.enabled}
                  onUpdateModelValue={(value) => {
                    _ctx.formData.enabled = value;
                  }}
                  activeText="已启用"
                  inactiveText="已停用"
                />
              </FormField>
            </ElForm>
          </div>
        </MinaDialog>
      </div>
    </AdminLayout>
  );
});
