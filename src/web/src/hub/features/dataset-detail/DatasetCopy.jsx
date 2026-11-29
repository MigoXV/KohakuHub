import { useState } from "react";
import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router-dom";
import { ElButton, ElDialog } from "@shared/ui";
import { useAuthStore } from "@/stores/auth";
import { repoAPI } from "@/utils/api";

const writableRoles = new Set(["contributor", "write", "admin"]);

function DatasetCopyDialog({
  source,
  revision,
  username,
  organizations,
  onClose,
}) {
  const navigate = useNavigate();
  const [owner, setOwner] = useState(username);
  const [name, setName] = useState(source.name);
  const [visibility, setVisibility] = useState(
    source.private ? "private" : "public",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const target = [owner, name.trim()];
      await repoAPI.duplicateDataset(source.namespace, source.name, {
        repository: target.join("/"),
        revision,
        visibility,
      });
      onClose();
      navigate(`/datasets/${target.map(encodeURIComponent).join("/")}`);
    } catch (error) {
      const response = error.response;
      const detail = response?.data?.detail;
      const message =
        typeof detail === "string" ? detail : response?.data?.error;
      setError(
        typeof message === "string" ? message : "复制失败，请稍后重试。",
      );
      setSubmitting(false);
    }
  }

  return (
    <ElDialog
      modelValue
      title="复制数据集"
      width="min(720px, calc(100% - 32px))"
      className="dataset-copy-dialog"
      closeOnClickModal={false}
      closeOnPressEscape={!submitting}
      showClose={!submitting}
      onUpdateModelValue={onClose}
    >
      <form onSubmit={submit} aria-busy={submitting}>
        <div className="dataset-copy-fields">
          <label>
            所有者
            <select
              disabled={submitting}
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
            >
              <option value={username}>{username}</option>
              {organizations.map(({ name }) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            数据集名称
            <input
              required
              disabled={submitting}
              maxLength={96}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            可见性
            <select
              disabled={submitting}
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
            >
              <option value="private">私有</option>
              <option value="public">公开</option>
            </select>
          </label>
        </div>
        {source.hasXet && (
          <p className="dataset-copy-notice">
            此版本中的 Xet 文件会复用已有的存储分块。
          </p>
        )}
        {source.private && visibility === "public" && (
          <p className="dataset-copy-notice" role="status">
            副本公开后，任何人都可以读取和下载所选版本的文件。
          </p>
        )}
        {error && (
          <p className="dataset-copy-error" role="alert">
            {error}
          </p>
        )}
        <div className="dataset-copy-controls">
          <ElButton
            type="primary"
            nativeType="submit"
            disabled={submitting || !name.trim()}
          >
            {submitting ? "正在复制…" : "复制数据集"}
          </ElButton>
          <ElButton disabled={submitting} onClick={onClose}>
            取消
          </ElButton>
        </div>
      </form>
    </ElDialog>
  );
}

export default observer(function DatasetCopy({
  namespace,
  name,
  isPrivate,
  hasXet,
  revision,
}) {
  const auth = useAuthStore();
  const [open, setOpen] = useState(false);
  const username = auth.username;
  if (!username) return null;
  return (
    <>
      <ElButton className="dataset-copy-trigger" onClick={() => setOpen(true)}>
        复制数据集
      </ElButton>
      {open && (
        <DatasetCopyDialog
          source={{ namespace, name, private: isPrivate, hasXet }}
          revision={revision}
          username={username}
          organizations={auth.organizations.filter(({ role }) =>
            writableRoles.has(role),
          )}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
});
