import { Button, Dialog as MinaDialog, Input } from "@eacsu/mina-ui";

import { ChoiceField } from "@shared/ui";
import { useState } from "react";
import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router-dom";

import { useAuthStore } from "@/stores/auth";
import { repoAPI } from "@/utils/api";

const writableRoles = new Set(["contributor", "write", "admin"]);

function DatasetCopyDialog({
  source,
  revision,
  username,
  organizations,
  returnFocusTo,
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
    <MinaDialog
      title={"复制数据集"}
      size="lg"
      open
      returnFocusTo={returnFocusTo}
      onOpenChange={onClose}
      busy={submitting}
    >
      <div className={"dataset-copy-dialog"}>
        <form onSubmit={submit} aria-busy={submitting}>
          <p className="repo-access-source">
            {source.namespace} / {source.name}{" "}
            <span className="i-carbon-branch" /> <code>{revision}</code>
          </p>
          <div className="dataset-copy-fields">
            <label>
              所有者
              <ChoiceField
                disabled={submitting}
                label={"所有者"}
                value={owner}
                onValueChange={(selected) => setOwner(selected)}
                options={[
                  { value: username, label: username },
                  ...organizations.map(({ name }) => ({
                    value: name,
                    label: name,
                  })),
                ]}
              />
            </label>
            <label>
              数据集名称
              <Input
                required
                disabled={submitting}
                maxLength={96}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              可见性
              <ChoiceField
                disabled={submitting}
                label={"可见性"}
                value={visibility}
                onValueChange={(selected) => setVisibility(selected)}
                options={[
                  { value: "private", label: "私有" },
                  { value: "public", label: "公开" },
                ]}
              />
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
            <Button
              variant="primary"
              type={"submit"}
              disabled={submitting || !name.trim()}
            >
              {submitting ? "正在复制…" : "复制数据集"}
            </Button>
            <Button disabled={submitting} onClick={onClose}>
              取消
            </Button>
          </div>
        </form>
      </div>
    </MinaDialog>
  );
}

export default observer(function DatasetCopy({
  namespace,
  name,
  isPrivate,
  hasXet,
  revision,
  returnFocusTo,
  onClose,
}) {
  const auth = useAuthStore();
  if (!auth.username) return null;
  return (
    <DatasetCopyDialog
      returnFocusTo={returnFocusTo}
      source={{ namespace, name, private: isPrivate, hasXet }}
      revision={revision}
      username={auth.username}
      organizations={auth.organizations.filter(({ role }) =>
        writableRoles.has(role),
      )}
      onClose={onClose}
    />
  );
});
