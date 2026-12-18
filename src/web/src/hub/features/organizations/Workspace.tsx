import {
  Button,
  ContentList,
  ListRow,
  Toolbar,
  Dialog as MinaDialog,
  Input,
  Loading,
  Tabs,
  TabNav,
} from "@eacsu/mina-ui";

import { ChoiceField, showMessage } from "@shared/ui";
import { OwnerCollections } from "@/features/collections/Collections.jsx";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { observer } from "mobx-react-lite";

import api, { quotaAPI } from "@/utils/api";
import { copyToClipboard } from "@/utils/clipboard";
import { useAuthStore } from "@/stores/auth";
import { useBucketsEnabled } from "@/features/buckets/useBucketsEnabled";
import {
  organizations,
  organizationRoles,
  roleLabel,
  message,
  type Organization,
  type Member,
  type Role,
  type Invitation,
} from "./api";
import "./organizations.css";
const tabs = [
  ["overview", "概览"],
  ["models", "模型"],
  ["datasets", "数据集"],
  ["spaces", "空间"],
  ["members", "成员"],
  ["invitations", "邀请"],
  ["settings", "设置"],
  ["storage", "存储"],
] as const;
function RoleSelect({
  value,
  onChange,
  disabled = false,
  label = "成员角色",
}: {
  value: Role;
  onChange: (_role: Role) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <ChoiceField
      disabled={disabled}
      label={label}
      value={value}
      onValueChange={(selected) => onChange(selected as Role)}
      options={[
        ...organizationRoles.map((role) => ({
          value: role,
          label: roleLabel[role],
        })),
      ]}
    />
  );
}

