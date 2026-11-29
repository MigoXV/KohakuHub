import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { DesignIcon } from "@shared/DesignIcon";
import { ElDialog } from "@shared/ui";
import AccountAvatar from "@/components/profile/AccountAvatar";
import api from "@/utils/api";
import { formatHumanReadable } from "@/utils/safetensors";
import { useAuthStore } from "@/stores/auth";
import {
  DiscoveryFilters,
  dimensions,
  formatCount,
  labelFor,
} from "./DiscoveryFilters";
import "./DiscoveryPage.css";
import "./ResourceDirectory.css";

const sorts = [
  ["updated", "最近更新"],
  ["created", "最近创建"],
  ["downloads", "最多下载"],
  ["likes", "最多喜欢"],
];
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

function validInteger(value, minimum) {
  if (!value || !/^\d+$/.test(value)) return false;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= minimum;
}

function queryFor(kind, locationParams) {
  const params = new URLSearchParams();
  const search = locationParams.get("search")?.trim().slice(0, 200);
  if (search) params.set("search", search);
  const sort = locationParams.get("sort");
  if (sorts.some(([key]) => key === sort)) params.set("sort", sort);
  const page = locationParams.get("page");
  if (validInteger(page, 1) && Number(page) <= 1000000)
    params.set("page", page);
  for (const [dimension] of dimensions[kind]) {
    const options = new Set(
      locationParams
        .getAll(dimension)
        .map((value) => value.trim().toLowerCase())
        .filter((value) => value && value.length <= 96),
    );
    for (const value of [...options].slice(0, 32))
      params.append(dimension, value);
  }
  for (const edge of ["min_size", "max_size"]) {
    const number = locationParams.get(edge);
    if (validInteger(number, 0)) params.set(edge, number);
  }
  if (
    params.has("min_size") &&
    params.has("max_size") &&
    Number(params.get("min_size")) > Number(params.get("max_size"))
  ) {
    params.delete("max_size");
  }
  return params;
}

