import {
  Button,
  ContentList,
  ListRow,
  ScrollArea,
  Dialog,
  Loading,
  SearchInput,
} from "@eacsu/mina-ui";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminStore } from "@admin/stores/admin";
import { globalSearch } from "@admin/utils/api";
import "./GlobalSearch.css";

function searchRows({ users = [], repositories = [], commits = [] }) {
  return [
    ...users.map((user) => ({
      category: "用户",
      title: user.username,
      meta: user.email_verified ? "已验证" : undefined,
      description: user.email,
      path: "/users",
    })),
    ...repositories.map((repo) => ({
      category: "仓库",
      title: repo.full_id,
      meta: repo.private ? "私有" : undefined,
      description: [repo.repo_type, repo.owner_username]
        .filter(Boolean)
        .join(" • "),
      path: "/repositories",
    })),
    ...commits.map((commit) => ({
      category: "提交",
      title: commit.message || commit.commit_id,
      meta: commit.commit_id?.slice(0, 8),
      description: [commit.username, commit.repo_full_id]
        .filter(Boolean)
        .join(" • "),
      path: "/commits",
    })),
  ];
}

export default function GlobalSearch({ ref }) {
  const admin = useAdminStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [rows, setRows] = useState([]);
  const [failed, setFailed] = useState(false);
  const activeRow = useRef(null);
  const term = query.trim();
  const ready = term.length >= 2;

  function openDialog() {
    setQuery("");
    setRows([]);
    setSelected(0);
    setFailed(false);
    setOpen(true);
  }
  useImperativeHandle(ref, () => ({ openDialog }), []);

  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        openDialog();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!open || !ready) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const data = await globalSearch(
          admin.token,
          term,
          ["users", "repos", "commits"],
          10,
        );
        if (current) setRows(searchRows(data?.results || {}));
      } catch {
        if (current) setFailed(true);
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [admin, open, ready, term]);

  useEffect(() => {
    activeRow.current?.scrollIntoView({ block: "nearest" });
  }, [selected, rows]);

  function choose(path) {
    setOpen(false);
    navigate(path);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing || !rows?.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setSelected((i) => Math.max(0, Math.min(rows.length - 1, i + delta)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(rows[selected].path);
    }
  }

  return (
    <Dialog
      title="全局搜索"
      width={864}
      height={600}
      mobileFullscreen
      open={open}
      onOpenChange={setOpen}
      footer={<Button onClick={() => setOpen(false)}>关闭</Button>}
    >
      <div className="global-search">
        <SearchInput
          autoFocus
          aria-label="搜索用户、仓库与提交"
          placeholder="搜索用户、仓库与提交…"
          value={query}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next);
            if (next.trim() !== term) {
              setRows(null);
              setFailed(false);
              setSelected(0);
            }
          }}
          onKeyDown={handleKey}
        />
        <ScrollArea label="搜索结果区域" className="global-search-results">
          {!ready ? (
            <p>
              输入至少 2 个字符开始搜索。使用 ↑ ↓ 切换，Enter 打开，Esc 关闭。
            </p>
          ) : failed ? (
            <p role="alert">搜索失败，请重试。</p>
          ) : !rows ? (
            <Loading label="搜索中…" />
          ) : !rows.length ? (
            <p role="status">没有找到匹配结果“{term}”</p>
          ) : (
            <ContentList aria-label="搜索结果">
              {rows.map(({ path, ...item }, index) => (
                <li key={path + index}>
                  <ListRow className="global-search-row">
                    <Button
                      variant="ghost"
                      ref={selected === index ? activeRow : null}
                      aria-current={selected === index || undefined}
                      onClick={() => choose(path)}
                    >
                      <span>{item.category}</span>
                      <span className="global-search-summary">
                        <strong title={item.title}>{item.title}</strong>
                        {item.description && (
                          <span title={item.description}>
                            {item.description}
                          </span>
                        )}
                      </span>
                      {item.meta && <span>{item.meta}</span>}
                    </Button>
                  </ListRow>
                </li>
              ))}
            </ContentList>
          )}
        </ScrollArea>
      </div>
    </Dialog>
  );
}
