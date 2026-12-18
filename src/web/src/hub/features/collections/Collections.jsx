import { PaperBreadcrumb } from "@shared/PaperBreadcrumb";
import {
  Button,
  CardAction,
  CardGrid,
  Dialog as MinaDialog,
  Dropdown,
  IconButton,
  Input,
  ResourceCard,
  ViewSwitcher,
} from "@eacsu/mina-ui";

import { ChoiceField, dialogs } from "@shared/ui";
import { useEffect, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { observer } from "mobx-react-lite";

import api from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import { useBucketsEnabled } from "@/features/buckets/useBucketsEnabled";
import AccountAvatar from "@/components/profile/AccountAvatar";
import { RepositoryRow } from "@/components/pages/RepositoryRows";
import ResourceDirectoryFilter from "@/components/pages/ResourceDirectoryFilter";
import "@/components/pages/ResourceDirectory.css";
import "./collections.css";

const root = "/api/collections";
const labels = {
  model: "模型",
  dataset: "数据集",
  space: "应用空间",
  bucket: "存储桶",
};
function message(err) {
  const msg = err.response?.data?.error || err.response?.data?.detail;
  return typeof msg === "string" ? msg : "请求未完成，请重试。";
}
function useGet(url) {
  const [state, set] = useState({});
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (url)
      api
        .get(url, { signal: controller.signal })
        .then(({ data, headers }) => {
          if (!controller.signal.aborted)
            set({ url, data, more: !!headers.link });
        })
        .catch((err) => {
          if (!controller.signal.aborted) set({ url, error: message(err) });
        });
    return () => controller.abort();
  }, [url, version]);
  return {
    ...(url && state.url === url ? state : {}),
    refresh: () => refresh((v) => v + 1),
  };
}
function CollectionCards({ items, preview = false }) {
  return (
    <CardGrid
      className="collection-grid"
      maxColumns={preview ? 2 : 3}
      role="list"
    >
      {items.map((c) => (
        <ResourceCard
          key={c.slug}
          className="collection-card"
          role="listitem"
          owner={c.owner}
          ownerPlacement="above"
          leading={<AccountAvatar namespace={c.owner} size={22} />}
          title={c.title}
          description={c.description}
          meta={[c.itemCount + " 个资源", c.private ? "私有" : "公开"]}
          renderAction={(title) => (
            <CardAction asChild>
              <Link to={"/collections/" + c.slug}>{title}</Link>
            </CardAction>
          )}
        />
      ))}
    </CardGrid>
  );
}
export function OwnerCollections({ owner }) {
  const list = useGet(
    owner && root + "?limit=3&owner=" + encodeURIComponent(owner),
  );
  return list.data?.length ? (
    <section className="collection-preview">
      <h2>合集</h2>
      <CollectionCards preview items={list.data} />
    </section>
  ) : null;
}
function Dialog({ title, close, children, busy }) {
  return (
    <MinaDialog title={title} size="sm" open onOpenChange={close} busy={busy}>
      <div className={"collection-dialog"}>{children}</div>
    </MinaDialog>
  );
}
function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  async function run(callback) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await callback();
    } catch (err) {
      setError(message(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
const CollectionForm = observer(function CollectionForm({
  initial,
  close,
  saved,
}) {
  const auth = useAuthStore(),
    action = useAction();
  const [namespace, owner] = useState(initial?.owner || auth.username);
  const [title, setTitle] = useState(initial?.title || ""),
    [description, describe] = useState(initial?.description || ""),
    [isPrivate, priv] = useState(initial?.private || false);
  return (
    <Dialog
      busy={action.busy}
      title={initial ? "编辑合集" : "新建合集"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            const values = {
              title: title.trim(),
              description,
              private: isPrivate,
            };
            const res = initial
              ? await api.patch(root + "/" + initial.slug, values)
              : await api.post(root, { ...values, namespace });
            saved(initial ? res.data.data : res.data);
          });
        }}
      >
        {!initial && (
          <label>
            所有者
            <ChoiceField
              label={"所有者"}
              value={namespace}
              onValueChange={(selected) => owner(selected)}
              options={[
                ...[
                  auth.username,
                  ...(auth.organizations || [])
                    .filter(
                      (o) => !["read", "visitor", "no_access"].includes(o.role),
                    )
                    .map((o) => o.name),
                ].map((n) => ({ value: n, label: n })),
              ]}
            />
          </label>
        )}
        <label>
          名称
          <Input
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          说明
          <textarea
            maxLength={2000}
            value={description}
            onChange={(e) => describe(e.target.value)}
          />
        </label>
        <label>
          可见性
          <ChoiceField
            label={"可见性"}
            value={isPrivate ? "private" : "public"}
            onValueChange={(selected) => priv(selected === "private")}
            options={[
              { value: "public", label: "公开" },
              { value: "private", label: "私有" },
            ]}
          />
        </label>
        {action.error && <p role="alert">{action.error}</p>}
        <Button
          variant="primary"
          type="submit"
          className="collection-primary"
          disabled={action.busy || !title.trim()}
        >
          {initial ? "保存" : "创建合集"}
        </Button>
      </form>
    </Dialog>
  );
});
export const Directory = observer(function Directory() {
  const auth = useAuthStore(),
    nav = useNavigate(),
    [params] = useSearchParams();
  const owner = params.get("owner") || "";
  const [text, setText] = useState(""),
    [mine, setMine] = useState(false),
    [page, setPage] = useState(0),
    [create, setCreate] = useState(false);
  const list = useGet(
    root +
      "?" +
      new URLSearchParams({
        q: text,
        owner,
        writable: String(mine),
        offset: String(page * 32),
      }),
  );
  return (
    <section
      className="container-main resource-directory collections collection-directory"
      aria-labelledby="collections-title"
      aria-busy={!list.data && !list.error}
    >
      <header className="resource-directory-toolbar">
        <h1 id="collections-title">{owner ? owner + " 的合集" : "合集"}</h1>
        {auth.isAuthenticated && (
          <div className="resource-directory-actions">
            <Button
              variant="primary"
              type="button"
              className="resource-directory-create"
              onClick={() => setCreate(true)}
            >
              <span className="i-carbon-add" aria-hidden="true" /> 新建合集
            </Button>
          </div>
        )}
      </header>
      <div className="collection-directory-tools">
        <ResourceDirectoryFilter
          label="按名称或所有者搜索"
          scope="搜索合集"
          value={text}
          onChange={(value) => {
            setText(value);
            setPage(0);
          }}
        />
        {auth.isAuthenticated && (
          <ViewSwitcher
            label="合集范围"
            value={mine ? "mine" : "all"}
            items={[
              { value: "all", label: "全部合集" },
              { value: "mine", label: "我管理的" },
            ]}
            onValueChange={(value) => {
              setMine(value === "mine");
              setPage(0);
            }}
          />
        )}
      </div>
      {list.error ? (
        <div className="resource-directory-state" role="alert">
          {list.error}
        </div>
      ) : !list.data ? null : list.data.length ? (
        <CollectionCards items={list.data} />
      ) : (
        <div className="resource-directory-state" role="status">
          {text.trim()
            ? "没有符合条件的合集。"
            : mine
              ? "你还没有可管理的合集。"
              : "暂无合集。"}
        </div>
      )}
      {(page > 0 || list.more) && (
        <div className="collection-actions">
          <Button
            variant="ghost"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </Button>
          <Button
            variant="ghost"
            disabled={!list.more}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </Button>
        </div>
      )}
      {create && (
        <CollectionForm
          close={() => setCreate(false)}
          saved={(c) => nav("/collections/" + c.slug)}
        />
      )}
    </section>
  );
});
export function CollectionPicker({ id, type, close }) {
  const [offset, setOffset] = useState(0),
    [target, choose] = useState(""),
    [create, setCreate] = useState(false);
  const [created, setCreated] = useState(null),
    [done, setDone] = useState(null);
  const list = useGet(root + "?writable=true&offset=" + offset),
    action = useAction();
  if (create)
    return (
      <CollectionForm
        close={() => setCreate(false)}
        saved={(c) => {
          setCreated(c);
          choose(c.slug);
          setCreate(false);
          list.refresh();
        }}
      />
    );
  const items = [
    ...(created ? [created] : []),
    ...(list.data || []).filter((c) => c.slug !== created?.slug),
  ];
  return (
    <Dialog busy={action.busy} title="添加到合集" close={close}>
      {done ? (
        <p role="status">
          已添加到 <Link to={"/collections/" + done.slug}>{done.title}</Link>
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              const r = await api.post(root + "/" + target + "/items", {
                item: { id, type },
              });
              setDone(r.data);
            });
          }}
        >
          <p>
            {labels[type]} / {id}
          </p>
          <label>
            选择合集
            <ChoiceField
              required
              label={"选择合集"}
              value={target}
              onValueChange={(selected) => choose(selected)}
              options={[
                ...items.map((c) => ({
                  value: c.slug,
                  label: c.owner + " / " + c.title,
                })),
              ]}
            />
          </label>
          {(offset > 0 || list.more) && (
            <div className="collection-actions">
              <Button
                variant="ghost"
                type="button"
                disabled={!offset}
                onClick={() => {
                  setOffset(offset - 32);
                  choose("");
                }}
              >
                上一页
              </Button>
              <Button
                variant="ghost"
                type="button"
                disabled={!list.more}
                onClick={() => {
                  setOffset(offset + 32);
                  choose("");
                }}
              >
                下一页
              </Button>
            </div>
          )}
          {(action.error || list.error) && (
            <p role="alert">{action.error || list.error}</p>
          )}
          <div className="collection-actions">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setCreate(true)}
            >
              新建合集
            </Button>
            <Button
              variant="primary"
              type="submit"
              className="collection-primary"
              disabled={!target || action.busy}
            >
              添加
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
/** @param {{ id: string, type: string }} props */
function ResourceCollectionAction({ id, type }) {
  const auth = useAuthStore(),
    [open, setOpen] = useState(false);
  return (
    auth.isAuthenticated && (
      <>
        <Button
          variant="ghost"
          className="collection-trigger"
          title="添加到合集"
          onClick={() => setOpen(true)}
        >
          <span aria-hidden="true" className="i-carbon-bookmark" />
          <span className={type === "bucket" ? undefined : "sr-only"}>
            添加到合集
          </span>
        </Button>
        {open && (
          <CollectionPicker id={id} type={type} close={() => setOpen(false)} />
        )}
      </>
    )
  );
}
export const AddToCollection = observer(ResourceCollectionAction);
function ItemForm({ entry, url, saved, close }) {
  const [id, setId] = useState(""),
    [type, setType] = useState("model"),
    [note, setNote] = useState(entry?.note?.text || "");
  const action = useAction(),
    buckets = useBucketsEnabled();
  return (
    <Dialog
      busy={action.busy}
      title={entry ? "编辑条目" : "添加资源"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            const res = entry
              ? await api.patch(url + "/" + entry._id, { note })
              : await api.post(url, { item: { type, id: id.trim() }, note });
            saved(res.data);
          });
        }}
      >
        {entry ? (
          <p>{entry.id}</p>
        ) : (
          <>
            <label>
              资源类型
              <ChoiceField
                label={"资源类型"}
                value={type}
                onValueChange={(selected) => setType(selected)}
                options={[
                  ...Object.entries(labels)
                    .filter(([k]) => k !== "bucket" || buckets)
                    .map(([k, v]) => ({ value: k, label: v })),
                ]}
              />
            </label>
            <label>
              仓库路径
              <Input
                required
                value={id}
                placeholder="所有者/名称"
                pattern="[^/]+/[^/]+"
                onChange={(e) => setId(e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          备注
          <textarea
            value={note}
            maxLength={2000}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {action.error && <p role="alert">{action.error}</p>}
        <Button
          variant="primary"
          type="submit"
          className="collection-primary"
          disabled={action.busy}
        >
          {entry ? "保存" : "添加"}
        </Button>
      </form>
    </Dialog>
  );
}
export function Detail() {
  const { namespace, key } = useParams(),
    url =
      root +
      "/" +
      encodeURIComponent(namespace) +
      "/" +
      encodeURIComponent(key),
    nav = useNavigate();
  const detail = useGet(url),
    [modal, setModal] = useState(null);
  const action = useAction(),
    drag = useRef(null);
  const c = detail.data;
  function change(fn) {
    action.run(async () => {
      await fn();
      detail.refresh();
    });
  }
  function move(id, position) {
    if (!action.busy)
      change(() => api.patch(url + "/items/" + id, { position }));
  }
  if (!c)
    return (
      <div className="container-main resource-directory collections">
        <Link to="/collections">返回合集</Link>
        <p role={detail.error ? "alert" : "status"}>
          {detail.error || "正在加载合集…"}
        </p>
      </div>
    );
  return (
    <section
      className="container-main resource-directory collections"
      aria-labelledby="collection-title"
    >
      <PaperBreadcrumb
        label="合集路径"
        items={[
          { label: "合集", to: "/collections" },
          {
            label: c.owner,
            to: "/collections?owner=" + encodeURIComponent(c.owner),
          },
          { label: c.title },
        ]}
      />
      <header className="collection-heading">
        <h1 id="collection-title">{c.title}</h1>
        {c.canWrite && (
          <div className="collection-actions">
            <Button
              variant="primary"
              className="collection-primary"
              onClick={() => setModal({ add: true })}
            >
              添加资源
            </Button>
            <Button variant="ghost" onClick={() => setModal({ edit: true })}>
              编辑合集
            </Button>
          </div>
        )}
      </header>
      <p className="collection-owner">
        <AccountAvatar namespace={c.owner} />
        {c.owner} · {c.private ? "私有" : "公开"} · {c.itemCount} 个资源
      </p>
      {c.description && (
        <p className="collection-description">{c.description}</p>
      )}
      <h2>资源</h2>
      {action.error && <p role="alert">{action.error}</p>}
      {!c.items.length && <p>尚未添加资源</p>}
      <CardGrid className="collection-items" role="list" aria-label="合集资源">
        {c.items.map((item, i) => (
          <div
            role="presentation"
            key={item._id}
            draggable={c.canWrite && !action.busy}
            onDragStart={() => {
              drag.current = item._id;
            }}
            onDragEnd={() => {
              drag.current = null;
            }}
            onDragOver={(e) => {
              if (drag.current) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag.current && drag.current !== item._id)
                move(drag.current, i);
              drag.current = null;
            }}
          >
            <RepositoryRow
              discovery
              repo={item.resource || { id: item.id }}
              kind={item.type + "s"}
              typeLabel={labels[item.type]}
              note={item.note?.text}
              actions={
                c.canWrite && (
                  <Dropdown
                    label="资源操作"
                    trigger={
                      <IconButton label={item.id + " 的管理操作"}>
                        <span
                          className="i-carbon-overflow-menu-horizontal"
                          aria-hidden="true"
                        />
                      </IconButton>
                    }
                    items={[
                      {
                        id: "up",
                        label: "上移",
                        disabled: action.busy || !i,
                        onSelect: () => move(item._id, i - 1),
                      },
                      {
                        id: "down",
                        label: "下移",
                        disabled: action.busy || i + 1 === c.items.length,
                        onSelect: () => move(item._id, i + 1),
                      },
                      {
                        id: "note",
                        label: "编辑备注",
                        onSelect: () => setModal({ entry: item }),
                      },
                      {
                        id: "remove",
                        label: "从合集移除",
                        tone: "danger",
                        separatorBefore: true,
                        disabled: action.busy,
                        onSelect: () =>
                          change(() => api.delete(url + "/items/" + item._id)),
                      },
                    ]}
                  />
                )
              }
            />
          </div>
        ))}
      </CardGrid>
      {modal?.edit && (
        <CollectionForm
          initial={c}
          close={() => setModal(null)}
          saved={() => {
            setModal(null);
            detail.refresh();
          }}
        />
      )}
      {(modal?.add || modal?.entry) && (
        <ItemForm
          entry={modal.entry}
          url={url + "/items"}
          close={() => setModal(null)}
          saved={() => {
            setModal(null);
            detail.refresh();
          }}
        />
      )}
      {c.canWrite && (
        <Button
          variant="ghost"
          className="collection-delete"
          disabled={action.busy}
          onClick={async () => {
            try {
              await dialogs.confirm(
                "合集内的资源仍保留在各自仓库中。",
                "删除这个合集？",
                { confirmButtonText: "删除合集", type: "warning" },
              );
            } catch {
              return;
            }
            action.run(async () => {
              await api.delete(url);
              nav("/collections");
            });
          }}
        >
          删除合集
        </Button>
      )}
    </section>
  );
}
