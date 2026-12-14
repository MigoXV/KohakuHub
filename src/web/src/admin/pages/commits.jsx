import { Button, Input } from "@eacsu/mina-ui";
import { ChoiceField, ElTable, ElTableColumn } from "@shared/ui";
import { useState } from "react";
import { observer } from "mobx-react-lite";
import dayjs from "dayjs";

import { useAdminStore } from "@admin/stores/admin";
import { listCommits } from "@admin/utils/api";
import { Report, useReport } from "@admin/components/Report";
import { repoType } from "@admin/components/StatsCard";
import AdminLayout from "@admin/components/AdminLayout";
import "./commits.css";

// The endpoint has no total. One extra record answers whether another page exists.
const fetchCommits = (token, { repo, author, page, size }) =>
  listCommits(token, {
    repo_full_id: repo || undefined,
    username: author || undefined,
    offset: (page - 1) * size,
    limit: size + 1,
  }).then((data) => ({
    ...data,
    commits: repo
      ? data.commits.filter((r) => r.repo_full_id === repo)
      : data.commits,
  }));

export default observer(function Commits() {
  const { token } = useAdminStore();
  const [query, setQuery] = useState({
    repo: "",
    author: "",
    page: 1,
    size: 20,
  });
  const report = useReport(fetchCommits, token, 0, query);
  const [sort, setSort] = useState({ prop: "created_at", order: "descending" });
  const change = (values) => setQuery({ ...query, ...values });
  const rows = (report.data?.commits ?? []).slice(0, query.size);
  if (sort.prop)
    rows.sort((a, b) => {
      const cmp = String(a[sort.prop] ?? "").localeCompare(
        String(b[sort.prop] ?? ""),
        undefined,
        { numeric: true },
      );
      return sort.order === "ascending" ? cmp : -cmp;
    });
  return (
    <AdminLayout>
      <div className="page-container commits-page">
        <div className="admin-page-heading">
          <h1>提交</h1>
        </div>
        <form
          className="commit-filters"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            change({
              repo: form.get("repo").trim(),
              author: form.get("author").trim(),
              page: 1,
            });
          }}
          onReset={() => change({ repo: "", author: "", page: 1 })}
        >
          <label>
            仓库 ID
            <Input name="repo" placeholder="命名空间 / 仓库名" />
          </label>
          <label>
            作者
            <Input name="author" placeholder="按用户名筛选" />
          </label>
          <Button variant="primary" type={"submit"}>
            应用筛选
          </Button>
          <Button type={"reset"}>重置</Button>
        </form>
        <Report report={report} label="提交记录">
          {(data) => (
            <>
              {rows.length ? (
                <ElTable
                  className="admin-commits-table admin-records"
                  data={rows}
                  onSortChange={setSort}
                >
                  <ElTableColumn
                    prop="id"
                    label="ID"
                    width={72}
                    sortable="custom"
                  />
                  <ElTableColumn
                    prop="message"
                    label="提交信息"
                    minWidth={240}
                    slots={{
                      default: ({ row }) => (
                        <div className="admin-cell-stack">
                          <span className="admin-cell-key">
                            {row.message || "无提交说明"}
                          </span>
                          <small>
                            <code title={row.commit_id}>
                              {row.commit_id?.slice(0, 8)}
                            </code>{" "}
                            · {row.branch || "—"}
                          </small>
                        </div>
                      ),
                    }}
                  />
                  <ElTableColumn
                    prop="repo_full_id"
                    label="仓库"
                    sortable="custom"
                    minWidth={180}
                    slots={{
                      default: ({ row }) => (
                        <div className="admin-cell-stack">
                          <span>{row.repo_full_id || "—"}</span>
                          <small>{repoType(row.repo_type)}</small>
                        </div>
                      ),
                    }}
                  />
                  <ElTableColumn
                    prop="username"
                    label="作者"
                    width={130}
                    sortable="custom"
                  />
                  <ElTableColumn
                    prop="created_at"
                    label="创建时间"
                    width={172}
                    sortable="custom"
                    slots={{
                      default: ({ row }) =>
                        row.created_at
                          ? dayjs(row.created_at).format("YYYY-MM-DD HH:mm:ss")
                          : "—",
                    }}
                  />
                </ElTable>
              ) : (
                <p className="admin-note">暂无提交</p>
              )}
              <nav aria-label="提交分页" className="admin-actions">
                <ChoiceField
                  label={"每页条数"}
                  value={query.size}
                  onValueChange={(selected) =>
                    change({ size: Number(selected), page: 1 })
                  }
                  options={[
                    ...[10, 20, 50, 100].map((size) => ({
                      value: size,
                      label: "每页 " + size + " 条",
                    })),
                  ]}
                />
                <Button
                  variant="ghost"
                  disabled={query.page === 1}
                  onClick={() => change({ page: query.page - 1 })}
                >
                  上一页
                </Button>
                第 {query.page} 页
                <Button
                  variant="ghost"
                  disabled={data.commits.length <= query.size}
                  onClick={() => change({ page: query.page + 1 })}
                >
                  下一页
                </Button>
              </nav>
            </>
          )}
        </Report>
      </div>
    </AdminLayout>
  );
});
