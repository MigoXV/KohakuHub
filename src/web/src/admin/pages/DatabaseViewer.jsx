import { view, bindings, cell, classes, display, each } from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElAlert,
  ElCard,
  ElTag,
  ElButton,
  ElInput,
  ElEmpty,
  ElTable,
  ElTableColumn,
  LoadingMask,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  listDatabaseTables,
  getDatabaseQueryTemplates,
  executeDatabaseQuery,
} from "@admin/utils/api";
import { ElMessage } from "@shared/ui";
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
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to load database tables",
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
      ElMessage.warning("Please enter a SQL query");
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

      // Debug logging
      console.log("Query results:", {
        columns: result.columns,
        columnCount: result.columns.length,
        rowCount: result.count,
        firstRow: result.rows[0],
      });
      if (result.truncated) {
        ElMessage.warning(
          "Results truncated to 1000 rows. Please add LIMIT to your query.",
        );
      } else {
        ElMessage.success(
          `Query executed: ${result.count} rows, ${result.columns.length} columns`,
        );
      }
    } catch (error) {
      console.error("Query execution failed:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Query execution failed",
      );
    } finally {
      executing.value = false;
    }
  }
  function loadTemplate(template) {
    queryText.value = template.sql;
    ElMessage.success(`Loaded template: ${template.name}`);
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
      ElMessage.warning("No results to export");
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
    ElMessage.success("Results exported to CSV");
  }
  function exportJSON() {
    if (!queryResults.value || !queryResults.value.rows) {
      ElMessage.warning("No results to export");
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
    ElMessage.success("Results exported to JSON");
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
      get ElMessage() {
        return ElMessage;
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
      <AdminLayout data-r5532b7c7={""}>
        <div data-r5532b7c7={""} className={classes("page-container")}>
          <div
            data-r5532b7c7={""}
            className={classes("flex justify-between items-center mb-6")}
          >
            <h1
              data-r5532b7c7={""}
              className={classes(
                "text-3xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {" Database Viewer "}
            </h1>
            <ElAlert
              data-r5532b7c7={""}
              type={"warning"}
              closable={false}
              showIcon={true}
            >
              <span data-r5532b7c7={""} className={classes("text-sm")}>
                {"Read-only mode - Only SELECT queries allowed"}
              </span>
            </ElAlert>
          </div>
          <div
            data-r5532b7c7={""}
            className={classes("database-viewer-container")}
          >
            <div data-r5532b7c7={""} className={classes("sidebar-section")}>
              <ElCard
                data-r5532b7c7={""}
                className={classes("mb-4")}
                slots={{
                  header: (__slot) => (
                    <>
                      <div
                        data-r5532b7c7={""}
                        className={classes("flex items-center gap-2")}
                      >
                        <div
                          data-r5532b7c7={""}
                          className={classes("i-carbon-table text-blue-600")}
                        ></div>
                        <span
                          data-r5532b7c7={""}
                          className={classes("font-bold")}
                        >
                          {"Tables"}
                        </span>
                      </div>
                    </>
                  ),
                }}
              >
                <div
                  data-r5532b7c7={""}
                  data-loading={_ctx.loadingTables}
                  className={classes("tables-list")}
                >
                  <>
                    {each(
                      _ctx.tables,
                      (table, ___index) => (
                        <div
                          data-r5532b7c7={""}
                          key={table.name}
                          className={classes([
                            "table-item",
                            {
                              selected: _ctx.selectedTable?.name === table.name,
                            },
                          ])}
                          onClick={(_$event) => {
                            _ctx.selectTable(table);
                          }}
                        >
                          <div
                            data-r5532b7c7={""}
                            className={classes("flex items-center gap-2")}
                          >
                            <div
                              data-r5532b7c7={""}
                              className={classes(
                                "i-carbon-data-table text-gray-600 dark:text-gray-400",
                              )}
                            ></div>
                            <div
                              data-r5532b7c7={""}
                              className={classes("flex-1")}
                            >
                              <div
                                data-r5532b7c7={""}
                                className={classes("flex items-center gap-2")}
                              >
                                <span
                                  data-r5532b7c7={""}
                                  className={classes(
                                    "font-mono text-sm font-semibold",
                                  )}
                                >
                                  {display(table.name)}
                                </span>
                                {_ctx.isReservedKeyword(table.name) ? (
                                  <ElTag
                                    data-r5532b7c7={""}
                                    type={"warning"}
                                    size={"small"}
                                    effect={"plain"}
                                  >
                                    {" use quotes "}
                                  </ElTag>
                                ) : null}
                              </div>
                              <div
                                data-r5532b7c7={""}
                                className={classes(
                                  "text-xs text-gray-500 dark:text-gray-400",
                                )}
                              >
                                {display(table.column_count)}
                                {" columns "}
                              </div>
                            </div>
                          </div>
                        </div>
                      ),
                      undefined,
                    )}
                  </>
                  {_ctx.loadingTables ? <LoadingMask /> : null}
                </div>
              </ElCard>
              <ElCard
                data-r5532b7c7={""}
                slots={{
                  header: (__slot) => (
                    <>
                      <div
                        data-r5532b7c7={""}
                        className={classes("flex items-center gap-2")}
                      >
                        <div
                          data-r5532b7c7={""}
                          className={classes(
                            "i-carbon-template text-green-600",
                          )}
                        ></div>
                        <span
                          data-r5532b7c7={""}
                          className={classes("font-bold")}
                        >
                          {"Templates"}
                        </span>
                      </div>
                    </>
                  ),
                }}
              >
                <div data-r5532b7c7={""} className={classes("templates-list")}>
                  <>
                    {each(
                      _ctx.templates,
                      (template, ___index) => (
                        <div
                          data-r5532b7c7={""}
                          key={template.name}
                          className={classes("template-item")}
                          onClick={(_$event) => {
                            _ctx.loadTemplate(template);
                          }}
                        >
                          <div
                            data-r5532b7c7={""}
                            className={classes("font-semibold text-sm")}
                          >
                            {display(template.name)}
                          </div>
                          <div
                            data-r5532b7c7={""}
                            className={classes("text-xs text-gray-500")}
                          >
                            {display(template.description)}
                          </div>
                        </div>
                      ),
                      undefined,
                    )}
                  </>
                </div>
              </ElCard>
            </div>
            <div data-r5532b7c7={""} className={classes("editor-section")}>
              <ElCard
                data-r5532b7c7={""}
                className={classes("mb-4")}
                slots={{
                  header: (__slot) => (
                    <>
                      <div
                        data-r5532b7c7={""}
                        className={classes("flex justify-between items-center")}
                      >
                        <span
                          data-r5532b7c7={""}
                          className={classes("font-bold")}
                        >
                          {"Query Editor"}
                        </span>
                        <div
                          data-r5532b7c7={""}
                          className={classes("flex gap-2")}
                        >
                          <ElButton
                            data-r5532b7c7={""}
                            size={"small"}
                            onClick={(_$event) => {
                              _ctx.queryText = "";
                            }}
                            icon={"Delete"}
                          >
                            {" Clear "}
                          </ElButton>
                          <ElButton
                            data-r5532b7c7={""}
                            type={"primary"}
                            size={"small"}
                            onClick={_ctx.executeQuery}
                            loading={_ctx.executing}
                            icon={"Play"}
                          >
                            {" Execute Query "}
                          </ElButton>
                        </div>
                      </div>
                    </>
                  ),
                }}
              >
                <ElInput
                  data-r5532b7c7={""}
                  modelValue={_ctx.queryText ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.queryText = $event;
                  }}
                  type={"textarea"}
                  rows={10}
                  placeholder={
                    "Enter your SELECT query here...\n\nExample:\nSELECT * FROM user WHERE is_org = 0 LIMIT 10;"
                  }
                  className={classes("sql-editor")}
                ></ElInput>
                <div data-r5532b7c7={""} className={classes("mt-2 space-y-1")}>
                  <div
                    data-r5532b7c7={""}
                    className={classes(
                      "text-xs text-gray-600 dark:text-gray-400",
                    )}
                  >
                    <div
                      data-r5532b7c7={""}
                      className={classes(
                        "i-carbon-information inline-block mr-1",
                      )}
                    ></div>
                    {
                      " Only SELECT queries allowed. Max 1000 rows. Use LIMIT clause for better performance. "
                    }
                  </div>
                  <div
                    data-r5532b7c7={""}
                    className={classes(
                      "text-xs text-orange-600 dark:text-orange-400",
                    )}
                  >
                    <div
                      data-r5532b7c7={""}
                      className={classes("i-carbon-warning inline-block mr-1")}
                    ></div>
                    <strong data-r5532b7c7={""}>{"Important:"}</strong>
                    {
                      " Use double quotes for table names with reserved keywords: "
                    }
                    <code
                      data-r5532b7c7={""}
                      className={classes(
                        "ml-1 px-1 bg-gray-100 dark:bg-gray-800 rounded",
                      )}
                    >
                      {'SELECT * FROM "user"'}
                    </code>
                  </div>
                </div>
              </ElCard>
              {_ctx.queryResults ? (
                <ElCard
                  data-r5532b7c7={""}
                  slots={{
                    header: (__slot) => (
                      <>
                        <div
                          data-r5532b7c7={""}
                          className={classes(
                            "flex justify-between items-center",
                          )}
                        >
                          <div data-r5532b7c7={""}>
                            <span
                              data-r5532b7c7={""}
                              className={classes("font-bold")}
                            >
                              {"Results"}
                            </span>
                            <ElTag
                              data-r5532b7c7={""}
                              className={classes("ml-2")}
                              type={"info"}
                            >
                              {display(_ctx.queryResults.columns.length)}
                              {" columns "}
                            </ElTag>
                            <ElTag
                              data-r5532b7c7={""}
                              className={classes("ml-2")}
                              type={"success"}
                            >
                              {display(_ctx.queryResults.count)}
                              {" rows "}
                            </ElTag>
                            {_ctx.queryResults.truncated ? (
                              <ElTag
                                data-r5532b7c7={""}
                                className={classes("ml-2")}
                                type={"warning"}
                              >
                                {" Truncated to 1000 "}
                              </ElTag>
                            ) : null}
                          </div>
                          <div
                            data-r5532b7c7={""}
                            className={classes("flex gap-2")}
                          >
                            <ElButton
                              data-r5532b7c7={""}
                              size={"small"}
                              onClick={_ctx.exportCSV}
                              icon={"Download"}
                            >
                              {" Export CSV "}
                            </ElButton>
                            <ElButton
                              data-r5532b7c7={""}
                              size={"small"}
                              onClick={_ctx.exportJSON}
                              icon={"Download"}
                            >
                              {" Export JSON "}
                            </ElButton>
                          </div>
                        </div>
                      </>
                    ),
                  }}
                >
                  {_ctx.queryResults.count === 0 ? (
                    <div
                      data-r5532b7c7={""}
                      className={classes("text-center py-8")}
                    >
                      <ElEmpty
                        data-r5532b7c7={""}
                        description={"Query returned no results"}
                      ></ElEmpty>
                    </div>
                  ) : (
                    <div data-r5532b7c7={""}>
                      <div
                        data-r5532b7c7={""}
                        className={classes("column-info")}
                      >
                        <div data-r5532b7c7={""}>
                          <strong data-r5532b7c7={""}>{"Columns:"}</strong>
                          <span data-r5532b7c7={""}>
                            {display(_ctx.queryResults.columns.join(", "))}
                          </span>
                        </div>
                      </div>
                      <div
                        data-r5532b7c7={""}
                        className={classes("results-table-wrapper")}
                      >
                        <div
                          data-r5532b7c7={""}
                          className={classes("results-table-container")}
                        >
                          <ElTable
                            data-r5532b7c7={""}
                            key={_ctx.queryResults.columns.join(",")}
                            data={_ctx.queryResults.rows}
                            stripe={true}
                            border={true}
                            maxHeight={"500"}
                            fit={true}
                          >
                            <>
                              {each(
                                _ctx.queryResults.columns,
                                (column, ___index) => (
                                  <ElTableColumn
                                    data-r5532b7c7={""}
                                    key={column}
                                    prop={column}
                                    label={column}
                                    minWidth={"120"}
                                    showOverflowTooltip={true}
                                    slots={{
                                      default: ({ row }) => (
                                        <>
                                          <div
                                            data-r5532b7c7={""}
                                            className={classes([
                                              "cell-content",
                                              {
                                                "cell-null":
                                                  row[column] === null,
                                              },
                                            ])}
                                          >
                                            {display(
                                              row[column] !== null
                                                ? row[column]
                                                : "NULL",
                                            )}
                                          </div>
                                        </>
                                      ),
                                    }}
                                  ></ElTableColumn>
                                ),
                                undefined,
                              )}
                            </>
                          </ElTable>
                        </div>
                        {_ctx.queryResults.columns.length > 5 ? (
                          <div
                            data-r5532b7c7={""}
                            className={classes("scroll-hint")}
                          >
                            <div
                              data-r5532b7c7={""}
                              className={classes("i-carbon-arrow-right")}
                            ></div>
                            <span
                              data-r5532b7c7={""}
                              className={classes("text-xs")}
                            >
                              {"Scroll horizontally to see more columns ("}
                              {display(_ctx.queryResults.columns.length)}
                              {" total)"}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                </ElCard>
              ) : (
                <ElEmpty
                  data-r5532b7c7={""}
                  description={"Execute a query to see results"}
                  imageSize={120}
                ></ElEmpty>
              )}
            </div>
          </div>
        </div>
      </AdminLayout>
    </>
  );
});