function ResourceCard({ repo, kind }) {
  const model = kind === "models";
  const fields = repo.metadata || {};
  const summary = fields.task?.[0]
    ? labelFor("task", fields.task[0])
    : fields[model ? "library" : "format"]?.[0];
  const date = repo.updated_at && new Date(repo.updated_at);
  const sizeLabel = model ? "参数" : "行";
  const config = repo.dataset_config
    ? "（" + repo.dataset_config + " 配置）"
    : "";
  const title = repo.id.replace("/", " / ");
  return (
    <li>
      <Link
        to={
          "/" +
          kind +
          "/" +
          repo.id.split("/").map(encodeURIComponent).join("/")
        }
        className="discovery-card"
        title={title}
        aria-label={repo.id + (repo.private ? "，私有" : "")}
      >
        <div className="discovery-card-title">
          <AccountAvatar namespace={repo.author || repo.id.split("/")[0]} loading="lazy" />
          <span className="discovery-card-name">{title}</span>
          {repo.private && <span className="discovery-card-private">私有</span>}
        </div>
        <div className="discovery-card-meta">
          <div className="discovery-card-description">
            {summary && (
              <span className="discovery-card-topic" title={summary}>
                {summary}
              </span>
            )}
            {repo.size != null && (
              <span
                className="discovery-card-size"
                title={
                  repo.size.toLocaleString("zh-CN") + " " + sizeLabel + config
                }
              >
                {model ? formatHumanReadable(repo.size) : formatCount(repo.size)} {sizeLabel}
                {repo.dataset_config ? "（配置）" : ""}
              </span>
            )}
          </div>
          <div className="discovery-card-stats">
            {date && !Number.isNaN(date.getTime()) && (
              <time dateTime={date.toISOString()} title="最近更新">
                {dateFormat.format(date)}
              </time>
            )}
            <span
              className="discovery-stat discovery-stat-downloads"
              title={"下载 " + repo.downloads.toLocaleString("zh-CN")}
            >
              <DesignIcon name="resultDownload" />
              {formatCount(repo.downloads)}
            </span>
            <span
              className="discovery-stat discovery-stat-likes"
              title={"喜欢 " + repo.likes.toLocaleString("zh-CN")}
            >
              <DesignIcon name="resultLike" />
              {formatCount(repo.likes)}
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export default observer(function DiscoveryPage({ kind }) {
  const title = kind === "models" ? "模型" : "数据集";
  const type = kind === "models" ? "model" : "dataset";
  const auth = useAuthStore();
  const account = auth.isAuthenticated ? auth.username : null;
  const location = useLocation();
  const [locationParams, setParams] = useSearchParams();
  const params = queryFor(kind, locationParams);
  const requestQuery = params.toString();
  const searchField = useRef(null);
  const [data, setData] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const result = data?.account === account ? data.result : null;
  const count =
    dimensions[kind].reduce(
      (n, [field]) => n + params.getAll(field).length,
      0,
    ) + Number(params.has("min_size") || params.has("max_size"));

  useEffect(() => {
    if (new URLSearchParams(location.search).get("focus") === "search") {
      searchField.current?.focus({ preventScroll: true });
    }
  }, [location.key, location.search]);

  useEffect(() => {
    const controller = new AbortController();
    setFetching(true);
    setFailed(false);
    const timer = setTimeout(async () => {
      try {
        const response = await api.get("/api/discovery/" + kind, {
          params: new URLSearchParams(requestQuery),
          signal: controller.signal,
        });
        if (!controller.signal.aborted)
          setData({ account, result: response.data });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setFetching(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, requestQuery, account, attempt]);

  useEffect(() => {
    if (!filterOpen) return;
    const desktop = matchMedia("(min-width: 1100px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setFilterOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [filterOpen]);

  function change(update, { replace = false, keepPage = false } = {}) {
    const next = new URLSearchParams(params);
    if (!keepPage) next.delete("page");
    update(next);
    setParams(next, { replace, preventScrollReset: true });
  }

  function toggle(field, value) {
    change((next) => {
      const options = next.getAll(field);
      next.delete(field);
      const updated = options.includes(value)
        ? options.filter((item) => item !== value)
        : [...options, value];
      for (const option of updated.slice(0, 32)) next.append(field, option);
    });
  }

  function updateRange(low, high, replace = false) {
    change(
      (next) => {
        for (const [edge, number] of [
          ["min_size", low],
          ["max_size", high],
        ]) {
          if (number === null) next.delete(edge);
          else next.set(edge, String(number));
        }
      },
      { replace },
    );
  }

  function clearFilters() {
    change((next) => {
      for (const [field] of dimensions[kind]) next.delete(field);
      next.delete("min_size");
      next.delete("max_size");
    });
  }

  const filters = {
    kind,
    params,
    result,
    selected: count,
    onToggle: toggle,
    onRange: updateRange,
    onReset: clearFilters,
  };
  const pages = result ? Math.ceil(result.total / result.page_size) : 0;
  function goToPage(number) {
    change((next) => next.set("page", String(number)), { keepPage: true });
    document
      .querySelector(".hub-discovery-title")
      ?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="container-main resource-directory hub-discovery">
      <aside className="hub-discovery-sidebar" aria-label={title + "筛选"}>
        <h2>筛选</h2>
        <DiscoveryFilters {...filters} />
      </aside>
      <section
        className="hub-discovery-results"
        aria-labelledby="hub-discovery-title"
      >
        <div className="resource-directory-toolbar">
          <div className="hub-discovery-title">
            <h1 id="hub-discovery-title">{title}</h1>
            {result && !failed && (
              <span aria-live="polite">
                {result.total.toLocaleString("zh-CN")} 个结果
              </span>
            )}
          </div>
          <label className="hub-discovery-search">
            <DesignIcon name="search" />
            <input
              ref={searchField}
              type="text"
              aria-label={"搜索" + title}
              placeholder={"按名称搜索" + title}
              maxLength={200}
              value={locationParams.get("search") || ""}
              onChange={(event) => {
                const value = event.target.value;
                change(
                  (next) => {
                    if (value) next.set("search", value);
                    else next.delete("search");
                  },
                  { replace: true },
                );
              }}
            />
          </label>
          <div className="resource-directory-actions hub-discovery-actions">
            <button
              type="button"
              className="hub-discovery-filter-trigger"
              onClick={() => setFilterOpen(true)}
            >
              <span className="i-carbon-filter" aria-hidden="true" />
              筛选{count ? " " + count : ""}
            </button>
            <select
              aria-label="排序方式"
              value={params.get("sort") || "updated"}
              onChange={(event) =>
                change((next) => next.set("sort", event.target.value))
              }
            >
              {sorts.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
            <Link
              className="resource-directory-create"
              to={"/new?type=" + type}
            >
              新建{title}
            </Link>
          </div>
        </div>
        <div className="hub-discovery-content" aria-busy={fetching}>
          {failed ? (
            <div className="resource-directory-state" role="alert">
              <p>加载{title}失败。</p>
              <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                重试
              </button>
            </div>
          ) : !result && fetching ? (
            <div className="resource-directory-state" role="status">
              正在加载{title}…
            </div>
          ) : result?.items?.length ? (
            <ul className="discovery-grid">
              {result.items.map((repo) => (
                <ResourceCard key={repo.id} repo={repo} kind={kind} />
              ))}
            </ul>
          ) : (
            <div className="resource-directory-state">
              <p>
                {count || params.has("search")
                  ? "没有符合条件的" + title
                  : "暂无" + title}
              </p>
              {count > 0 && (
                <button type="button" onClick={clearFilters}>
                  清除筛选
                </button>
              )}
            </div>
          )}
        </div>
        {!failed && pages > 1 && (
          <nav className="hub-discovery-pagination" aria-label={title + "分页"}>
            <button
              type="button"
              disabled={fetching || result.page <= 1}
              onClick={() => goToPage(result.page - 1)}
            >
              上一页
            </button>
            <span>
              {result.page} / {pages}
            </span>
            <button
              type="button"
              disabled={fetching || result.page >= pages}
              onClick={() => goToPage(result.page + 1)}
            >
              下一页
            </button>
          </nav>
        )}
      </section>
      <ElDialog
        modelValue={filterOpen}
        title={title + "筛选"}
        className="hub-discovery-filter-dialog"
        width="420px"
        onUpdateModelValue={setFilterOpen}
        slots={{
          footer: () => (
            <button
              className="discovery-filter-done"
              type="button"
              onClick={() => setFilterOpen(false)}
            >
              查看结果
            </button>
          ),
        }}
      >
        {filterOpen && <DiscoveryFilters {...filters} />}
      </ElDialog>
    </div>
  );
});
