import { RouterLinks } from "@shared/RouterLinks";
import {
  Button,
  ContentList,
  ContentListItem,
  Input,
  SearchInput,
  Loading,
} from "@eacsu/mina-ui";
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
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="输入组织名称"
          />
        </label>
        {loading ? <Loading /> : <span>{rows.length} 个组织</span>}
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
        <RouterLinks>
          <ContentList aria-label="组织目录">
            {rows.map((org) => (
              <ContentListItem
                key={org.name}
                href={"/organizations/" + encodeURIComponent(org.name)}
                title={org.fullname || org.name}
                category={org.name}
                meta={
                  <>
                    {org.numUsers} 成员 ·{" "}
                    {org.numModels + org.numDatasets + org.numSpaces} 仓库
                  </>
                }
                description={org.description || "尚未填写简介"}
                actions={org.role && roleLabel[org.role]}
              />
            ))}
          </ContentList>
        </RouterLinks>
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
    <section className="org-workspace org-create">
      <header className="section-heading">
        <h1>新建组织</h1>
        <p>协作管理仓库与团队权限。</p>
      </header>
      <div className="creation-grid">
        <form
          className="org-form org-create-form"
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
          {!auth.isAuthenticated ? (
            <Link to="/login">登录后创建组织</Link>
          ) : (
            <>
              <div className="org-create-field">
                <label htmlFor="organization-name">
                  组织名称 <span aria-hidden="true">*</span>
                </label>
                <Input
                  id="organization-name"
                  aria-describedby="organization-name-help"
                  required
                  minLength={2}
                  maxLength={64}
                  autoComplete="off"
                  pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]*"
                  placeholder="my-organization"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <small id="organization-name-help">
                  允许使用字母、数字、连字符和下划线，首字符须为字母或数字。
                </small>
              </div>
              <div className="org-create-field">
                <label htmlFor="organization-description">说明</label>
                <textarea
                  id="organization-description"
                  aria-describedby="organization-description-help"
                  placeholder="介绍一下你的组织…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
                <small id="organization-description-help">
                  选填，可稍后更新。
                </small>
              </div>
              <div className="form-actions">
                <Button
                  variant="primary"
                  type="submit"
                  className="org-primary"
                  disabled={busy}
                >
                  {busy ? "正在创建…" : "创建组织"}
                </Button>
                <Link className="org-button" to="/organizations">
                  取消
                </Link>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="org-notice">
              {error}
            </p>
          )}
        </form>
        <aside className="creation-aside" aria-labelledby="about-organizations">
          <h2 id="about-organizations">关于组织</h2>
          <p>在组织命名空间下创建仓库。</p>
          <p>为成员分配不同权限，统一管理仓库访问。</p>
          <p>创建后，你将成为组织管理员，可在组织设置中更新详细介绍。</p>
        </aside>
      </div>
    </section>
  );
});
