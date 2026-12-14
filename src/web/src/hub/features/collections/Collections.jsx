import { useEffect, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { observer } from "mobx-react-lite";
import {
  ElDialog,
  ElMessageBox,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
} from "@shared/ui";
import api from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import { useBucketsEnabled } from "@/features/buckets/useBucketsEnabled";
import AccountAvatar from "@/components/profile/AccountAvatar";
import ResourceCard from "@/components/pages/ResourceCard";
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
function CollectionCards({ items }) {
  return (
    <div className="collection-grid">
      {items.map((c) => (
        <Link
          className="collection-card"
          key={c.slug}
          to={"/collections/" + c.slug}
        >
          <span className="collection-owner">
            <AccountAvatar namespace={c.owner} />
            {c.owner}
          </span>
          <strong title={c.title}>{c.title}</strong>
          {c.description && <p>{c.description}</p>}
          <small>
            <span>{c.itemCount} 个资源</span>
            <span>{c.private ? "私有" : "公开"}</span>
          </small>
        </Link>
      ))}
    </div>
  );
}
export function OwnerCollections({ owner }) {
  const list = useGet(
    owner && root + "?limit=3&owner=" + encodeURIComponent(owner),
  );
  return list.data?.length ? (
    <section className="collection-preview">
      <h2>合集</h2>
      <CollectionCards items={list.data} />
    </section>
  ) : null;
}
function Dialog({ title, close, children, busy }) {
  return (
    <ElDialog
      modelValue
      width="420px"
      title={title}
      className="collection-dialog"
      busy={busy}
      onClose={close}
    >
      {children}
    </ElDialog>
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
            <select value={namespace} onChange={(e) => owner(e.target.value)}>
              {[
                auth.username,
                ...(auth.organizations || [])
                  .filter(
                    (o) => !["read", "visitor", "no_access"].includes(o.role),
                  )
                  .map((o) => o.name),
              ].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          名称
          <input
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
          <select
            value={isPrivate ? "private" : "public"}
            onChange={(e) => priv(e.target.value === "private")}
          >
            <option value="public">公开</option>
            <option value="private">私有</option>
          </select>
        </label>
        {action.error && <p role="alert">{action.error}</p>}
        <button
          className="collection-primary"
          disabled={action.busy || !title.trim()}
        >
          {initial ? "保存" : "创建合集"}
        </button>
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
            <button
              type="button"
              className="resource-directory-create"
              onClick={() => setCreate(true)}
            >
              <span className="i-carbon-add" aria-hidden="true" /> 新建合集
            </button>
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
          <nav className="collection-tabs" aria-label="合集范围">
            {["全部合集", "我管理的"].map((name, i) => (
              <button
                type="button"
                key={name}
                aria-pressed={mine === !!i}
                onClick={() => {
                  setMine(!!i);
                  setPage(0);
                }}
              >
                {name}
              </button>
            ))}
          </nav>
        )}
      </div>
      {list.error ? (
        <div className="resource-directory-state" role="alert">
          {list.error}
        </div>
      ) : !list.data ? (
        null
      ) : list.data.length ? (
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
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            上一页
          </button>
          <button disabled={!list.more} onClick={() => setPage(page + 1)}>
            下一页
          </button>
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
function Picker({ id, type, close }) {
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
            <select
              required
              value={target}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">请选择</option>
              {items.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.owner} / {c.title}
                </option>
              ))}
            </select>
          </label>
          {(offset > 0 || list.more) && (
            <div className="collection-actions">
              <button
                type="button"
                disabled={!offset}
                onClick={() => {
                  setOffset(offset - 32);
                  choose("");
                }}
              >
                上一页
              </button>
              <button
                type="button"
                disabled={!list.more}
                onClick={() => {
                  setOffset(offset + 32);
                  choose("");
                }}
              >
                下一页
              </button>
            </div>
          )}
          {(action.error || list.error) && (
            <p role="alert">{action.error || list.error}</p>
          )}
          <div className="collection-actions">
            <button type="button" onClick={() => setCreate(true)}>
              新建合集
            </button>
            <button
              className="collection-primary"
              disabled={!target || action.busy}
            >
              添加
            </button>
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
        <button className="collection-trigger" title="添加到合集" onClick={() => setOpen(true)}>
          <span aria-hidden="true" className="i-carbon-bookmark" />
          <span className={type === "bucket" ? undefined : "sr-only"}>添加到合集</span>
        </button>
        {open && <Picker id={id} type={type} close={() => setOpen(false)} />}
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
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(labels)
                  .filter(([k]) => k !== "bucket" || buckets)
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              仓库路径
              <input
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
        <button className="collection-primary" disabled={action.busy}>
          {entry ? "保存" : "添加"}
        </button>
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
      <nav className="collection-breadcrumb" aria-label="合集路径">
        <Link to="/collections">合集</Link> /{" "}
        <Link to={"/collections?owner=" + encodeURIComponent(c.owner)}>
          {c.owner}
        </Link>
      </nav>
      <header className="collection-heading">
        <h1 id="collection-title">{c.title}</h1>
        {c.canWrite && (
          <div className="collection-actions">
            <button
              className="collection-primary"
              onClick={() => setModal({ add: true })}
            >
              添加资源
            </button>
            <button onClick={() => setModal({ edit: true })}>编辑合集</button>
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
      <ol className="discovery-grid collection-items" aria-label="合集资源">
        {c.items.map((item, i) => (
          <li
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
            <ResourceCard
              repo={item.resource || { id: item.id }}
              kind={item.type + "s"}
              typeLabel={labels[item.type]}
              note={item.note?.text}
            />
            {c.canWrite && (
              <ElDropdown
                trigger="click"
                className="collection-item-menu"
                triggerClassName="collection-item-trigger"
                slots={{
                  dropdown: () => (
                    <ElDropdownMenu>
                      <ElDropdownItem
                        disabled={action.busy || !i}
                        onClick={() => move(item._id, i - 1)}
                      >
                        上移
                      </ElDropdownItem>
                      <ElDropdownItem
                        disabled={action.busy || i + 1 === c.items.length}
                        onClick={() => move(item._id, i + 1)}
                      >
                        下移
                      </ElDropdownItem>
                      <ElDropdownItem onClick={() => setModal({ entry: item })}>
                        编辑备注
                      </ElDropdownItem>
                      <ElDropdownItem
                        divided
                        disabled={action.busy}
                        onClick={() =>
                          change(() => api.delete(url + "/items/" + item._id))
                        }
                      >
                        从合集移除
                      </ElDropdownItem>
                    </ElDropdownMenu>
                  ),
                }}
              >
                <span
                  className="i-carbon-overflow-menu-horizontal"
                  aria-hidden="true"
                />
                <span className="sr-only">{item.id} 的管理操作</span>
              </ElDropdown>
            )}
          </li>
        ))}
      </ol>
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
        <button
          className="collection-delete"
          disabled={action.busy}
          onClick={async () => {
            try {
              await ElMessageBox.confirm(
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
        </button>
      )}
    </section>
  );
}
