import { Button, Input, Loading, ScrollArea } from "@eacsu/mina-ui";

import { useCallback, useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import * as api from "@admin/utils/api";
import axios from "axios";
import { dialogs } from "@shared/ui";
import StatsCard, { bytes, count } from "@admin/components/StatsCard";
import dayjs from "dayjs";
import "./operations.css";
type Row = Record<string, unknown>;
const labels: Record<string, string> = {
  health: "依赖健康",
  cache: "L2 缓存",
  sessions: "会话",
  tokens: "访问令牌",
  ssh: "SSH 公钥",
  recovery: "存储恢复",
};
const counters = {
  hits: "命中",
  misses: "未命中",
  errors: "错误",
  set_count: "写入",
  invalidate_count: "失效",
};
function CacheReport({ data }: { data: Row }) {
  const metrics = (data.metrics ?? {}) as Partial<
    Record<keyof typeof counters, Record<string, number>>
  >;
  const memory = (data.memory ?? {}) as Row;
  const keys = Object.keys(counters) as (keyof typeof counters)[];
  const names = Array.from(
    new Set(keys.flatMap((k) => Object.keys(metrics[k] ?? {}))),
  ).sort();
  return (
    <>
      <dl className="admin-metrics">
        <StatsCard title="内存用量" value={bytes(memory.used_memory)}>
          {memory.available
            ? "上限 " +
              (memory.maxmemory === 0 ? "不限" : bytes(memory.maxmemory))
            : "无法读取内存状态"}
        </StatsCard>
        <StatsCard title="已淘汰键" value={count(memory.evicted_keys)} />
        <StatsCard
          title="缓存状态"
          value={memory.available ? "可用" : "不可用"}
        >
          {String(memory.maxmemory_policy || memory.reason || "")}
        </StatsCard>
      </dl>
      {names.length ? (
        <ScrollArea label="缓存统计" className="admin-table-scroll">
          <table className="admin-table cache-metrics admin-compact-table">
            <thead>
              <tr>
                <th>命名空间</th>
                {Object.values(counters).map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((n) => (
                <tr key={n}>
                  <td>{n}</td>
                  {keys.map((k) => (
                    <td data-label={counters[k]} key={k}>
                      {count(metrics[k]?.[n] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      ) : (
        <p className="admin-note">暂无命名空间统计</p>
      )}
      <details>
        <summary>原始数据</summary>
        <pre>{JSON.stringify(data, null, 2)}</pre>
      </details>
    </>
  );
}
export default observer(function Operations() {
  const admin = useAdminStore();
  const [tab, setTab] = useState("health");
  const [data, setData] = useState<Row>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState("");
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    setBusy(true);
    setError("");
    try {
      const token = admin.token;
      let result;
      switch (tab) {
        case "health":
          result = await api.getDependencyHealth(token);
          break;
        case "cache":
          result = await api.getCacheStats(token);
          break;
        case "sessions":
          result = await api.listAdminSessions(token, {
            user: user || undefined,
          });
          break;
        case "tokens":
          result = await api.listAdminTokens(token, {
            user: user || undefined,
          });
          break;
        case "ssh":
          result = await api.listAdminSshKeys(token, {
            user: user || undefined,
          });
          break;
        default:
          result = (
            await axios.get("/admin/api/operations", {
              headers: { "X-Admin-Token": token },
            })
          ).data;
      }
      if (request.current === id) setData(result);
    } catch (e) {
      if (request.current === id)
        setError(e instanceof Error ? e.message : "请求失败");
    } finally {
      if (request.current === id) setBusy(false);
    }
  }, [admin.token, tab, user]);
  useEffect(() => {
    setData({});
    void load();
    return () => {
      request.current++;
    };
  }, [load]);
  const mutate = async (message: string, fn: () => Promise<unknown>) => {
    try {
      await dialogs.confirm(message, "确认操作", {
        confirmButtonText: "确认",
        cancelButtonText: "取消",
        type: "warning",
      });
    } catch {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败");
      setBusy(false);
    }
  };
  const rows = (data[tab === "ssh" ? "ssh_keys" : tab] ||
    data.dependencies ||
    []) as Row[];
  return (
    <AdminLayout>
      <section className="page-container operations-page">
        <header className="admin-page-heading">
          <h1>运行与凭据</h1>
          <Button variant="ghost" disabled={busy} onClick={() => load()}>
            刷新
          </Button>
        </header>
        <nav className="operations-tabs" aria-label="运维功能">
          {Object.entries(labels).map(([key, label]) => (
            <Button
              variant="ghost"
              key={key}
              disabled={busy}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
            </Button>
          ))}
        </nav>
        {error && (
          <div role="alert" className="admin-notice">
            {error}
          </div>
        )}
        <div className="operations-panel" aria-busy={busy}>
          {["sessions", "tokens", "ssh"].includes(tab) && (
            <label className="operations-user">
              按用户名筛选
              <Input
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="全部用户"
              />
            </label>
          )}
          {busy && (
            <p className="admin-note">
              <Loading label="正在读取…" />
            </p>
          )}
          {!!Object.keys(data).length && (
            <>
              {tab === "health" && (
                <ScrollArea label="依赖健康" className="admin-table-scroll">
                  <table className="admin-table admin-compact-table">
                    <thead>
                      <tr>
                        <th>依赖</th>
                        <th>状态</th>
                        <th>延迟</th>
                        <th>说明</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={String(r.name)}>
                          <td>{String(r.name)}</td>
                          <td data-label="状态">
                            {(
                              {
                                ok: "正常",
                                healthy: "正常",
                                down: "不可用",
                                disabled: "未启用",
                                degraded: "降级",
                              } as Record<string, string>
                            )[String(r.status)] ?? String(r.status)}
                          </td>
                          <td data-label="延迟">
                            {r.latency_ms == null
                              ? "—"
                              : String(r.latency_ms) + " ms"}
                          </td>
                          <td>{String(r.detail || r.version || "")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
              )}
              {tab === "cache" && (
                <>
                  <div className="admin-section-heading">
                    <h2>L2 缓存状态</h2>
                    <Button
                      variant="ghost"
                      className="admin-link"
                      disabled={
                        busy || !(data.metrics as Row)?.client_initialized
                      }
                      onClick={() =>
                        mutate("将所有缓存指标计数归零，缓存内容会保留。", () =>
                          api.resetCacheMetrics(admin.token),
                        )
                      }
                    >
                      重置指标计数
                    </Button>
                  </div>
                  <CacheReport data={data} />
                </>
              )}
              {["sessions", "tokens", "ssh"].includes(tab) && (
                <ScrollArea label="用户凭据" className="admin-table-scroll">
                  <table className="admin-table admin-compact-table">
                    <thead>
                      <tr>
                        <th>用户</th>
                        <th>名称 / 标识</th>
                        <th>创建时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={String(r.id)}>
                          <td>{String(r.username || r.user || "")}</td>
                          <td data-label="标识">
                            {String(r.name || r.title || r.id)}
                          </td>
                          <td data-label="创建">
                            {r.created_at
                              ? dayjs(String(r.created_at)).format(
                                  "YYYY-MM-DD HH:mm:ss",
                                )
                              : "—"}
                          </td>
                          <td>
                            <Button
                              variant="ghost"
                              className="admin-link"
                              disabled={busy}
                              onClick={() =>
                                mutate(
                                  "确定撤销这条" + labels[tab] + "记录？",
                                  () =>
                                    tab === "sessions"
                                      ? api.revokeAdminSession(
                                          admin.token,
                                          Number(r.id),
                                        )
                                      : tab === "tokens"
                                        ? api.revokeAdminToken(
                                            admin.token,
                                            Number(r.id),
                                          )
                                        : api.revokeAdminSshKey(
                                            admin.token,
                                            Number(r.id),
                                          ),
                                )
                              }
                            >
                              撤销
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!rows.length && <p>没有匹配的记录。</p>}
                </ScrollArea>
              )}
              {tab === "recovery" && (
                <>
                  <div className="admin-section-heading">
                    <h2>提交与物理清理账本</h2>
                    <Button
                      variant="ghost"
                      className="admin-link"
                      disabled={busy}
                      onClick={() =>
                        mutate("确定重试未完成的存储任务？", () =>
                          axios.post("/admin/api/operations/retry", null, {
                            headers: { "X-Admin-Token": admin.token },
                          }),
                        )
                      }
                    >
                      重试未完成任务
                    </Button>
                  </div>
                  {["writes", "cleanup"].map((kind) => (
                    <div key={kind}>
                      <h3>{kind === "writes" ? "提交发布" : "仓库清理"}</h3>
                      <ScrollArea
                        label="清理账本"
                        className="admin-table-scroll"
                      >
                        <table className="admin-table admin-compact-table">
                          <thead>
                            <tr>
                              <th>仓库</th>
                              <th>任务</th>
                              <th>状态</th>
                              <th>错误类别</th>
                            </tr>
                          </thead>
                          <tbody>
                            {((data[kind] || []) as Row[]).map((r) => (
                              <tr key={String(r.id)}>
                                <td>{String(r.repository)}</td>
                                <td data-label="任务">
                                  <code>{String(r.id).slice(0, 12)}</code>
                                </td>
                                <td data-label="状态">{String(r.state)}</td>
                                <td data-label="错误">
                                  {String(r.error || "—")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!(data[kind] as Row[])?.length && (
                          <p className="admin-note">暂无任务</p>
                        )}
                      </ScrollArea>
                    </div>
                  ))}
                </>
              )}
            </>
          )}{" "}
        </div>
      </section>
    </AdminLayout>
  );
});
