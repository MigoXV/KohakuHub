import { useCallback, useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import * as api from "@admin/utils/api";
import axios from "axios";
import "../../hub/features/organizations/organizations.css";
type Row = Record<string, unknown>;
const labels: Record<string, string> = {
  health: "依赖健康",
  cache: "L2 缓存",
  sessions: "会话",
  tokens: "访问令牌",
  ssh: "SSH 公钥",
  recovery: "存储恢复",
};
export default observer(function Operations() {
  const admin = useAdminStore();
  const [tab, setTab] = useState("health");
  const [data, setData] = useState<Row>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState("");
  const load = useCallback(async () => {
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
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "请求失败");
    } finally {
      setBusy(false);
    }
  }, [admin.token, tab, user]);
  useEffect(() => {
    setData({});
    void load();
  }, [load]);
  const mutate = async (fn: () => Promise<unknown>) => {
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
      <section
        className="org-workspace"
        style={{ height: "calc(100dvh - 80px)", paddingTop: 16 }}
      >
        <header className="org-title">
          <div>
            <span className="org-eyebrow">服务运维</span>
            <h1>运行与凭据</h1>
          </div>
          <button disabled={busy} onClick={() => load()}>
            刷新
          </button>
        </header>
        <nav className="org-tabs" aria-label="运维功能">
          {Object.entries(labels).map(([key, label]) => (
            <button
              key={key}
              disabled={busy}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div role={error ? "alert" : "status"} className="org-status">
          {error || (busy ? "正在请求…" : "数据来自当前服务")}
        </div>
        <div className="org-panel">
          {["sessions", "tokens", "ssh"].includes(tab) && (
            <label style={{ maxWidth: 300 }}>
              按用户名筛选
              <input
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="全部用户"
              />
            </label>
          )}
          {tab === "health" && (
            <div className="org-table">
              <table>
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
                      <td>{String(r.status)}</td>
                      <td>{String(r.latency_ms)} ms</td>
                      <td>{String(r.detail || r.version || "")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === "cache" && (
            <>
              <h2>L2 缓存状态</h2>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {JSON.stringify(data, null, 2)}
              </pre>
              <button
                disabled={busy}
                onClick={() => mutate(() => api.resetCacheMetrics(admin.token))}
              >
                重置指标计数
              </button>
            </>
          )}
          {["sessions", "tokens", "ssh"].includes(tab) && (
            <div className="org-table">
              <table>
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
                      <td>{String(r.name || r.title || r.id)}</td>
                      <td>{String(r.created_at || "")}</td>
                      <td>
                        <button
                          disabled={busy}
                          onClick={() =>
                            mutate(() =>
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
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <p>没有匹配的记录。</p>}
            </div>
          )}
          {tab === "recovery" && (
            <>
              <div className="org-section-title">
                <h2>提交与物理清理账本</h2>
                <button
                  disabled={busy}
                  onClick={() =>
                    mutate(() =>
                      axios.post("/admin/api/operations/retry", null, {
                        headers: { "X-Admin-Token": admin.token },
                      }),
                    )
                  }
                >
                  重试未完成任务
                </button>
              </div>
              {["writes", "cleanup"].map((kind) => (
                <div key={kind}>
                  <h3>{kind === "writes" ? "提交发布" : "仓库清理"}</h3>
                  <div className="org-table">
                    <table>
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
                            <td>
                              <code>{String(r.id).slice(0, 12)}</code>
                            </td>
                            <td>{String(r.state)}</td>
                            <td>{String(r.error || "—")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </section>
    </AdminLayout>
  );
});
