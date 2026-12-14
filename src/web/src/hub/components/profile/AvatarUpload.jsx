import { Button, Dialog as MinaDialog, Loading } from "@eacsu/mina-ui";

import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  styleObject,
} from "@shared/state";
import { useEffect, useState } from "react";

import "cropperjs";
import { showMessage, dialogs } from "@shared/ui";
import "./AvatarUpload.css";

function DeleteCustomAvatar({ avatarUrl, onDelete }) {
  const [customUrl, setCustomUrl] = useState("");
  useEffect(() => {
    if (!avatarUrl) return;
    const controller = new AbortController();
    fetch(avatarUrl, { method: "HEAD", signal: controller.signal })
      .then((response) => {
        if (
          response.ok &&
          response.headers.get("X-Avatar-Source") === "custom"
        ) {
          setCustomUrl(avatarUrl);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [avatarUrl]);

  if (!avatarUrl || customUrl !== avatarUrl) return null;
  return (
    <Button data-tone="danger" data-size={"small"} onClick={onDelete}>
      <div aria-hidden="true" className="i-carbon-trash-can mr-1" />
      删除
    </Button>
  );
}

export default view(function Page_AvatarUpload({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    entityType: {
      type: String,
      required: true,
      validator: (value) => ["user", "org"].includes(value),
    },
    entityName: {
      type: String,
      required: true,
    },
    uploadFunction: {
      type: Function,
      required: true,
    },
    deleteFunction: {
      type: Function,
      required: true,
    },
  });
  const emit = __emit;
  const fileInput = cell(null);
  const cropperCanvas = cell(null);
  const cropperSelection = cell(null);
  const showCropDialog = cell(false);
  const imageSrc = cell("");
  const uploading = cell(false);
  const avatarError = cell(false);
  const avatarTimestamp = cell(Date.now());
  const currentAvatarUrl = derived(() => {
    if (!props.entityName) return "";
    const collection = props.entityType === "user" ? "users" : "organizations";
    return `/api/${collection}/${encodeURIComponent(props.entityName)}/avatar?fallback=false&t=${avatarTimestamp.value}`;
  });
  function triggerFileInput() {
    fileInput.value?.click();
  }
  async function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    if (
      !["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(
        file.type,
      )
    ) {
      showMessage.error("Only JPEG, PNG, and WebP images are supported");
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1000 * 1000) {
      showMessage.error("Image is too large. Maximum size is 10MB");
      return;
    }

    // Read file and show cropper
    const reader = new FileReader();
    reader.onload = (e) => {
      imageSrc.value = e.target.result;
      showCropDialog.value = true;
    };
    reader.readAsDataURL(file);

    // Clear input for re-selection
    event.target.value = "";
  }
  async function handleCrop() {
    if (!cropperSelection.value) {
      showMessage.error("Cropper not initialized");
      return;
    }
    uploading.value = true;
    try {
      // Get cropped canvas from the selection (cropped area) instead of full canvas
      const canvas = await cropperSelection.value.$toCanvas({
        width: 1024,
        height: 1024,
      });
      if (!canvas) {
        throw new Error("Failed to get cropped canvas");
      }

      // Convert canvas to blob
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error("Failed to create blob"));
            }
          },
          "image/jpeg",
          0.95,
        );
      });

      // Create file from blob
      const file = new File([blob], "avatar.jpg", {
        type: "image/jpeg",
      });

      // Upload
      await props.uploadFunction(props.entityName, file);
      showMessage.success("Avatar uploaded successfully");
      showCropDialog.value = false;
      avatarError.value = false;
      avatarTimestamp.value = Date.now();
      emit("uploaded");
    } catch (error) {
      console.error("Failed to upload avatar:", error);
      showMessage.error(
        error.response?.data?.detail || "Failed to upload avatar",
      );
    } finally {
      uploading.value = false;
    }
  }
  async function handleDelete() {
    try {
      await dialogs.confirm(
        "Delete avatar? This action cannot be undone.",
        "Confirm Delete",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
      await props.deleteFunction(props.entityName);
      showMessage.success("Avatar deleted successfully");
      avatarError.value = false;
      avatarTimestamp.value = Date.now();
      emit("deleted");
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        console.error("Failed to delete avatar:", error);
        showMessage.error("Failed to delete avatar");
      }
    }
  }
  function resetCropper() {
    imageSrc.value = "";
  }
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get fileInput() {
        return fileInput;
      },
      get cropperCanvas() {
        return cropperCanvas;
      },
      get cropperSelection() {
        return cropperSelection;
      },
      get showCropDialog() {
        return showCropDialog;
      },
      get imageSrc() {
        return imageSrc;
      },
      get uploading() {
        return uploading;
      },
      get avatarError() {
        return avatarError;
      },
      get avatarTimestamp() {
        return avatarTimestamp;
      },
      get currentAvatarUrl() {
        return currentAvatarUrl;
      },
      get triggerFileInput() {
        return triggerFileInput;
      },
      get handleFileSelect() {
        return handleFileSelect;
      },
      get handleCrop() {
        return handleCrop;
      },
      get handleDelete() {
        return handleDelete;
      },
      get resetCropper() {
        return resetCropper;
      },
      get showMessage() {
        return showMessage;
      },
      get dialogs() {
        return dialogs;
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
      <div data-rc2cc67e0={""} className={classes("avatar-upload-container")}>
        <div
          data-rc2cc67e0={""}
          className={classes(
            "flex flex-col sm:flex-row items-center sm:items-start gap-4",
          )}
        >
          <div
            data-rc2cc67e0={""}
            className={classes([
              "avatar-preview flex-shrink-0",
              { "avatar-preview-empty": _ctx.avatarError },
            ])}
          >
            {_ctx.currentAvatarUrl && !_ctx.avatarError ? (
              <img
                data-rc2cc67e0={""}
                src={_ctx.currentAvatarUrl}
                alt={"Current avatar"}
                className={classes(
                  "w-24 h-24 rounded-full object-cover border-2 border-line dark:border-line",
                )}
                onError={(_$event) => {
                  _ctx.avatarError = true;
                }}
              />
            ) : (
              <div
                data-rc2cc67e0={""}
                className={classes(
                  "w-24 h-24 rounded-full bg-selected dark:bg-page flex items-center justify-center border-2 border-line dark:border-line",
                )}
              >
                <div
                  data-rc2cc67e0={""}
                  className={classes("text-4xl text-muted")}
                ></div>
              </div>
            )}
          </div>
          <div
            data-rc2cc67e0={""}
            className={classes("flex-1 text-center sm:text-left")}
          >
            <div
              data-rc2cc67e0={""}
              className={classes("flex flex-col sm:flex-row gap-2 mb-2")}
            >
              <Button
                data-size={"small"}
                data-rc2cc67e0={""}
                onClick={_ctx.triggerFileInput}
              >
                <div
                  data-rc2cc67e0={""}
                  className={classes("i-carbon-upload mr-1")}
                ></div>
                {" 上传头像 "}
              </Button>
              <DeleteCustomAvatar
                avatarUrl={_ctx.currentAvatarUrl}
                onDelete={_ctx.handleDelete}
              />
            </div>
            <div data-rc2cc67e0={""} className={classes("text-xs text-muted")}>
              {" 正方形图片，至少 512 × 512 px。文件最大 10 MB。 "}
            </div>
          </div>
        </div>
        <input
          data-rc2cc67e0={""}
          ref={(node) => {
            _ctx.$refs["fileInput"] = node;
            _ctx["fileInput"] = node;
          }}
          type={"file"}
          accept={"image/jpeg,image/jpg,image/png,image/webp"}
          style={styleObject("display: none")}
          onChange={_ctx.handleFileSelect}
        />
        <MinaDialog
          title={"裁剪头像"}
          size="lg"
          open={!!_ctx.showCropDialog}
          onOpenChange={($event) => {
            _ctx.showCropDialog = $event;
            if (!$event) _ctx.resetCropper();
          }}
          busy={!!_ctx.uploading}
          footer={
            <>
              <Button
                data-rc2cc67e0={""}
                onClick={(_$event) => {
                  _ctx.showCropDialog = false;
                }}
              >
                {"取消"}
              </Button>
              <Button
                variant="primary"
                aria-busy={!!_ctx.uploading}
                disabled={_ctx.uploading}
                data-rc2cc67e0={""}
                onClick={_ctx.handleCrop}
              >
                {_ctx.uploading && <Loading label="" />}
                {" 上传头像 "}
              </Button>
            </>
          }
        >
          <div data-rc2cc67e0={""} className={classes("crop-container")}>
            <cropper-canvas
              data-rc2cc67e0={""}
              ref={(node) => {
                _ctx.$refs["cropperCanvas"] = node;
                _ctx["cropperCanvas"] = node;
              }}
              background={true}
              scale-step={"0.1"}
              className={classes("cropper-canvas-element")}
            >
              <cropper-image
                data-rc2cc67e0={""}
                ref={(node) => {
                  _ctx.$refs["cropperImage"] = node;
                  _ctx["cropperImage"] = node;
                }}
                src={_ctx.imageSrc}
                alt={"Crop preview"}
                initial-center-size={"contain"}
                scalable={true}
                translatable={true}
              ></cropper-image>
              <cropper-shade data-rc2cc67e0={""} hidden={true}></cropper-shade>
              <cropper-handle
                data-rc2cc67e0={""}
                action={"select"}
                plain={true}
              ></cropper-handle>
              <cropper-selection
                data-rc2cc67e0={""}
                ref={(node) => {
                  _ctx.$refs["cropperSelection"] = node;
                  _ctx["cropperSelection"] = node;
                }}
                initial-coverage={"1"}
                aspect-ratio={"1"}
                movable={true}
                resizable={true}
                zoomable={true}
              >
                <cropper-grid
                  data-rc2cc67e0={""}
                  role={"grid"}
                  covered={true}
                ></cropper-grid>
                <cropper-crosshair
                  data-rc2cc67e0={""}
                  centered={true}
                ></cropper-crosshair>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"move"}
                  theme-color={"rgba(255, 255, 255, 0.5)"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"n-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"e-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"s-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"w-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"ne-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"nw-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"se-resize"}
                ></cropper-handle>
                <cropper-handle
                  data-rc2cc67e0={""}
                  action={"sw-resize"}
                ></cropper-handle>
              </cropper-selection>
            </cropper-canvas>
          </div>
        </MinaDialog>
      </div>
    </>
  );
});
