import { Button, Loading } from "@eacsu/mina-ui";
import { showMessage, FormField, ModelInput } from "@shared/ui";
import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  display,
  each,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElForm, ElProgress } = UI;

import { repoAPI } from "@/utils/api";
import { formatFileSize } from "@/utils/lfs";
import "./FileUploader.css";
export default view(function Page_FileUploader({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
  expose: __expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    repoType: {
      type: String,
      required: true,
    },
    namespace: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    branch: {
      type: String,
      default: "main",
    },
  });
  const emit = __emit;

  // State
  const files = cell([]);
  const isDragging = cell(false);
  const uploading = cell(false);
  const isHashing = cell(false);
  const hashingProgress = cell(0);
  const hashingFileName = cell("");
  const uploadProgress = cell(0);
  const uploadStatus = cell("");
  const currentFileName = cell("");
  const fileInput = cell(null);
  let clearTimer;
  const locked = derived(
    () => uploading.value || uploadStatus.value === "success",
  );
  const commitForm = cell({
    message: "Upload files via web interface",
    description: "",
  });

  // Computed
  const canUpload = derived(() => {
    return (
      files.value.length > 0 &&
      commitForm.value.message.trim() !== "" &&
      !locked.value &&
      files.value.every((f) => f.path.trim() !== "")
    );
  });

  // Methods
  function handleDrop(e) {
    isDragging.value = false;
    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
  }
  function handleFileSelect(e) {
    const selectedFiles = Array.from(e.target.files);
    addFiles(selectedFiles);
    // Reset input so same file can be selected again
    e.target.value = "";
  }
  function addFiles(newFiles) {
    if (locked.value) return;
    const fileItems = newFiles.map((file) => ({
      file,
      path: file.webkitRelativePath || file.name,
    }));
    files.value.push(...fileItems);
  }
  function removeFile(index) {
    files.value.splice(index, 1);
  }
  function clearFiles() {
    files.value = [];
    isHashing.value = false;
    hashingProgress.value = 0;
    hashingFileName.value = "";
    uploadProgress.value = 0;
    uploadStatus.value = "";
    currentFileName.value = "";
  }
  async function handleUpload() {
    if (!canUpload.value) return;
    uploading.value = true;
    isHashing.value = true;
    hashingProgress.value = 0;
    uploadProgress.value = 0;
    uploadStatus.value = "";
    try {
      await repoAPI.uploadFiles(
        props.repoType,
        props.namespace,
        props.name,
        props.branch,
        {
          files: files.value,
          message: commitForm.value.message,
          description: commitForm.value.description,
        },
        {
          onHashProgress: (fileName, progress) => {
            isHashing.value = true;
            hashingFileName.value = fileName;
            hashingProgress.value = Math.round(progress * 100);
          },
          onUploadProgress: (fileName, progress) => {
            isHashing.value = false;
            currentFileName.value = fileName;
            uploadProgress.value = Math.round(progress * 100);
          },
        },
      );
      uploadStatus.value = "success";
      showMessage.success("文件上传成功");
      emit("upload-success");

      // Clear form after short delay
      clearTimer = setTimeout(() => {
        clearFiles();
        commitForm.value.message = "Upload files via web interface";
        commitForm.value.description = "";
      }, 1000);
    } catch (err) {
      uploadStatus.value = "exception";
      const detail = err.response?.data?.detail;
      const errorMsg =
        err.response?.data?.error ||
        (typeof detail === "string" ? detail : detail?.error) ||
        "文件上传失败，请重试";
      showMessage.error(errorMsg);
      emit("upload-error", err);
      console.error("Upload error:", err);
    } finally {
      uploading.value = false;
    }
  }
  __life.onDispose(() => clearTimeout(clearTimer));

  // Expose methods
  __expose({
    clearFiles,
    handleUpload,
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get files() {
        return files;
      },
      get isDragging() {
        return isDragging;
      },
      get uploading() {
        return uploading;
      },
      get locked() {
        return locked;
      },
      get isHashing() {
        return isHashing;
      },
      get hashingProgress() {
        return hashingProgress;
      },
      get hashingFileName() {
        return hashingFileName;
      },
      get uploadProgress() {
        return uploadProgress;
      },
      get uploadStatus() {
        return uploadStatus;
      },
      get currentFileName() {
        return currentFileName;
      },
      get fileInput() {
        return fileInput;
      },
      get commitForm() {
        return commitForm;
      },
      get canUpload() {
        return canUpload;
      },
      get handleDrop() {
        return handleDrop;
      },
      get handleFileSelect() {
        return handleFileSelect;
      },
      get addFiles() {
        return addFiles;
      },
      get removeFile() {
        return removeFile;
      },
      get clearFiles() {
        return clearFiles;
      },
      get handleUpload() {
        return handleUpload;
      },
      get showMessage() {
        return showMessage;
      },
      get repoAPI() {
        return repoAPI;
      },
      get formatFileSize() {
        return formatFileSize;
      },
    },
    __props,
    {
      $router,
      $route,
      $refs,
    },
  );
  return () => (
    <>
      <div data-r57f3ceea={""} className={classes("file-uploader")}>
        <div
          data-r57f3ceea={""}
          className={classes([
            "upload-zone",
            {
              "is-dragover": _ctx.isDragging,
            },
          ])}
          onDragOver={withEvent(
            (_$event) => {
              if (!_ctx.locked && _$event.dataTransfer.types.includes("Files"))
                _ctx.isDragging = true;
            },
            ["prevent"],
          )}
          onDragLeave={withEvent(
            (_$event) => {
              if (!_$event.currentTarget.contains(_$event.relatedTarget))
                _ctx.isDragging = false;
            },
            ["prevent"],
          )}
          onDrop={withEvent(_ctx.handleDrop, ["prevent"])}
        >
          <h2>拖放文件到此处</h2>
          <p>支持一次上传多个文件。</p>
          <input
            data-r57f3ceea={""}
            ref={(node) => {
              _ctx.$refs["fileInput"] = node;
              _ctx["fileInput"] = node;
            }}
            type={"file"}
            multiple={true}
            hidden
            disabled={_ctx.locked}
            onChange={_ctx.handleFileSelect}
          />
          <Button
            variant="primary"
            disabled={_ctx.locked}
            data-r57f3ceea={""}
            onClick={() => _ctx.$refs.fileInput?.click()}
          >
            选择文件
          </Button>
        </div>
        {_ctx.files.length > 0 ? (
          <div data-r57f3ceea={""} className={classes("mt-6")}>
            <div
              data-r57f3ceea={""}
              className={classes("flex items-center justify-between mb-3")}
            >
              <h3
                data-r57f3ceea={""}
                className={classes("text-lg font-semibold")}
              >
                待上传文件（{_ctx.files.length}）
              </h3>
              <Button
                variant="ghost"
                data-size={"small"}
                disabled={_ctx.locked}
                data-r57f3ceea={""}
                onClick={_ctx.clearFiles}
              >
                <div
                  data-r57f3ceea={""}
                  className={classes("i-carbon-trash-can inline-block mr-1")}
                ></div>
                清空
              </Button>
            </div>
            <div data-r57f3ceea={""} className={classes("file-list")}>
              <>
                {each(
                  _ctx.files,
                  (fileItem, index) => (
                    <div
                      data-r57f3ceea={""}
                      key={index}
                      className={classes("file-item")}
                    >
                      <div data-r57f3ceea={""} className="file-item-info">
                        <div
                          data-r57f3ceea={""}
                          className={classes(
                            "i-carbon-document text-lg text-muted",
                          )}
                        ></div>
                        <div
                          data-r57f3ceea={""}
                          className={classes("flex-1 min-w-0")}
                        >
                          <div data-r57f3ceea={""} className="file-item-name">
                            {display(fileItem.file.name)}
                          </div>
                          <div
                            data-r57f3ceea={""}
                            className={classes(
                              "text-sm text-muted dark:text-muted",
                            )}
                          >
                            {display(_ctx.formatFileSize(fileItem.file.size))}
                          </div>
                        </div>
                        <div data-r57f3ceea={""} className="file-item-path">
                          <ModelInput
                            data-r57f3ceea={""}
                            value={fileItem.path ?? undefined}
                            onValueChange={($event) => {
                              fileItem.path = $event;
                            }}
                            disabled={_ctx.locked}
                            aria-label={`${fileItem.file.name} 的仓库路径`}
                            placeholder="仓库内路径"
                            slots={{
                              prepend: (__slot) => <>{"/"}</>,
                            }}
                          />
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        data-size={"small"}
                        disabled={_ctx.locked}
                        data-r57f3ceea={""}
                        aria-label={`移除 ${fileItem.file.name}`}
                        onClick={(_$event) => {
                          _ctx.removeFile(index);
                        }}
                        className={classes("ml-2")}
                      >
                        <div
                          data-r57f3ceea={""}
                          className={classes("i-carbon-close text-lg")}
                        ></div>
                      </Button>
                    </div>
                  ),
                  undefined,
                )}
              </>
            </div>
          </div>
        ) : null}
        {_ctx.files.length > 0 ? (
          <div
            data-r57f3ceea={""}
            className={classes(
              "mt-6 pt-6 border-t border-line dark:border-line",
            )}
          >
            <h3
              data-r57f3ceea={""}
              className={classes("text-lg font-semibold mb-4")}
            >
              提交详情
            </h3>
            <ElForm
              data-r57f3ceea={""}
              model={_ctx.commitForm}
              labelPosition={"top"}
            >
              <FormField data-r57f3ceea={""} label={"提交信息"} required={true}>
                <ModelInput
                  data-r57f3ceea={""}
                  value={_ctx.commitForm.message ?? undefined}
                  onValueChange={($event) => {
                    _ctx.commitForm.message = $event;
                  }}
                  placeholder={"Upload files via web interface"}
                  disabled={_ctx.locked}
                  maxlength={"100"}
                />
              </FormField>
              <FormField data-r57f3ceea={""} label={"提交说明（选填）"}>
                <ModelInput
                  data-r57f3ceea={""}
                  value={_ctx.commitForm.description ?? undefined}
                  onValueChange={($event) => {
                    _ctx.commitForm.description = $event;
                  }}
                  type={"textarea"}
                  disabled={_ctx.locked}
                  rows={3}
                  placeholder="说明本次上传的内容"
                />
              </FormField>
            </ElForm>
            {_ctx.uploading ? (
              <div data-r57f3ceea={""} className={classes("mb-4")}>
                <div
                  data-r57f3ceea={""}
                  className="file-upload-progress text-sm mb-2"
                  role="status"
                >
                  {display(
                    _ctx.isHashing
                      ? `正在计算 SHA256：${_ctx.hashingFileName}`
                      : `正在上传：${_ctx.currentFileName}`,
                  )}
                </div>
                <ElProgress
                  data-r57f3ceea={""}
                  percentage={
                    _ctx.isHashing ? _ctx.hashingProgress : _ctx.uploadProgress
                  }
                  status={_ctx.uploadStatus}
                  showText={true}
                ></ElProgress>
              </div>
            ) : null}
            <div
              data-r57f3ceea={""}
              className={classes("flex items-center gap-3")}
            >
              <Button
                variant="primary"
                data-size={"large"}
                aria-busy={!!_ctx.uploading}
                disabled={!_ctx.canUpload || _ctx.uploading}
                data-r57f3ceea={""}
                onClick={_ctx.handleUpload}
              >
                {_ctx.uploading && <Loading label="" />}
                {!_ctx.uploading ? (
                  <div
                    data-r57f3ceea={""}
                    className={classes(
                      "i-carbon-cloud-upload inline-block mr-1",
                    )}
                  ></div>
                ) : null}

                {display(_ctx.uploading ? "正在上传…" : "上传文件")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
});
