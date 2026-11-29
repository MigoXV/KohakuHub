import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import "@shared/styles/breadcrumb-steps.css";
import api from "@/utils/api";
import { detailPath, displayName, errorText, treePath } from "./model";
import type { Bucket, Entry } from "./model";

type Choice = { label: string; path: string };

export function FilterInput({
  value,
  onChange,
  label,
  scope,
}: {
  value: string;
  onChange: (_value: string) => void;
  label: string;
  scope?: string;
}) {
  return (
    <label className="bucket-filter">
      <span className="i-carbon-search" aria-hidden="true" />
      <input
        type="search"
        aria-label={scope || label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function BucketPath({
  namespace,
  name,
  base,
  prefix,
  disabled,
  onNavigate,
}: {
  namespace: string;
  name: string;
  base: string;
  prefix: string;
  disabled: boolean;
  onNavigate: (_path: string) => void;
}) {
  const [menu, setMenu] = useState<number | null>(null);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [menuError, setMenuError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [validation, setValidation] = useState("");
  const levels = prefix ? prefix.split("/") : [];

  useEffect(() => {
    setMenu(null);
    setEditing(false);
  }, [prefix, base]);

  useEffect(() => {
    if (menu === null) return;
    const controller = new AbortController();
    const parent = prefix.split("/").slice(0, menu).join("/");
    setChoices(null);
    setMenuError("");
    const request =
      menu < 0
        ? api
            .get<
              Bucket[]
            >(`/api/buckets/${encodeURIComponent(namespace)}`, { signal: controller.signal })
            .then(({ data }) =>
              data.map((bucket) => ({
                label: displayName(bucket.id),
                path: detailPath(bucket.id),
              })),
            )
        : api
            .get<Entry[]>(treePath(base, parent), { signal: controller.signal })
            .then(({ data }) =>
              data
                .filter((entry) => entry.type === "directory")
                .map((entry) => ({
                  label: displayName(entry.path),
                  path: entry.path,
                })),
            );
    request.then(setChoices).catch((failure) => {
      if (!controller.signal.aborted) setMenuError(errorText(failure));
    });
    return () => controller.abort();
  }, [menu, prefix, namespace, base]);

  function jump(event: FormEvent) {
    event.preventDefault();
    const path = draft.trim().replace(/^\/+|\/+$/g, "");
    if (
      path &&
      (path.includes("\\") ||
        path.split("/").some((part) => !part || part === "." || part === ".."))
    ) {
      setValidation("请输入由斜线分隔的有效目录路径。");
      return;
    }
    setEditing(false);
    onNavigate(path);
  }

  if (editing)
    return (
      <form className="bucket-path-edit" onSubmit={jump}>
        <label className="sr-only" htmlFor="bucket-prefix">
          对象路径
        </label>
        <input
          id="bucket-prefix"
          autoFocus
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setValidation("");
          }}
        />
        <button type="submit" className="bucket-button bucket-primary">
          跳转
        </button>
        <button
          type="button"
          className="bucket-button"
          onClick={() => setEditing(false)}
        >
          取消
        </button>
        {validation && (
          <p className="bucket-message" role="alert">
            {validation}
          </p>
        )}
      </form>
    );

  return (
    <nav
      className="bucket-pathbar"
      aria-label="存储桶路径"
      onKeyDown={(event) => {
        if (event.key === "Escape") setMenu(null);
      }}
    >
      <div className="breadcrumb-steps">
        {[name, ...levels].map((label, index) => {
          const depth = index - 1;
          const path = levels.slice(0, index).join("/");
          return (
            <div
              className="bucket-crumb breadcrumb-step"
              key={`${index}:${label}`}
              data-open={menu === depth}
            >
              <button
                type="button"
                title={label}
                disabled={disabled}
                onClick={() => {
                  onNavigate(path);
                  setMenu(null);
                }}
                aria-current={index === levels.length ? "location" : undefined}
              >
                {label}
              </button>
              <button
                type="button"
                className="bucket-crumb-arrow"
                aria-label={index === 0 ? "切换存储桶" : `${label} 的同级目录`}
                aria-expanded={menu === depth}
                disabled={disabled}
                onClick={() => setMenu(menu === depth ? null : depth)}
              >
                <span className="i-carbon-chevron-down" aria-hidden="true" />
              </button>
              {menu === depth && (
                <div className="bucket-menu bucket-path-menu">
                  {depth === -1 ? (
                    <Link
                      to={`/buckets?namespace=${encodeURIComponent(namespace)}`}
                      onClick={() => setMenu(null)}
                    >
                      查看存储桶列表
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(levels.slice(0, depth).join("/"));
                        setMenu(null);
                      }}
                    >
                      上一级目录
                    </button>
                  )}
                  {menuError && <p role="alert">{menuError}</p>}
                  {!choices && !menuError && <p role="status">加载中…</p>}
                  {choices?.map((choice) =>
                    depth === -1 ? (
                      <Link
                        key={choice.path}
                        to={choice.path}
                        onClick={() => setMenu(null)}
                      >
                        {choice.label}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        key={choice.path}
                        aria-current={
                          choice.path === path ? "location" : undefined
                        }
                        onClick={() => {
                          onNavigate(choice.path);
                          setMenu(null);
                        }}
                      >
                        {choice.label}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="bucket-quiet bucket-edit-path"
        disabled={disabled}
        onClick={() => {
          setDraft(prefix);
          setValidation("");
          setMenu(null);
          setEditing(true);
        }}
      >
        编辑路径
      </button>
    </nav>
  );
}
