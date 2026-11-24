import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { useAuthStore } from "@/stores/auth";
import { organizations, message, roleLabel, type Organization } from "./api";
import "./organizations.css";

export const Directory = observer(function Directory() {
  const auth = useAuthStore();
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Organization[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    organizations
      .list(search, controller.signal)
      .then(setRows)
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [search]);
  return (
    <section className="org-workspace">
      <header className="org-title">
        <div>
          <span className="org-eyebrow">协作空间</span>
          <h1>组织</h1>
        </div>
        {auth.isAuthenticated && (
          <Link className="org-button org-primary" to="/organizations/new">
            创建组织
          </Link>
        )}
      </header>
      <div className="org-toolbar">
        <label>
          搜索组织
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="输入组织名称"
          />
        </label>
        <span>{loading ? "正在加载…" : `${rows.length} 个组织`}</span>
      </div>
      {error && (
        <p role="alert" className="org-notice">
          {error}
        </p>
      )}
      <div className="org-panel" aria-busy={loading}>
        {!loading && !rows.length && (
          <p className="org-empty">
            没有匹配的组织。调整搜索，或创建一个协作空间。
          </p>
        )}
        {rows.map((org) => (
          <Link
            key={org.name}
            className="org-directory-row"
            to={`/organizations/${org.name}`}
          >
            <div>
              <strong>{org.fullname}</strong>
              <small>
                {org.name} · {org.description || "尚未填写简介"}
              </small>
            </div>
            <span>
              {org.numUsers} 成员 ·{" "}
              {org.numModels + org.numDatasets + org.numSpaces} 仓库
              {org.role ? ` · ${roleLabel[org.role]}` : ""}
            </span>
            <span aria-hidden>→</span>
          </Link>
        ))}
      </div>
    </section>
  );
});
export const CreateOrganization = observer(function CreateOrganization() {
  const auth = useAuthStore();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="org-workspace">
      <header className="org-title">
        <div>
          <Link to="/organizations">组织 /</Link>
          <h1>创建组织</h1>
        </div>
      </header>
      <div className="org-panel">
        <form
          className="org-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await organizations.create({ name, description });
              await auth.fetchUserInfo();
              navigate(`/organizations/${name}`);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            组织为团队提供共享的模型、数据集和成员权限。创建后，你将成为管理员。
          </p>
          {!auth.isAuthenticated ? (
            <Link to="/login">登录后创建组织</Link>
          ) : (
            <>
              <label>
                组织名称
                <input
                  required
                  minLength={2}
                  maxLength={64}
                  autoComplete="off"
                  pattern="[a-zA-Z0-9][a-zA-Z0-9_-]*"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <small>名称用于仓库地址，需与用户名称区分。</small>
              </label>
              <label>
                简介
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </label>
              <button className="org-primary" disabled={busy}>
                {busy ? "正在创建…" : "创建组织"}
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="org-notice">
              {error}
            </p>
          )}
        </form>
      </div>
    </section>
  );
});
