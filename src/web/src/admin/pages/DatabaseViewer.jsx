import { Button, Loading } from "@eacsu/mina-ui";
import { showMessage, ModelInput } from "@shared/ui";
import { view, bindings, cell } from "@shared/state";
import * as UI from "@shared/ui";
const { ElTable, ElTableColumn } = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  listDatabaseTables,
  getDatabaseQueryTemplates,
  executeDatabaseQuery,
} from "@admin/utils/api";

import "./DatabaseViewer.css";
export default view(function Page_DatabaseViewer({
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
  const tables = cell([]);
  const templates = cell([]);
  const queryText = cell("");
  const queryResults = cell(null);
  const loadingTables = cell(false);
  const executing = cell(false);
  const selectedTable = cell(null);

  // PostgreSQL reserved keywords that need quoting
  const reservedKeywords = [
    "user",
    "session",
    "commit",
    "table",
    "index",
    "group",
    "order",
  ];
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function loadTables() {
    if (!checkAuth()) return;
    loadingTables.value = true;
    try {
      const response = await listDatabaseTables(adminStore.token);
      tables.value = response.tables || [];
    } catch (error) {
      console.error("Failed to load tables:", error);
      showMessage.error(
        error.response?.data?.detail?.error || "加载数据库表失败",
      );
    } finally {
      loadingTables.value = false;
    }
  }
  async function loadTemplates() {
    if (!checkAuth()) return;
    try {
      const response = await getDatabaseQueryTemplates(adminStore.token);
      templates.value = response.templates || [];
    } catch (error) {
      console.error("Failed to load templates:", error);
    }
  }
  async function executeQuery() {
    if (!checkAuth()) return;
    if (!queryText.value || queryText.value.trim().length === 0) {
      showMessage.warning("请输入 SQL 查询");
      return;
    }
    executing.value = true;
    queryResults.value = null;
    try {
      const result = await executeDatabaseQuery(
        adminStore.token,
        queryText.value,
      );
      queryResults.value = result;

      if (result.truncated) {
        showMessage.warning(
          "结果已截取前 1000 行，请使用 LIMIT 缩小查询范围。",
        );
      } else {
        showMessage.success(
          `查询成功，共 ${result.count} 行，${result.columns.length} 列`,
        );
      }
    } catch (error) {
      showMessage.error(error.response?.data?.detail?.error || "查询失败");
    } finally {
      executing.value = false;
    }
  }
  function loadTemplate(template) {
    queryText.value = template.sql;
    showMessage.success(`已载入模板「${template.name}」`);
  }
  function selectTable(table) {
    selectedTable.value = table;
    // Quote table name to handle reserved keywords (e.g., "user")
    queryText.value = `SELECT * FROM "${table.name}" LIMIT 100;`;
  }
  function isReservedKeyword(tableName) {
    return reservedKeywords.includes(tableName.toLowerCase());
  }
  function exportCSV() {
    if (!queryResults.value || !queryResults.value.rows) {
      showMessage.warning("暂无可导出的结果");
      return;
    }
    const { columns, rows } = queryResults.value;

    // Build CSV
    const csv = [
      columns.join(","),
      // Header
      ...rows.map((row) =>
        columns.map((col) => JSON.stringify(row[col] ?? "")).join(","),
      ),
    ].join("\n");

    // Download
    const blob = new Blob([csv], {
      type: "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `query_results_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showMessage.success("结果已导出为 CSV");
  }
  function exportJSON() {
    if (!queryResults.value || !queryResults.value.rows) {
      showMessage.warning("暂无可导出的结果");
      return;
    }
    const json = JSON.stringify(queryResults.value.rows, null, 2);

    // Download
    const blob = new Blob([json], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `query_results_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showMessage.success("结果已导出为 JSON");
  }
  __life.onMount(() => {
    loadTables();
    loadTemplates();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get tables() {
        return tables;
      },
      get templates() {
        return templates;
      },
      get queryText() {
        return queryText;
      },
      get queryResults() {
        return queryResults;
      },
      get loadingTables() {
        return loadingTables;
      },
      get executing() {
        return executing;
      },
      get selectedTable() {
        return selectedTable;
      },
      get reservedKeywords() {
        return reservedKeywords;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadTables() {
        return loadTables;
      },
      get loadTemplates() {
        return loadTemplates;
      },
      get executeQuery() {
        return executeQuery;
      },
      get loadTemplate() {
        return loadTemplate;
      },
      get selectTable() {
        return selectTable;
      },
      get isReservedKeyword() {
        return isReservedKeyword;
      },
      get exportCSV() {
        return exportCSV;
      },
      get exportJSON() {
        return exportJSON;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get listDatabaseTables() {
        return listDatabaseTables;
      },
      get getDatabaseQueryTemplates() {
        return getDatabaseQueryTemplates;
      },
      get executeDatabaseQuery() {
        return executeDatabaseQuery;
      },
      get showMessage() {
        return showMessage;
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
      <div className="page-container database-page">
        <div className="admin-page-heading">
          <div>
            <h1>数据库查询</h1>
            <p className="admin-page-description">
              只读 SQL 查询，仅支持 SELECT，最多返回 1,000 行。
            </p>
          </div>
        </div>
        <div className="database-workspace">
          <section className="database-main" aria-label="查询编辑器">
            <label className="database-query-label" htmlFor="sql-query">
              SQL 查询
            </label>
            <ModelInput
              id="sql-query"
              aria-label="SQL 查询"
              type="textarea"
              rows={7}
              placeholder={'SELECT * FROM "user" LIMIT 100;'}
              value={_ctx.queryText}
              onValueChange={(value) => {
                _ctx.queryText = value;
              }}
            />
            <div className="database-query-actions">
              <Button
                variant="primary"
                aria-busy={!!_ctx.executing}
                disabled={_ctx.executing}
                onClick={_ctx.executeQuery}
              >
                {_ctx.executing && <Loading label="" />}
                执行查询
              </Button>
              <Button
                onClick={() => {
                  _ctx.queryText = "";
                  _ctx.queryResults = null;
                }}
              >
                清空
              </Button>
            </div>
            <p className="database-query-help">
              保留字表名请使用双引号，例如 <code>{'SELECT * FROM "user"'}</code>
              。
            </p>
            {_ctx.queryResults ? (
              <section className="database-results" aria-label="查询结果">
                <div className="database-result-heading">
                  <h2>
                    查询结果{" "}
                    <small>
                      {_ctx.queryResults.count} 行 ·{" "}
                      {_ctx.queryResults.columns.length} 列
                      {_ctx.queryResults.truncated ? " · 已截取前 1000 行" : ""}
                    </small>
                  </h2>
                  <div>
                    <Button onClick={_ctx.exportCSV}>导出 CSV</Button>
                    <Button onClick={_ctx.exportJSON}>导出 JSON</Button>
                  </div>
                </div>
                {_ctx.queryResults.count ? (
                  <ElTable data={_ctx.queryResults.rows} maxHeight={500}>
                    {_ctx.queryResults.columns.map((column) => (
                      <ElTableColumn
                        key={column}
                        prop={column}
                        label={column}
                        minWidth={120}
                        slots={{
                          default: ({ row }) => (
                            <code>
                              {row[column] === null
                                ? "NULL"
                                : typeof row[column] === "object"
                                  ? JSON.stringify(row[column])
                                  : String(row[column] ?? "")}
                            </code>
                          ),
                        }}
                      />
                    ))}
                  </ElTable>
                ) : (
                  <div className="admin-empty-panel">
                    <h3>查询没有返回结果</h3>
                    <p>调整查询条件后重试。</p>
                  </div>
                )}
              </section>
            ) : (
              <div className="admin-empty-panel database-empty">
                <h3>运行查询以查看结果</h3>
                <p>选择模板，或输入只读 SQL 查询。</p>
              </div>
            )}
          </section>
          <aside className="database-assist" aria-label="数据库参考">
            <section>
              <h2>数据表</h2>
              {_ctx.loadingTables && <Loading label="加载中" />}
              {_ctx.tables.length ? (
                <ul>
                  {_ctx.tables.map((table) => (
                    <li key={table.name}>
                      <Button
                        variant="ghost"
                        className={
                          _ctx.selectedTable?.name === table.name
                            ? "is-selected"
                            : ""
                        }
                        onClick={() => _ctx.selectTable(table)}
                      >
                        <span>{table.name}</span>
                        <small>{table.row_count ?? table.count ?? ""}</small>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="database-helper-empty">暂无数据表</p>
              )}
            </section>
            <section>
              <h2>模板</h2>
              {_ctx.templates.length ? (
                <ul>
                  {_ctx.templates.map((template) => (
                    <li key={template.name}>
                      <Button
                        variant="ghost"
                        onClick={() => _ctx.loadTemplate(template)}
                      >
                        <span>
                          {template.name}
                          {template.description && (
                            <small className="database-template-description">
                              {template.description}
                            </small>
                          )}
                        </span>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="database-helper-empty">暂无查询模板</p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
});
