import { useState } from "react";
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem,
  ElMessage,
} from "@shared/ui";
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
  async function copy() {
    if (await copyToClipboard(command)) ElMessage.success("命令已复制");
    else ElMessage.error("复制失败，请选中命令手动复制");
  }
  return (
    <section>
      <h3>{title}</h3>
      <p>{description}</p>
      <div className="repo-command">
        <pre>
          <code>{command}</code>
        </pre>
        <button type="button" onClick={copy} aria-label={`复制${title}命令`}>
          <span className="i-carbon-copy" />
        </button>
      </div>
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
  const [dialog, setDialog] = useState(null);
  const id = namespace + "/" + name;
  const endpoint = window.location.origin;
  const git = `git clone ${shellArgument(endpoint + "/" + [namespace, name].map(encodeURIComponent).join("/") + ".git")}`;
  const download = `export HF_ENDPOINT=${shellArgument(endpoint)}\nhf download ${shellArgument(id)} --repo-type ${type} --revision ${shellArgument(revision)}`;
  const close = () => setDialog(null);
  const duplicate = () => setDialog("copy");
  return (
    <>
      <ElDropdown
        trigger="click"
        className="repo-more"
        triggerClassName="repo-icon-action"
        slots={{
          dropdown: () => (
            <ElDropdownMenu>
              <ElDropdownItem
                onClick={async () => {
                  if (await copyToClipboard(window.location.href))
                    ElMessage.success("链接已复制");
                  else ElMessage.error("请从地址栏复制链接");
                }}
              >
                复制页面链接
              </ElDropdownItem>
              {canCopy && (
                <ElDropdownItem onClick={duplicate}>
                  复制到新仓库
                </ElDropdownItem>
              )}
            </ElDropdownMenu>
          ),
        }}
      >
        <span
          className="i-carbon-overflow-menu-horizontal"
          aria-hidden="true"
        />
        <span className="sr-only">更多操作</span>
      </ElDropdown>
      <ElButton
        className="repo-download"
        type="primary"
        onClick={() => setDialog("clone")}
      >
        <span className="i-carbon-download" aria-hidden="true" />
        克隆与下载
      </ElButton>
      {dialog === "clone" && (
        <ElDialog
          title="克隆与下载"
          className="repo-access-dialog"
          modelValue
          width="min(712px, calc(100% - 32px))"
          onUpdateModelValue={close}
        >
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
              <button type="button" onClick={duplicate}>
                复制到新仓库 <span className="i-carbon-arrow-right" />
              </button>
            </div>
          )}
        </ElDialog>
      )}
      {canCopy && dialog === "copy" && (
        <DatasetCopy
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
