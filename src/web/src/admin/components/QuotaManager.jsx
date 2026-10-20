import {
  view,
  bindings,
  cell,
  withDefaults,
  classes,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElCard,
  ElButton,
  ElDescriptions,
  ElDescriptionsItem,
  ElProgress,
  ElDivider,
  ElStatistic,
  ElAlert,
  ElForm,
  ElFormItem,
  ElInput,
  ElSkeleton,
} = UI;
import {
  getQuota,
  setQuota,
  recalculateQuota,
  formatBytes,
  parseSize,
} from "@admin/utils/api";
import { ElMessage } from "@shared/ui";
import "./QuotaManager.css";
export default view(function Page_QuotaManager({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    namespace: {
      type: String,
      required: true,
    },
    isOrg: {
      type: Boolean,
      default: false,
    },
    token: {
      type: String,
      required: true,
    },
  });
  const quotaInfo = cell(null);
  const loading = cell(false);
  const editing = cell(false);
  const recalculating = cell(false);
  const debounceTimer = cell(null);

  // Edit form
  const editForm = cell({
    privateQuota: "",
    publicQuota: "",
  });
  async function loadQuota() {
    loading.value = true;
    try {
      quotaInfo.value = await getQuota(
        props.token,
        props.namespace,
        props.isOrg,
      );

      // Update edit form with current values
      editForm.value.privateQuota =
        quotaInfo.value.private_quota_bytes !== null
          ? formatBytes(quotaInfo.value.private_quota_bytes)
          : "unlimited";
      editForm.value.publicQuota =
        quotaInfo.value.public_quota_bytes !== null
          ? formatBytes(quotaInfo.value.public_quota_bytes)
          : "unlimited";
    } catch (error) {
      console.error("Failed to load quota:", error);
      ElMessage.error(
        error.response?.data?.detail?.error ||
          "Failed to load quota information",
      );
    } finally {
      loading.value = false;
    }
  }
  function debouncedLoadQuota() {
    // Clear existing timer
    if (debounceTimer.value) {
      clearTimeout(debounceTimer.value);
    }

    // Set new timer - wait 800ms after last input before loading
    debounceTimer.value = setTimeout(() => {
      if (props.namespace && props.token) {
        loadQuota();
      }
    }, 800);
  }
  async function handleSaveQuota() {
    try {
      const privateBytes = parseSize(editForm.value.privateQuota);
      const publicBytes = parseSize(editForm.value.publicQuota);
      await setQuota(
        props.token,
        props.namespace,
        {
          private_quota_bytes: privateBytes,
          public_quota_bytes: publicBytes,
        },
        props.isOrg,
      );
      ElMessage.success("Quota updated successfully");
      editing.value = false;
      loadQuota();
    } catch (error) {
      console.error("Failed to update quota:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to update quota",
      );
    }
  }
  async function handleRecalculate() {
    recalculating.value = true;
    try {
      await recalculateQuota(props.token, props.namespace, props.isOrg);
      ElMessage.success("Storage recalculated successfully");
      loadQuota();
    } catch (error) {
      console.error("Failed to recalculate:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to recalculate storage",
      );
    } finally {
      recalculating.value = false;
    }
  }
  function formatPercentage(value) {
    return value !== null && value !== undefined
      ? value.toFixed(2) + "%"
      : "N/A";
  }

  // Watch for namespace changes with debounce
  __life.observe(
    () => [props.namespace, props.isOrg, props.token],
    (newVal, oldVal) => {
      // If token changed or isOrg changed (not just typing), load immediately
      const tokenChanged = newVal[2] !== oldVal?.[2];
      const isOrgChanged = newVal[1] !== oldVal?.[1];
      if (tokenChanged || isOrgChanged) {
        // Clear debounce timer and load immediately
        if (debounceTimer.value) {
          clearTimeout(debounceTimer.value);
        }
        if (props.namespace && props.token) {
          loadQuota();
        }
      } else {
        // Namespace changed (user typing), use debounce
        debouncedLoadQuota();
      }
    },
    {
      immediate: true,
    },
  );

  // Cleanup on unmount
  __life.onDispose(() => {
    if (debounceTimer.value) {
      clearTimeout(debounceTimer.value);
    }
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get quotaInfo() {
        return quotaInfo;
      },
      get loading() {
        return loading;
      },
      get editing() {
        return editing;
      },
      get recalculating() {
        return recalculating;
      },
      get debounceTimer() {
        return debounceTimer;
      },
      get editForm() {
        return editForm;
      },
      get loadQuota() {
        return loadQuota;
      },
      get debouncedLoadQuota() {
        return debouncedLoadQuota;
      },
      get handleSaveQuota() {
        return handleSaveQuota;
      },
      get handleRecalculate() {
        return handleRecalculate;
      },
      get formatPercentage() {
        return formatPercentage;
      },
      get getQuota() {
        return getQuota;
      },
      get setQuota() {
        return setQuota;
      },
      get recalculateQuota() {
        return recalculateQuota;
      },
      get formatBytes() {
        return formatBytes;
      },
      get parseSize() {
        return parseSize;
      },
      get ElMessage() {
        return ElMessage;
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
      <div data-r1a7d36e3={""}>
        <ElCard
          data-r1a7d36e3={""}
          loading={_ctx.loading}
          slots={{
            header: (__slot) => (
              <>
                <div
                  data-r1a7d36e3={""}
                  className={classes("flex justify-between items-center")}
                >
                  <span
                    data-r1a7d36e3={""}
                    className={classes("text-xl font-semibold")}
                  >
                    {" Quota Information - "}
                    {display(_ctx.namespace)}
                    {" ("}
                    {display(_ctx.isOrg ? "Organization" : "User")}
                    {") "}
                  </span>
                  <div data-r1a7d36e3={""} className={classes("flex gap-2")}>
                    {!_ctx.editing ? (
                      <ElButton
                        data-r1a7d36e3={""}
                        type={"primary"}
                        onClick={(_$event) => {
                          _ctx.editing = true;
                        }}
                        icon={"Edit"}
                        size={"small"}
                      >
                        {" Edit Quota "}
                      </ElButton>
                    ) : null}
                    <ElButton
                      data-r1a7d36e3={""}
                      onClick={_ctx.handleRecalculate}
                      loading={_ctx.recalculating}
                      icon={"Renew"}
                      size={"small"}
                    >
                      {" Recalculate "}
                    </ElButton>
                  </div>
                </div>
              </>
            ),
          }}
        >
          {_ctx.quotaInfo && !_ctx.editing ? (
            <div data-r1a7d36e3={""}>
              <div data-r1a7d36e3={""} className={classes("quota-section")}>
                <h3
                  data-r1a7d36e3={""}
                  className={classes(
                    "text-lg font-semibold mb-3 flex items-center text-gray-900 dark:text-gray-100",
                  )}
                >
                  <div
                    data-r1a7d36e3={""}
                    className={classes(
                      "i-carbon-locked mr-2 text-orange-600 dark:text-orange-400",
                    )}
                  ></div>
                  {" Private Repositories "}
                </h3>
                <ElDescriptions
                  data-r1a7d36e3={""}
                  column={2}
                  border={true}
                  className={classes("mb-6")}
                >
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Quota"}>
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo.private_quota_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Used"}>
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo.private_used_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Available"}>
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo.private_available_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Usage"}>
                    {display(
                      _ctx.formatPercentage(
                        _ctx.quotaInfo.private_percentage_used,
                      ),
                    )}
                  </ElDescriptionsItem>
                </ElDescriptions>
                {_ctx.quotaInfo.private_quota_bytes !== null ? (
                  <ElProgress
                    data-r1a7d36e3={""}
                    percentage={Math.min(
                      _ctx.quotaInfo.private_percentage_used || 0,
                      100,
                    )}
                    status={
                      _ctx.quotaInfo.private_percentage_used > 90
                        ? "exception"
                        : _ctx.quotaInfo.private_percentage_used > 75
                          ? "warning"
                          : "success"
                    }
                  ></ElProgress>
                ) : null}
              </div>
              <ElDivider data-r1a7d36e3={""}></ElDivider>
              <div data-r1a7d36e3={""} className={classes("quota-section")}>
                <h3
                  data-r1a7d36e3={""}
                  className={classes(
                    "text-lg font-semibold mb-3 flex items-center text-gray-900 dark:text-gray-100",
                  )}
                >
                  <div
                    data-r1a7d36e3={""}
                    className={classes(
                      "i-carbon-unlocked mr-2 text-cyan-600 dark:text-cyan-400",
                    )}
                  ></div>
                  {" Public Repositories "}
                </h3>
                <ElDescriptions
                  data-r1a7d36e3={""}
                  column={2}
                  border={true}
                  className={classes("mb-6")}
                >
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Quota"}>
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo.public_quota_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Used"}>
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo.public_used_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Available"}>
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo.public_available_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r1a7d36e3={""} label={"Usage"}>
                    {display(
                      _ctx.formatPercentage(
                        _ctx.quotaInfo.public_percentage_used,
                      ),
                    )}
                  </ElDescriptionsItem>
                </ElDescriptions>
                {_ctx.quotaInfo.public_quota_bytes !== null ? (
                  <ElProgress
                    data-r1a7d36e3={""}
                    percentage={Math.min(
                      _ctx.quotaInfo.public_percentage_used || 0,
                      100,
                    )}
                    status={
                      _ctx.quotaInfo.public_percentage_used > 90
                        ? "exception"
                        : _ctx.quotaInfo.public_percentage_used > 75
                          ? "warning"
                          : "success"
                    }
                  ></ElProgress>
                ) : null}
              </div>
              <ElDivider data-r1a7d36e3={""}></ElDivider>
              <div data-r1a7d36e3={""} className={classes("quota-section")}>
                <h3
                  data-r1a7d36e3={""}
                  className={classes(
                    "text-lg font-semibold mb-3 flex items-center text-gray-900 dark:text-gray-100",
                  )}
                >
                  <div
                    data-r1a7d36e3={""}
                    className={classes(
                      "i-carbon-data-volume mr-2 text-blue-600 dark:text-blue-400",
                    )}
                  ></div>
                  {" Total Storage "}
                </h3>
                <ElStatistic
                  data-r1a7d36e3={""}
                  title={"Total Storage Used"}
                  value={_ctx.quotaInfo.total_used_bytes}
                  formatter={_ctx.formatBytes}
                ></ElStatistic>
              </div>
            </div>
          ) : _ctx.editing ? (
            <div data-r1a7d36e3={""}>
              <ElAlert
                data-r1a7d36e3={""}
                type={"info"}
                closable={false}
                className={classes("mb-6")}
              >
                <p data-r1a7d36e3={""} className={classes("text-sm")}>
                  {
                    ' Enter quota values as human-readable sizes (e.g., "10GB", "500MB") or "unlimited" for no limit. '
                  }
                </p>
                <p data-r1a7d36e3={""} className={classes("text-sm mt-2")}>
                  {" Common sizes: 1GB, 10GB, 50GB, 100GB, 500GB, 1TB "}
                </p>
              </ElAlert>
              <ElForm
                data-r1a7d36e3={""}
                model={_ctx.editForm}
                labelWidth={"150px"}
              >
                <ElFormItem data-r1a7d36e3={""} label={"Private Quota"}>
                  <ElInput
                    data-r1a7d36e3={""}
                    modelValue={_ctx.editForm.privateQuota ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.editForm.privateQuota = $event;
                    }}
                    placeholder={"e.g., 10GB or unlimited"}
                    slots={{
                      prepend: (__slot) => (
                        <>
                          <div
                            data-r1a7d36e3={""}
                            className={classes("i-carbon-locked")}
                          ></div>
                        </>
                      ),
                    }}
                  ></ElInput>
                  <div
                    data-r1a7d36e3={""}
                    className={classes(
                      "text-xs text-gray-500 dark:text-gray-400 mt-1",
                    )}
                  >
                    {" Current: "}
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo?.private_quota_bytes),
                    )}
                  </div>
                </ElFormItem>
                <ElFormItem data-r1a7d36e3={""} label={"Public Quota"}>
                  <ElInput
                    data-r1a7d36e3={""}
                    modelValue={_ctx.editForm.publicQuota ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.editForm.publicQuota = $event;
                    }}
                    placeholder={"e.g., 50GB or unlimited"}
                    slots={{
                      prepend: (__slot) => (
                        <>
                          <div
                            data-r1a7d36e3={""}
                            className={classes("i-carbon-unlocked")}
                          ></div>
                        </>
                      ),
                    }}
                  ></ElInput>
                  <div
                    data-r1a7d36e3={""}
                    className={classes(
                      "text-xs text-gray-500 dark:text-gray-400 mt-1",
                    )}
                  >
                    {" Current: "}
                    {display(
                      _ctx.formatBytes(_ctx.quotaInfo?.public_quota_bytes),
                    )}
                  </div>
                </ElFormItem>
                <ElFormItem data-r1a7d36e3={""}>
                  <ElButton
                    data-r1a7d36e3={""}
                    type={"primary"}
                    onClick={_ctx.handleSaveQuota}
                  >
                    {"Save Changes"}
                  </ElButton>
                  <ElButton
                    data-r1a7d36e3={""}
                    onClick={(_$event) => {
                      _ctx.editing = false;
                    }}
                  >
                    {"Cancel"}
                  </ElButton>
                </ElFormItem>
              </ElForm>
            </div>
          ) : (
            <ElSkeleton
              data-r1a7d36e3={""}
              rows={6}
              animated={true}
            ></ElSkeleton>
          )}
        </ElCard>
      </div>
    </>
  );
});
