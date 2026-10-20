import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  styleObject,
  display,
  each,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElButton, ElInput, ElForm, ElFormItem, ElProgress } = UI;
import { ElMessage } from "@shared/ui";
import { repoAPI } from "@/utils/api";
import { formatFileSize } from "@/utils/lfs";
import "./FileUploader.css";
export default view(function Page_FileUploader({
  props: __props,
  lifecycle: ___life,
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
  const commitForm = cell({
    message: "Upload files via web interface",
    description: "",
  });

  // Computed
  const canUpload = derived(() => {
    return (
      files.value.length > 0 &&
      commitForm.value.message.trim() !== "" &&
      !uploading.value &&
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
      ElMessage.success("Files uploaded successfully");
      emit("upload-success");

      // Clear form after short delay
      setTimeout(() => {
        clearFiles();
        commitForm.value.message = "Upload files via web interface";
        commitForm.value.description = "";
      }, 1000);
    } catch (err) {
      uploadStatus.value = "exception";
      const errorMsg = err.response?.data?.detail || "Failed to upload files";
      ElMessage.error(errorMsg);
      emit("upload-error", err);
      console.error("Upload error:", err);
    } finally {
      uploading.value = false;
    }
  }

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
      get ElMessage() {
        return ElMessage;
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
              _ctx.isDragging = true;
            },
            ["prevent"],
          )}
          onDragLeave={withEvent(
            (_$event) => {
              _ctx.isDragging = false;
            },
            ["prevent"],
          )}
          onDrop={withEvent(_ctx.handleDrop, ["prevent"])}
          onClick={(_$event) => {
            _ctx.$refs.fileInput.click();
          }}
        >
          <div data-r57f3ceea={""} className={classes("text-center py-12")}>
            <div
              data-r57f3ceea={""}
              className={classes(
                "i-carbon-cloud-upload text-6xl text-gray-400 dark:text-gray-500 mb-4 inline-block",
              )}
            ></div>
            <div
              data-r57f3ceea={""}
              className={classes("text-lg font-medium mb-2")}
            >
              {" Drop files here or click to browse "}
            </div>
            <div
              data-r57f3ceea={""}
              className={classes(
                "text-sm text-gray-500 dark:text-gray-400 mb-4",
              )}
            >
              {" You can upload multiple files at once "}
            </div>
            <input
              data-r57f3ceea={""}
              ref={(node) => {
                _ctx.$refs["fileInput"] = node;
                _ctx["fileInput"] = node;
              }}
              type={"file"}
              multiple={true}
              className={classes("hidden")}
              onChange={_ctx.handleFileSelect}
            />
            <ElButton
              data-r57f3ceea={""}
              type={"primary"}
              onClick={withEvent(
                (_$event) => {
                  _ctx.$refs.fileInput.click();
                },
                ["stop"],
              )}
            >
              <div
                data-r57f3ceea={""}
                className={classes("i-carbon-document-add inline-block mr-1")}
              ></div>
              {" Choose Files "}
            </ElButton>
          </div>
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
                {" Files to Upload ("}
                {display(_ctx.files.length)}
                {") "}
              </h3>
              <ElButton
                data-r57f3ceea={""}
                size={"small"}
                onClick={_ctx.clearFiles}
              >
                <div
                  data-r57f3ceea={""}
                  className={classes("i-carbon-trash-can inline-block mr-1")}
                ></div>
                {" Clear All "}
              </ElButton>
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
                      <div
                        data-r57f3ceea={""}
                        className={classes("flex items-center gap-3 flex-1")}
                      >
                        <div
                          data-r57f3ceea={""}
                          className={classes(
                            "i-carbon-document text-2xl text-blue-500",
                          )}
                        ></div>
                        <div
                          data-r57f3ceea={""}
                          className={classes("flex-1 min-w-0")}
                        >
                          <div
                            data-r57f3ceea={""}
                            className={classes("font-medium truncate")}
                          >
                            {display(fileItem.file.name)}
                          </div>
                          <div
                            data-r57f3ceea={""}
                            className={classes(
                              "text-sm text-gray-500 dark:text-gray-400",
                            )}
                          >
                            {display(_ctx.formatFileSize(fileItem.file.size))}
                          </div>
                        </div>
                        <div
                          data-r57f3ceea={""}
                          className={classes("flex-shrink-0")}
                          style={styleObject("width: 300px")}
                        >
                          <ElInput
                            data-r57f3ceea={""}
                            modelValue={fileItem.path ?? undefined}
                            onUpdateModelValue={($event) => {
                              fileItem.path = $event;
                            }}
                            size={"small"}
                            placeholder={"Path in repository"}
                            slots={{
                              prepend: (__slot) => <>{"/"}</>,
                            }}
                          ></ElInput>
                        </div>
                      </div>
                      <ElButton
                        data-r57f3ceea={""}
                        size={"small"}
                        text={true}
                        onClick={(_$event) => {
                          _ctx.removeFile(index);
                        }}
                        className={classes("ml-2")}
                      >
                        <div
                          data-r57f3ceea={""}
                          className={classes("i-carbon-close text-lg")}
                        ></div>
                      </ElButton>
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
              "mt-6 pt-6 border-t border-gray-200 dark:border-gray-700",
            )}
          >
            <h3
              data-r57f3ceea={""}
              className={classes("text-lg font-semibold mb-4")}
            >
              {"Commit Information"}
            </h3>
            <ElForm
              data-r57f3ceea={""}
              model={_ctx.commitForm}
              labelPosition={"top"}
            >
              <ElFormItem
                data-r57f3ceea={""}
                label={"Commit message"}
                required={true}
              >
                <ElInput
                  data-r57f3ceea={""}
                  modelValue={_ctx.commitForm.message ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.commitForm.message = $event;
                  }}
                  placeholder={"Upload files via web interface"}
                  maxlength={"100"}
                  showWordLimit={true}
                ></ElInput>
              </ElFormItem>
              <ElFormItem
                data-r57f3ceea={""}
                label={"Commit description (optional)"}
              >
                <ElInput
                  data-r57f3ceea={""}
                  modelValue={_ctx.commitForm.description ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.commitForm.description = $event;
                  }}
                  type={"textarea"}
                  rows={3}
                  placeholder={"Additional details about this upload..."}
                ></ElInput>
              </ElFormItem>
            </ElForm>
            {_ctx.uploading ? (
              <div data-r57f3ceea={""} className={classes("mb-4")}>
                <div
                  data-r57f3ceea={""}
                  className={classes([
                    "text-sm font-medium mb-2",
                    _ctx.isHashing
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-green-600 dark:text-green-400",
                  ])}
                >
                  {display(
                    _ctx.isHashing
                      ? `Calculating SHA256: ${_ctx.hashingFileName}`
                      : `Uploading: ${_ctx.currentFileName}`,
                  )}
                </div>
                <ElProgress
                  data-r57f3ceea={""}
                  percentage={
                    _ctx.isHashing ? _ctx.hashingProgress : _ctx.uploadProgress
                  }
                  status={_ctx.uploadStatus}
                  color={_ctx.isHashing ? "#409eff" : "#67c23a"}
                  showText={true}
                ></ElProgress>
              </div>
            ) : null}
            <div
              data-r57f3ceea={""}
              className={classes("flex items-center gap-3")}
            >
              <ElButton
                data-r57f3ceea={""}
                type={"primary"}
                size={"large"}
                disabled={!_ctx.canUpload}
                loading={_ctx.uploading}
                onClick={_ctx.handleUpload}
              >
                {!_ctx.uploading ? (
                  <div
                    data-r57f3ceea={""}
                    className={classes(
                      "i-carbon-cloud-upload inline-block mr-1",
                    )}
                  ></div>
                ) : null}

                {display(_ctx.uploading ? "Uploading..." : "Upload Files")}
              </ElButton>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
});
