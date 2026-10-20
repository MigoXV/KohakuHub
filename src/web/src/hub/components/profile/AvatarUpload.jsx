import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  styleObject,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElButton, ElDialog } = UI;
import "cropperjs";
import { ElMessage, ElMessageBox } from "@shared/ui";
import "./AvatarUpload.css";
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
    if (props.entityType === "user") {
      return `/api/users/${props.entityName}/avatar?t=${avatarTimestamp.value}`;
    } else {
      return `/api/organizations/${props.entityName}/avatar?t=${avatarTimestamp.value}`;
    }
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
      ElMessage.error("Only JPEG, PNG, and WebP images are supported");
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1000 * 1000) {
      ElMessage.error("Image is too large. Maximum size is 10MB");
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
      ElMessage.error("Cropper not initialized");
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
      ElMessage.success("Avatar uploaded successfully");
      showCropDialog.value = false;
      avatarError.value = false;
      avatarTimestamp.value = Date.now();
      emit("uploaded");
    } catch (error) {
      console.error("Failed to upload avatar:", error);
      ElMessage.error(
        error.response?.data?.detail || "Failed to upload avatar",
      );
    } finally {
      uploading.value = false;
    }
  }
  async function handleDelete() {
    try {
      await ElMessageBox.confirm(
        "Delete avatar? This action cannot be undone.",
        "Confirm Delete",
        {
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
          type: "warning",
        },
      );
      await props.deleteFunction(props.entityName);
      ElMessage.success("Avatar deleted successfully");
      avatarError.value = true;
      emit("deleted");
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        console.error("Failed to delete avatar:", error);
        ElMessage.error("Failed to delete avatar");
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
      get ElMessage() {
        return ElMessage;
      },
      get ElMessageBox() {
        return ElMessageBox;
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
            className={classes("avatar-preview flex-shrink-0")}
          >
            {_ctx.currentAvatarUrl && !_ctx.avatarError ? (
              <img
                data-rc2cc67e0={""}
                src={_ctx.currentAvatarUrl}
                alt={"Current avatar"}
                className={classes(
                  "w-24 h-24 rounded-full object-cover border-2 border-gray-200 dark:border-gray-600",
                )}
                onError={(_$event) => {
                  _ctx.avatarError = true;
                }}
              />
            ) : (
              <div
                data-rc2cc67e0={""}
                className={classes(
                  "w-24 h-24 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center border-2 border-gray-300 dark:border-gray-600",
                )}
              >
                <div
                  data-rc2cc67e0={""}
                  className={classes("text-4xl text-gray-400")}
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
              <ElButton
                data-rc2cc67e0={""}
                size={"small"}
                onClick={_ctx.triggerFileInput}
              >
                <div
                  data-rc2cc67e0={""}
                  className={classes("i-carbon-upload mr-1")}
                ></div>
                {" Upload Avatar "}
              </ElButton>
              {!_ctx.avatarError ? (
                <ElButton
                  data-rc2cc67e0={""}
                  size={"small"}
                  type={"danger"}
                  onClick={_ctx.handleDelete}
                >
                  <div
                    data-rc2cc67e0={""}
                    className={classes("i-carbon-trash-can mr-1")}
                  ></div>
                  {" Delete "}
                </ElButton>
              ) : null}
            </div>
            <div
              data-rc2cc67e0={""}
              className={classes("text-xs text-gray-500")}
            >
              {" Recommended: Square image, min 512x512px. Max 10MB. "}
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
        <ElDialog
          data-rc2cc67e0={""}
          modelValue={_ctx.showCropDialog ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.showCropDialog = $event;
          }}
          title={"Crop Avatar"}
          width={"700px"}
          onClose={_ctx.resetCropper}
          slots={{
            footer: (__slot) => (
              <>
                <ElButton
                  data-rc2cc67e0={""}
                  onClick={(_$event) => {
                    _ctx.showCropDialog = false;
                  }}
                >
                  {"Cancel"}
                </ElButton>
                <ElButton
                  data-rc2cc67e0={""}
                  type={"primary"}
                  onClick={_ctx.handleCrop}
                  loading={_ctx.uploading}
                >
                  {" Upload Avatar "}
                </ElButton>
              </>
            ),
          }}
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
        </ElDialog>
      </div>
    </>
  );
});