export const OrganizationWorkspace = observer(function OrganizationWorkspace() {
  const { orgname = "", tab = "overview" } = useParams();
  const auth = useAuthStore();
  const bucketsEnabled = useBucketsEnabled();
  const navigate = useNavigate();
  const [org, setOrg] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [memberDialog, setMemberDialog] = useState<"add" | "invite" | null>(
    null,
  );
  const refresh = useCallback(async () => {
    const [o, m] = await Promise.all([
      organizations.get(orgname),
      organizations.members(orgname),
    ]);
    setOrg(o);
    setMembers(m);
  }, [orgname]);
  useEffect(() => {
    let live = true;
    setOrg(null);
    setMembers([]);
    setLoading(true);
    setError("");
    setStatus("");
    Promise.all([organizations.get(orgname), organizations.members(orgname)])
      .then(([o, m]) => {
        if (live) {
          setOrg(o);
          setMembers(m);
        }
      })
      .catch((e) => {
        if (live) setError(message(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [orgname]);
  useEffect(() => setMemberDialog(null), [orgname, tab]);
  const act = async (action: () => Promise<unknown>, success: string) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await action();
      await refresh();
      await auth.fetchUserInfo().catch(() => {});
      setStatus(success);
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!tabs.some(([key]) => key === tab))
    return <Navigate replace to={`/organizations/${orgname}`} />;
  const manage = org?.capabilities?.manage ?? false;
  const settingsView = ["settings", "members", "invitations"].includes(tab);
  const adminCount = members.filter((m) => m.role === "admin").length;
  const openMemberDialog = (kind: "add" | "invite") => {
    setError("");
    setMemberDialog(kind);
  };
  return (
    <section className="org-workspace">
      <header
        className={settingsView ? "org-title org-settings-title" : "org-title"}
      >
        <div>
          <nav aria-label="组织位置" className="org-eyebrow">
            <Link to="/organizations">组织</Link>
            {settingsView && (
              <>
                {" "}
                /{" "}
                <Link to={`/organizations/${orgname}`}>
                  {org?.name || orgname}
                </Link>
              </>
            )}
          </nav>
          <h1>{settingsView ? "组织设置" : org?.fullname || orgname}</h1>
        </div>
        <div className="org-meta">
          <span>
            {org?.role ? `我的角色：${roleLabel[org.role]}` : "公开空间"}
          </span>
          {org?.role && (
            <Button
              variant="ghost"
              disabled={busy || (org.role === "admin" && adminCount === 1)}
              title={
                org.role === "admin" && adminCount === 1
                  ? "先将另一位成员设为管理员，再退出"
                  : undefined
              }
              onClick={() =>
                act(() => organizations.leave(orgname), "已退出组织")
              }
            >
              退出组织
            </Button>
          )}
        </div>
      </header>
      <TabNav
        className="org-tabs"
        label="组织功能"
        value={tab}
        items={[
          ...tabs.map(([value, label]) => ({
            value,
            label,
            to:
              "/organizations/" +
              encodeURIComponent(orgname) +
              (value === "overview" ? "" : "/" + value),
          })),
          {
            value: "collections",
            label: "合集",
            to: "/collections?owner=" + encodeURIComponent(orgname),
          },
          ...(bucketsEnabled
            ? [
                {
                  value: "buckets",
                  label: "存储桶",
                  to: "/buckets?namespace=" + encodeURIComponent(orgname),
                },
              ]
            : []),
        ].map(({ to, ...item }) => ({
          ...item,
          asChild: true,
          children: <Link to={to} />,
        }))}
      />
      {(loading || status || (error && memberDialog !== "add")) && (
        <div className="org-status" role={error ? "alert" : "status"}>
          {error || status || "正在加载组织…"}
        </div>
      )}
      <div className="org-panel" aria-busy={loading || busy}>
        {org && (
          <>
            {tab === "overview" && (
              <div className="org-overview">
                <div>
                  <span className="org-eyebrow">关于 {org.name}</span>
                  <h2>{org.description || "团队的共享工作空间"}</h2>
                  <p className="org-prose">
                    {org.bio || "组织成员可以在这里共享仓库，并按角色协作。"}
                  </p>
                  {org.website && (
                    <a
                      href={
                        /^https?:\/\//.test(org.website)
                          ? org.website
                          : `https://${org.website}`
                      }
                      rel="noreferrer"
                      target="_blank"
                    >
                      {org.website} ↗
                    </a>
                  )}
                </div>
                <OwnerCollections owner={orgname} />
                <dl>
                  <dt>成员</dt>
                  <dd>{org.numUsers}</dd>
                  <dt>模型 / 数据集 / 空间</dt>
                  <dd>
                    {org.numModels} / {org.numDatasets} / {org.numSpaces}
                  </dd>
                  <dt>创建于</dt>
                  <dd>
                    {new Date(org.created_at).toLocaleDateString("zh-CN")}
                  </dd>
                </dl>
              </div>
            )}
            {["models", "datasets", "spaces"].includes(tab) && (
              <RepositoryList key={orgname + tab} name={orgname} kind={tab} />
            )}
            {tab === "members" && (
              <>
                <div className="org-section-title org-member-heading">
                  <div>
                    <h2>组织成员</h2>
                    <span>{members.length} 位成员</span>
                  </div>
                  {manage && (
                    <div className="org-member-actions">
                      <Button
                        variant="ghost"
                        type="button"
                        className="org-text"
                        onClick={() => openMemberDialog("add")}
                      >
                        添加已有用户
                      </Button>
                      <Button
                        variant="ghost"
                        type="button"
                        className="org-primary"
                        onClick={() => openMemberDialog("invite")}
                      >
                        邀请成员
                      </Button>
                    </div>
                  )}
                </div>
                <div className="org-table org-member-table">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">成员</th>
                        <th scope="col">角色</th>
                        <th scope="col">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((member) => {
                        const protectedAdmin =
                          member.role === "admin" && adminCount === 1;
                        return (
                          <tr key={member.username}>
                            <td>
                              <Link to={`/${member.username}`}>
                                {member.fullname || member.username}
                              </Link>
                              {member.fullname &&
                                member.fullname !== member.username && (
                                  <small>{member.username}</small>
                                )}
                            </td>
                            <td>
                              {manage && member.role && !protectedAdmin ? (
                                <RoleSelect
                                  value={member.role}
                                  disabled={busy}
                                  label={`${member.username} 的角色`}
                                  onChange={(role) =>
                                    act(
                                      () =>
                                        organizations.role(
                                          orgname,
                                          member.username,
                                          role,
                                        ),
                                      "角色已更新",
                                    )
                                  }
                                />
                              ) : member.role ? (
                                roleLabel[member.role]
                              ) : (
                                "未公开"
                              )}
                            </td>
                            <td>
                              {manage ? (
                                <Button
                                  variant="ghost"
                                  type="button"
                                  className="org-text"
                                  aria-label={`移除 ${member.username}`}
                                  disabled={busy || protectedAdmin}
                                  title={
                                    protectedAdmin
                                      ? "不能移除最后一位管理员"
                                      : undefined
                                  }
                                  onClick={() =>
                                    act(
                                      () =>
                                        organizations.remove(
                                          orgname,
                                          member.username,
                                        ),
                                      "成员已移除",
                                    )
                                  }
                                >
                                  移除
                                </Button>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!members.length && (
                    <p className="org-empty">暂无组织成员。</p>
                  )}
                </div>
                {manage && (
                  <MinaDialog
                    title={
                      memberDialog === "invite" ? "邀请成员" : "添加已有用户"
                    }
                    size="lg"
                    open={!!memberDialog}
                    onOpenChange={() => setMemberDialog(null)}
                  >
                    <div className={"org-member-dialog"}>
                      {memberDialog === "invite" && (
                        <InviteForm
                          name={orgname}
                          onCancel={() => setMemberDialog(null)}
                        />
                      )}
                      {memberDialog === "add" && (
                        <MemberForm
                          busy={busy}
                          error={error}
                          onCancel={() => setMemberDialog(null)}
                          submit={async (username, role) => {
                            if (
                              await act(
                                () =>
                                  organizations.add(orgname, username, role),
                                "成员已添加",
                              )
                            )
                              setMemberDialog(null);
                          }}
                        />
                      )}
                    </div>
                  </MinaDialog>
                )}
              </>
            )}
            {tab === "invitations" &&
              (manage ? (
                <Invitations key={orgname} name={orgname} />
              ) : (
                <PermissionNotice />
              ))}
            {tab === "settings" &&
              (manage ? (
                <Settings
                  key={orgname}
                  org={org}
                  busy={busy}
                  act={act}
                  deleted={() => {
                    auth.fetchUserInfo();
                    navigate("/organizations");
                  }}
                />
              ) : (
                <PermissionNotice />
              ))}
            {tab === "storage" && (
              <Storage
                key={orgname}
                name={orgname}
                allowed={!!org.role && org.role !== "no_access"}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
});
function PermissionNotice() {
  return (
    <div className="org-empty">
      此功能需要组织管理员权限。你仍可通过顶栏访问公开内容。
    </div>
  );
}
function MemberForm({
  busy,
  error,
  onCancel,
  submit,
}: {
  busy: boolean;
  error: string;
  onCancel: () => void;
  submit: (_username: string, _role: Role) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("read");
  return (
    <form
      className="org-dialog-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(name, role);
      }}
    >
      <label>
        已有用户
        <Input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="用户名"
        />
      </label>
      <label>
        初始角色
        <RoleSelect value={role} onChange={setRole} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="org-dialog-actions">
        <Button onClick={onCancel}>取消</Button>
        <Button
          variant="primary"
          type={"submit"}
          aria-busy={!!busy}
          disabled={busy}
        >
          {busy && <Loading label="" />}
          添加成员
        </Button>
      </div>
    </form>
  );
}
function RepositoryList({ name, kind }: { name: string; kind: string }) {
  const [rows, setRows] = useState<
    { id: string; private: boolean; downloads: number }[]
  >([]);
  const [state, setState] = useState("正在加载仓库…");
  useEffect(() => {
    let live = true;
    api
      .get(`/api/${kind}`, { params: { author: name, limit: 100 } })
      .then(({ data }) => {
        if (live) {
          setRows(data);
          setState(data.length ? "" : "这里还没有仓库。");
        }
      })
      .catch((e) => {
        if (live) setState(message(e));
      });
    return () => {
      live = false;
    };
  }, [name, kind]);
  return (
    <>
      <div className="org-repository-tools">
        <Toolbar label="组织仓库工具栏">
          <h2>{tabs.find(([k]) => k === kind)?.[1]}</h2>
          <Link
            to={`/new?organization=${encodeURIComponent(name)}&type=${kind.slice(0, -1)}`}
          >
            新建仓库 ↗
          </Link>
        </Toolbar>
      </div>
      {state && <p role="status">{state}</p>}
      <ContentList aria-label="组织仓库">
        {rows.map((r) => (
          <li key={r.id}>
            <ListRow className="org-repository-row">
              <Link to={"/" + kind + "/" + r.id} title={r.id}>
                {r.id}
              </Link>
              <span>{r.private ? "私有" : "公开"}</span>
              <span>{r.downloads || 0} 次下载</span>
            </ListRow>
          </li>
        ))}
      </ContentList>
    </>
  );
}
function InviteForm({
  name,
  onCreated,
  onCancel,
}: {
  name: string;
  onCreated?: () => void;
  onCancel?: () => void;
}) {
  const [mode, setMode] = useState("single");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("read");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await organizations.invite(name, {
        email: mode === "single" ? email.trim() || null : null,
        role,
        expires_days: 7,
        max_usage: mode === "single" ? null : -1,
      });
      setLink(data.invitation_link);
      onCreated?.();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  if (link)
    return (
      <div className="org-dialog-form">
        <p role="status">邀请已创建。</p>
        <label className="org-invite-link">
          邀请链接
          <Input
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
        </label>
        <div className="org-dialog-actions">
          <Button onClick={onCancel || (() => setLink(""))}>
            {onCancel ? "完成" : "创建另一条邀请"}
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              if (await copyToClipboard(link))
                showMessage.success("邀请链接已复制");
              else showMessage.error("复制失败，请手动复制邀请链接");
            }}
          >
            复制邀请链接
          </Button>
        </div>
      </div>
    );
  return (
    <form className="org-dialog-form" onSubmit={submit} aria-busy={busy}>
      <div className={"org-invite-mode"}>
        <Tabs
          label="邀请方式"
          value={mode}
          onValueChange={setMode}
          items={[
            {
              label: "单次邀请（邮箱）",
              value: "single",
              content: (
                <>
                  <label>
                    邮箱地址（选填）
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder="member@example.com"
                      disabled={busy}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </label>
                </>
              ),
            },
            {
              label: "可重复使用的链接",
              value: "reusable",
              content: (
                <>
                  <p className="org-hint">
                    持有链接的用户可在 7 天内加入组织。
                  </p>
                </>
              ),
            },
          ]}
        />
      </div>
      <label>
        角色
        <RoleSelect
          value={role}
          onChange={setRole}
          disabled={busy}
          label="加入后的角色"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="org-dialog-actions">
        {onCancel && <Button onClick={onCancel}>取消</Button>}
        <Button
          variant="primary"
          type={"submit"}
          aria-busy={!!busy}
          disabled={busy}
        >
          {busy && <Loading label="" />}
          邀请成员
        </Button>
      </div>
    </form>
  );
}

function Invitations({ name }: { name: string }) {
  const [rows, setRows] = useState<Invitation[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    () => organizations.invites(name).then(setRows),
    [name],
  );
  useEffect(() => {
    load().catch((e) => setError(message(e)));
  }, [load]);
  const mutate = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <h2>邀请成员</h2>
      <InviteForm
        name={name}
        onCreated={() => load().catch((e) => setError(message(e)))}
      />
      {error && <p role="alert">{error}</p>}
      <div className="org-table">
        <table>
          <thead>
            <tr>
              <th>受邀人</th>
              <th>角色</th>
              <th>状态 / 过期时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.token}>
                <td>{r.email || "持有链接的用户"}</td>
                <td>{roleLabel[r.role]}</td>
                <td>
                  {r.is_available
                    ? r.is_reusable
                      ? "可用"
                      : "待接受"
                    : "已使用或过期"}{" "}
                  · {new Date(r.expires_at).toLocaleDateString("zh-CN")}
                </td>
                <td>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => mutate(() => organizations.revoke(r.token))}
                  >
                    撤销
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>尚无邀请记录。</p>}
      </div>
    </>
  );
}
type Action = (
  _fn: () => Promise<unknown>,
  _success: string,
) => Promise<boolean>;
function Settings({
  org,
  busy,
  act,
  deleted,
}: {
  org: Organization;
  busy: boolean;
  act: Action;
  deleted: () => void;
}) {
  const [description, setDescription] = useState(org.description);
  const [bio, setBio] = useState(org.bio);
  const [website, setWebsite] = useState(org.website);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="org-settings">
      <form
        className="org-form"
        onSubmit={(e) => {
          e.preventDefault();
          void act(
            () =>
              organizations.profile(org.name, { description, bio, website }),
            "组织资料已保存",
          );
        }}
      >
        <h2>组织资料</h2>
        <label>
          简介
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label>
          详细介绍
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </label>
        <label>
          网站
          <Input
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://"
          />
        </label>
        <label>
          组织头像
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void act(
                  () => organizations.avatar(org.name, file),
                  "头像已更新",
                );
            }}
          />
        </label>
        <Button
          variant="primary"
          type="submit"
          className="org-primary"
          disabled={busy}
        >
          保存资料
        </Button>
      </form>
      <form
        className="org-form org-danger"
        onSubmit={async (e: FormEvent) => {
          e.preventDefault();
          setError("");
          try {
            await organizations.delete(org.name);
            deleted();
          } catch (e) {
            setError(message(e));
          }
        }}
      >
        <h2>删除组织</h2>
        <p>先删除或迁出全部仓库。此操作会移除组织成员和邀请记录。</p>
        <label>
          输入组织名称确认
          <Input
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
        </label>
        <Button
          variant="ghost"
          type="submit"
          disabled={busy || confirm !== org.name}
        >
          删除 {org.name}
        </Button>
        {error && <p role="alert">{error}</p>}
      </form>
    </div>
  );
}
function Storage({ name, allowed }: { name: string; allowed: boolean }) {
  const [content, setContent] = useState<ReactNode>("正在加载存储…");
  useEffect(() => {
    if (!allowed) return;
    let live = true;
    quotaAPI
      .getNamespaceRepoStorage(name)
      .then(
        ({
          data,
        }: {
          data: {
            repositories: {
              name: string;
              repo_type: string;
              used_bytes: number;
            }[];
          };
        }) => {
          if (live)
            setContent(
              <>
                <h2>仓库存储</h2>
                <div className="org-table">
                  <table>
                    <thead>
                      <tr>
                        <th>仓库</th>
                        <th>类型</th>
                        <th>占用</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.repositories?.map((r) => (
                        <tr key={r.repo_type + r.name}>
                          <td>{r.name}</td>
                          <td>{r.repo_type}</td>
                          <td>
                            {((r.used_bytes || 0) / 1024 / 1024).toFixed(2)} MiB
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>,
            );
        },
      )
      .catch((e) => {
        if (live) setContent(message(e));
      });
    return () => {
      live = false;
    };
  }, [name, allowed]);
  return allowed ? (
    <>{content}</>
  ) : (
    <p className="org-empty">登录并取得组织读取权限后，可查看存储详情。</p>
  );
}
