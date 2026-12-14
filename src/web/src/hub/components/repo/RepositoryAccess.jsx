import {
  Button,
  Dialog as MinaDialog,
  Dropdown,
  IconButton,
} from "@eacsu/mina-ui";

import { useRef, useState } from "react";
import { showMessage } from "@shared/ui";
import { copyToClipboard } from "@/utils/clipboard";
import DatasetCopy from "@/features/dataset-detail/DatasetCopy";
import "./RepositoryAccess.css";

// Commands are for a POSIX shell. Branch names may contain shell metacharacters.
export function shellArgument(value) {
  return /^[a-zA-Z0-9_:./-]+$/.test(value)
    ? value
    : "'" + value.replaceAll("'", "'\\''") + "'";
}

function Command({ title, description, command }) {
  const [status, setStatus] = useState("");
  async function copy() {
    setStatus(
      (await copyToClipboard(command))
        ? "命令已复制"
        : "复制失败，请选中命令手动复制",
    );
  }
  return (
    <section>
      <h3>{title}</h3>
      <p>{description}</p>
      <div className="repo-command">
        <pre>
          <code>{command}</code>
        </pre>
        <IconButton variant="ghost" onClick={copy} label={`复制${title}命令`}>
          <span
            aria-hidden="true"
            className={
              status === "命令已复制" ? "i-carbon-checkmark" : "i-carbon-copy"
            }
          />
        </IconButton>
      </div>
      {status && <p role="status">{status}</p>}
    </section>
  );
}

export default function RepositoryAccess({
  type,
  namespace,
  name,
  revision,
  info,
  canCopy,
}) {
  const downloadTrigger = useRef(null),
    more = useRef(null);
  const [dialog, setDialog] = useState(null);
  const id = namespace + "/" + name;
  const endpoint = window.location.origin;
  const git = `git clone ${shellArgument(endpoint + "/" + [namespace, name].map(encodeURIComponent).join("/") + ".git")}`;
  const download = `export HF_ENDPOINT=${shellArgument(endpoint)}\nhf download ${shellArgument(id)} --repo-type ${type} --revision ${shellArgument(revision)}`;
  const close = () => setDialog(null);
  const duplicate = () =>
    setDialog(dialog === "clone" ? "copy-from-clone" : "copy");
  return (
    <>
      <Dropdown
        label="更多操作"
        trigger={
          <IconButton
            label="更多操作"
            ref={more}
            variant="ghost"
            className="repo-icon-action repo-more"
          >
            <span
              className="i-carbon-overflow-menu-horizontal"
              aria-hidden="true"
            />
          </IconButton>
        }
        items={[
          {
            id: "copy",
            label: "复制页面链接",
            onSelect: async () => {
              if (await copyToClipboard(window.location.href))
                showMessage.success("链接已复制");
              else showMessage.error("请从地址栏复制链接");
            },
          },
          ...(canCopy
            ? [
                {
                  id: "duplicate",
                  label: "复制到新仓库",
                  onSelect: () => duplicate(),
                },
              ]
            : []),
        ]}
      />
      <Button
        variant="primary"
        ref={downloadTrigger}
        className="repo-download"
        onClick={() => setDialog("clone")}
      >
        <span className="i-carbon-download" aria-hidden="true" />
        克隆与下载
      </Button>
      {dialog === "clone" && (
        <MinaDialog title={"克隆与下载"} size="lg" open onOpenChange={close}>
          <div className={"repo-access-dialog"}>
            <p className="repo-access-source">
              {namespace} / {name} <span className="i-carbon-branch" />{" "}
              <code>{revision}</code>
            </p>
            {info.private && <p>私有仓库需要使用有读取权限的账户登录。</p>}
            <Command
              title="使用 Git 克隆"
              description="Git 默认克隆 main 分支。同名仓库优先匹配模型，指定类型或版本请使用下方下载命令。"
              command={git}
            />
            <Command
              title="使用 Hugging Face CLI 下载"
              description="将所选版本的文件下载到本地缓存。"
              command={download}
            />
            {canCopy && (
              <div className="repo-access-copy">
                需要在站内保留一份独立副本？
                <Button variant="ghost" type="button" onClick={duplicate}>
                  复制到新仓库 <span className="i-carbon-arrow-right" />
                </Button>
              </div>
            )}
          </div>
        </MinaDialog>
      )}
      {canCopy && dialog?.startsWith("copy") && (
        <DatasetCopy
          returnFocusTo={
            dialog === "copy-from-clone"
              ? downloadTrigger.current
              : more.current
          }
          namespace={namespace}
          name={name}
          revision={revision}
          isPrivate={info.private}
          hasXet={revision === "main" && info.hasXetFiles === true}
          onClose={close}
        />
      )}
    </>
  );
}
