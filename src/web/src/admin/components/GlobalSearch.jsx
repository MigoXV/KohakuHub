import { Button, Dialog as MinaDialog } from "@eacsu/mina-ui";

import { showMessage, ModelInput } from "@shared/ui";
import {
  view,
  bindings,
  cell,
  derived,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag } = UI;
import { useAdminStore } from "@admin/stores/admin";
import { globalSearch } from "@admin/utils/api";

import "./GlobalSearch.css";
export default view(function Page_GlobalSearch({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: __expose,
  refs: $refs,
}) {
  const router = $router;
  const adminStore = useAdminStore();
  const dialogVisible = cell(false);
  const searchQuery = cell("");
  const searchResults = cell(null);
  const loading = cell(false);
  const searchDebounceTimer = cell(null);
  const selectedIndex = cell(0);

  // Computed flat list of all results for keyboard navigation
  const flatResults = derived(() => {
    if (!searchResults.value) return [];
    const results = [];

    // Add users
    if (searchResults.value.results.users) {
      searchResults.value.results.users.forEach((user) => {
        results.push({
          type: "user",
          data: user,
          label: user.username,
          sublabel: user.email,
        });
      });
    }

    // Add repositories
    if (searchResults.value.results.repositories) {
      searchResults.value.results.repositories.forEach((repo) => {
        results.push({
          type: "repo",
          data: repo,
          label: repo.full_id,
          sublabel: `${repo.repo_type} • ${repo.owner_username}`,
        });
      });
    }

    // Add commits
    if (searchResults.value.results.commits) {
      searchResults.value.results.commits.forEach((commit) => {
        results.push({
          type: "commit",
          data: commit,
          label: commit.message,
          sublabel: `${commit.username} • ${commit.commit_id.substring(0, 8)}`,
        });
      });
    }
    return results;
  });
  const hasResults = derived(() => {
    return flatResults.value.length > 0;
  });
  function openDialog() {
    dialogVisible.value = true;
    searchQuery.value = "";
    searchResults.value = null;
    selectedIndex.value = 0;
  }
  function closeDialog() {
    dialogVisible.value = false;
    searchQuery.value = "";
    searchResults.value = null;
  }
  async function performSearch() {
    if (!searchQuery.value || searchQuery.value.length < 2) {
      searchResults.value = null;
      return;
    }
    loading.value = true;
    try {
      searchResults.value = await globalSearch(
        adminStore.token,
        searchQuery.value,
        ["users", "repos", "commits"],
        10,
      );
      selectedIndex.value = 0; // Reset selection
    } catch (error) {
      console.error("Search failed:", error);
      showMessage.error("搜索失败，请重试。");
    } finally {
      loading.value = false;
    }
  }
  function handleSearchInput() {
    // Clear existing timer
    if (searchDebounceTimer.value) {
      clearTimeout(searchDebounceTimer.value);
    }

    // Set new timer - wait 300ms after last input before searching
    searchDebounceTimer.value = setTimeout(() => {
      performSearch();
    }, 300);
  }
  function handleKeyDown(event) {
    if (!hasResults.value) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      selectedIndex.value = Math.min(
        selectedIndex.value + 1,
        flatResults.value.length - 1,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      selectedIndex.value = Math.max(selectedIndex.value - 1, 0);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (flatResults.value[selectedIndex.value]) {
        handleSelectResult(flatResults.value[selectedIndex.value]);
      }
    }
  }
  function handleSelectResult(result) {
    closeDialog();
    switch (result.type) {
      case "user":
        router.push(`/users`);

        break;
      case "repo":
        router.push(`/repositories`);
        break;
      case "commit":
        router.push(`/commits`);
        break;
    }
  }
  function getIcon(type) {
    switch (type) {
      case "user":
        return "i-carbon-user";
      case "repo":
        return "i-carbon-data-base";
      case "commit":
        return "i-carbon-version";
      default:
        return "i-carbon-search";
    }
  }
  function getTypeColor(type) {
    switch (type) {
      case "user":
        return "primary";
      case "repo":
        return "success";
      case "commit":
        return "warning";
      default:
        return "info";
    }
  }

  // Keyboard shortcut handler
  function handleGlobalKeyDown(event) {
    // Ctrl+K or Cmd+K
    if ((event.ctrlKey || event.metaKey) && event.key === "k") {
      event.preventDefault();
      openDialog();
    }
  }
  __life.onMount(() => {
    window.addEventListener("keydown", handleGlobalKeyDown);
  });
  __life.onDispose(() => {
    window.removeEventListener("keydown", handleGlobalKeyDown);
    if (searchDebounceTimer.value) {
      clearTimeout(searchDebounceTimer.value);
    }
  });

  // Watch dialog visibility to focus input
  __life.observe(dialogVisible, (newVal) => {
    if (newVal) {
      setTimeout(() => {
        const input = document.querySelector(".global-search-input input");
        if (input) input.focus();
      }, 100);
    }
  });

  // Expose openDialog for parent components
  __expose({
    openDialog,
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get dialogVisible() {
        return dialogVisible;
      },
      get searchQuery() {
        return searchQuery;
      },
      get searchResults() {
        return searchResults;
      },
      get loading() {
        return loading;
      },
      get searchDebounceTimer() {
        return searchDebounceTimer;
      },
      get selectedIndex() {
        return selectedIndex;
      },
      get flatResults() {
        return flatResults;
      },
      get hasResults() {
        return hasResults;
      },
      get openDialog() {
        return openDialog;
      },
      get closeDialog() {
        return closeDialog;
      },
      get performSearch() {
        return performSearch;
      },
      get handleSearchInput() {
        return handleSearchInput;
      },
      get handleKeyDown() {
        return handleKeyDown;
      },
      get handleSelectResult() {
        return handleSelectResult;
      },
      get getIcon() {
        return getIcon;
      },
      get getTypeColor() {
        return getTypeColor;
      },
      get handleGlobalKeyDown() {
        return handleGlobalKeyDown;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get globalSearch() {
        return globalSearch;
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
    <>
      <MinaDialog
        title={"全局搜索"}
        size="lg"
        open={!!_ctx.dialogVisible}
        onOpenChange={($event) => {
          _ctx.dialogVisible = $event;
          if (!$event) _ctx.closeDialog();
        }}
        footer={
          <Button
            onClick={() => {
              _ctx.dialogVisible = false;
            }}
          >
            关闭
          </Button>
        }
      >
        <div className={classes("global-search-dialog")}>
          <div data-r0dcaf1dd={""} className={classes("search-container")}>
            <ModelInput
              data-r0dcaf1dd={""}
              value={_ctx.searchQuery ?? undefined}
              onValueChange={($event) => {
                _ctx.searchQuery = $event;
              }}
              placeholder={"搜索用户、仓库与提交…"}
              clearable={true}
              onInput={_ctx.handleSearchInput}
              onKeyDown={_ctx.handleKeyDown}
              className={classes("global-search-input")}
              slots={{
                prefix: (__slot) => (
                  <>
                    <div
                      data-r0dcaf1dd={""}
                      className={classes("i-carbon-search text-xl text-muted")}
                    ></div>
                  </>
                ),
                suffix: (__slot) => (
                  <>
                    <div
                      data-r0dcaf1dd={""}
                      className={classes("flex items-center gap-2")}
                    >
                      {_ctx.loading ? (
                        <span
                          data-r0dcaf1dd={""}
                          className={classes(
                            "i-carbon-circle-dash animate-spin text-muted",
                          )}
                        ></span>
                      ) : null}
                      <ElTag
                        data-r0dcaf1dd={""}
                        size={"small"}
                        effect={"plain"}
                      >
                        {"Ctrl+K"}
                      </ElTag>
                    </div>
                  </>
                ),
              }}
            />
            {_ctx.searchQuery && _ctx.searchQuery.length >= 2 ? (
              <div data-r0dcaf1dd={""} className={classes("results-container")}>
                {_ctx.loading ? (
                  <div
                    data-r0dcaf1dd={""}
                    className={classes("text-center py-8 text-muted")}
                  >
                    <div
                      data-r0dcaf1dd={""}
                      className={classes(
                        "i-carbon-circle-dash animate-spin text-2xl mb-2",
                      )}
                    ></div>
                    <p data-r0dcaf1dd={""}>{"搜索中…"}</p>
                  </div>
                ) : !_ctx.hasResults ? (
                  <div
                    data-r0dcaf1dd={""}
                    className={classes("text-center py-8 text-muted")}
                  >
                    <div
                      data-r0dcaf1dd={""}
                      className={classes(
                        "i-carbon-search-locate text-3xl mb-2",
                      )}
                    ></div>
                    <p data-r0dcaf1dd={""}>
                      {"没有找到匹配结果：“"}
                      {display(_ctx.searchQuery)}
                      {'"'}
                    </p>
                  </div>
                ) : (
                  <div data-r0dcaf1dd={""} className={classes("results-list")}>
                    {_ctx.searchResults?.results?.users &&
                    _ctx.searchResults.results.users.length > 0 ? (
                      <div
                        data-r0dcaf1dd={""}
                        className={classes("result-section")}
                      >
                        <div
                          data-r0dcaf1dd={""}
                          className={classes("section-header")}
                        >
                          <div
                            data-r0dcaf1dd={""}
                            className={classes("i-carbon-user text-accent")}
                          ></div>
                          <span data-r0dcaf1dd={""}>
                            {"用户（"}
                            {display(_ctx.searchResults.results.users.length)}
                            {")"}
                          </span>
                        </div>
                        <>
                          {each(
                            _ctx.searchResults.results.users,
                            (user, _idx) => (
                              <div
                                data-r0dcaf1dd={""}
                                key={`user-${user.id}`}
                                className={classes([
                                  "result-item",
                                  {
                                    selected:
                                      _ctx.flatResults[_ctx.selectedIndex]
                                        ?.type === "user" &&
                                      _ctx.flatResults[_ctx.selectedIndex]?.data
                                        .id === user.id,
                                  },
                                ])}
                                onClick={(_$event) => {
                                  _ctx.handleSelectResult({
                                    type: "user",
                                    data: user,
                                    label: user.username,
                                    sublabel: user.email,
                                  });
                                }}
                              >
                                <div
                                  data-r0dcaf1dd={""}
                                  className={classes(
                                    "i-carbon-user text-accent",
                                  )}
                                ></div>
                                <div
                                  data-r0dcaf1dd={""}
                                  className={classes("result-content")}
                                >
                                  <div
                                    data-r0dcaf1dd={""}
                                    className={classes("result-label")}
                                  >
                                    {display(user.username)}
                                  </div>
                                  <div
                                    data-r0dcaf1dd={""}
                                    className={classes("result-sublabel")}
                                  >
                                    {display(user.email)}
                                  </div>
                                </div>
                                {user.email_verified ? (
                                  <ElTag
                                    data-r0dcaf1dd={""}
                                    type={"success"}
                                    size={"small"}
                                    effect={"plain"}
                                  >
                                    {" 已验证 "}
                                  </ElTag>
                                ) : null}
                              </div>
                            ),
                            undefined,
                          )}
                        </>
                      </div>
                    ) : null}
                    {_ctx.searchResults?.results?.repositories &&
                    _ctx.searchResults.results.repositories.length > 0 ? (
                      <div
                        data-r0dcaf1dd={""}
                        className={classes("result-section")}
                      >
                        <div
                          data-r0dcaf1dd={""}
                          className={classes("section-header")}
                        >
                          <div
                            data-r0dcaf1dd={""}
                            className={classes(
                              "i-carbon-data-base text-accent",
                            )}
                          ></div>
                          <span data-r0dcaf1dd={""}>
                            {"仓库（"}
                            {display(
                              _ctx.searchResults.results.repositories.length,
                            )}
                            {")"}
                          </span>
                        </div>
                        <>
                          {each(
                            _ctx.searchResults.results.repositories,
                            (repo, ___index) => (
                              <div
                                data-r0dcaf1dd={""}
                                key={`repo-${repo.id}`}
                                className={classes([
                                  "result-item",
                                  {
                                    selected:
                                      _ctx.flatResults[_ctx.selectedIndex]
                                        ?.type === "repo" &&
                                      _ctx.flatResults[_ctx.selectedIndex]?.data
                                        .id === repo.id,
                                  },
                                ])}
                                onClick={(_$event) => {
                                  _ctx.handleSelectResult({
                                    type: "repo",
                                    data: repo,
                                    label: repo.full_id,
                                    sublabel: `${repo.repo_type} • ${repo.owner_username}`,
                                  });
                                }}
                              >
                                <div
                                  data-r0dcaf1dd={""}
                                  className={classes(
                                    "i-carbon-data-base text-accent",
                                  )}
                                ></div>
                                <div
                                  data-r0dcaf1dd={""}
                                  className={classes("result-content")}
                                >
                                  <div
                                    data-r0dcaf1dd={""}
                                    className={classes("result-label")}
                                  >
                                    {display(repo.full_id)}
                                  </div>
                                  <div
                                    data-r0dcaf1dd={""}
                                    className={classes("result-sublabel")}
                                  >
                                    {display(repo.repo_type)}
                                    {" • "}
                                    {display(repo.owner_username)}
                                  </div>
                                </div>
                                {repo.private ? (
                                  <ElTag
                                    data-r0dcaf1dd={""}
                                    type={"warning"}
                                    size={"small"}
                                    effect={"plain"}
                                  >
                                    {" 私有 "}
                                  </ElTag>
                                ) : null}
                              </div>
                            ),
                            undefined,
                          )}
                        </>
                      </div>
                    ) : null}
                    {_ctx.searchResults?.results?.commits &&
                    _ctx.searchResults.results.commits.length > 0 ? (
                      <div
                        data-r0dcaf1dd={""}
                        className={classes("result-section")}
                      >
                        <div
                          data-r0dcaf1dd={""}
                          className={classes("section-header")}
                        >
                          <div
                            data-r0dcaf1dd={""}
                            className={classes("i-carbon-version text-accent")}
                          ></div>
                          <span data-r0dcaf1dd={""}>
                            {"提交（"}
                            {display(_ctx.searchResults.results.commits.length)}
                            {")"}
                          </span>
                        </div>
                        <>
                          {each(
                            _ctx.searchResults.results.commits,
                            (commit, ___index) => (
                              <div
                                data-r0dcaf1dd={""}
                                key={`commit-${commit.id}`}
                                className={classes([
                                  "result-item",
                                  {
                                    selected:
                                      _ctx.flatResults[_ctx.selectedIndex]
                                        ?.type === "commit" &&
                                      _ctx.flatResults[_ctx.selectedIndex]?.data
                                        .id === commit.id,
                                  },
                                ])}
                                onClick={(_$event) => {
                                  _ctx.handleSelectResult({
                                    type: "commit",
                                    data: commit,
                                    label: commit.message,
                                    sublabel: `${commit.username} • ${commit.commit_id.substring(0, 8)}`,
                                  });
                                }}
                              >
                                <div
                                  data-r0dcaf1dd={""}
                                  className={classes(
                                    "i-carbon-version text-accent",
                                  )}
                                ></div>
                                <div
                                  data-r0dcaf1dd={""}
                                  className={classes("result-content")}
                                >
                                  <div
                                    data-r0dcaf1dd={""}
                                    className={classes("result-label")}
                                  >
                                    {display(commit.message)}
                                  </div>
                                  <div
                                    data-r0dcaf1dd={""}
                                    className={classes("result-sublabel")}
                                  >
                                    {display(commit.username)}
                                    {" • "}
                                    {display(commit.commit_id.substring(0, 8))}
                                    {" • "}
                                    {display(commit.repo_full_id)}
                                  </div>
                                </div>
                              </div>
                            ),
                            undefined,
                          )}
                        </>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ) : (
              <div data-r0dcaf1dd={""} className={classes("hint-text")}>
                <h3>搜索 KohakuHub</h3>
                <p data-r0dcaf1dd={""}>{"输入至少 2 个字符开始搜索。"}</p>
                <p data-r0dcaf1dd={""} className={classes("text-xs mt-2")}>
                  <kbd data-r0dcaf1dd={""}>{"↑"}</kbd>

                  <kbd data-r0dcaf1dd={""}>{"↓"}</kbd>
                  {" 切换　"}
                  <kbd data-r0dcaf1dd={""}>{"Enter"}</kbd>
                  {" 打开　"}
                  <kbd data-r0dcaf1dd={""}>{"Esc"}</kbd>
                  {" 关闭 "}
                </p>
              </div>
            )}
          </div>
        </div>
      </MinaDialog>
    </>
  );
});
