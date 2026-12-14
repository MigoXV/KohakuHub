import { Button, Card, CardHeader, Loading } from "@eacsu/mina-ui";

import { showMessage, FormField, ModelInput } from "@shared/ui";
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
  ElDescriptions,
  ElDescriptionsItem,
  ElProgress,
  ElDivider,
  ElStatistic,
  ElAlert,
  ElForm,
  ElSkeleton,
} = UI;
import {
  getQuota,
  setQuota,
  recalculateQuota,
  formatBytes,
  parseSize,
} from "@admin/utils/api";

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
      showMessage.error(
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
      showMessage.success("Quota updated successfully");
      editing.value = false;
      loadQuota();
    } catch (error) {
      console.error("Failed to update quota:", error);
      showMessage.error(
        error.response?.data?.detail?.error || "Failed to update quota",
      );
    }
  }
  async function handleRecalculate() {
    recalculating.value = true;
    try {
      await recalculateQuota(props.token, props.namespace, props.isOrg);
      showMessage.success("Storage recalculated successfully");
      loadQuota();
    } catch (error) {
      console.error("Failed to recalculate:", error);
      showMessage.error(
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
      get showMessage() {
        return showMessage;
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
        <Loading active={_ctx.loading}>
          <Card className="quota-info">
            <CardHeader>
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
                    {display(_ctx.isOrg ? "组织：" : "用户")}
                    {") "}
                  </span>
                  <div data-r1a7d36e3={""} className={classes("flex gap-2")}>
                    {!_ctx.editing ? (
                      <Button
                        variant="primary"
                        data-size={"small"}
                        data-r1a7d36e3={""}
                        onClick={(_$event) => {
                          _ctx.editing = true;
                        }}
                      >
                        {" 编辑配额 "}
                      </Button>
                    ) : null}
                    <Button
                      data-size={"small"}
                      aria-busy={!!_ctx.recalculating}
                      disabled={_ctx.recalculating}
                      data-r1a7d36e3={""}
                      onClick={_ctx.handleRecalculate}
                    >
                      {_ctx.recalculating && <Loading label="" />}
                      {" Recalculate "}
                    </Button>
                  </div>
                </div>
              </>
            </CardHeader>
            {_ctx.quotaInfo && !_ctx.editing ? (
              <div data-r1a7d36e3={""}>
                <div data-r1a7d36e3={""} className={classes("quota-section")}>
                  <h3
                    data-r1a7d36e3={""}
                    className={classes(
                      "text-lg font-semibold mb-3 flex items-center text-ink dark:text-ink",
                    )}
                  >
                    <div
                      data-r1a7d36e3={""}
                      className={classes(
                        "i-carbon-locked mr-2 text-accent dark:text-accent",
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
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"配额"}>
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo.private_quota_bytes),
                      )}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"已用"}>
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo.private_used_bytes),
                      )}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"Available"}>
                      {display(
                        _ctx.formatBytes(
                          _ctx.quotaInfo.private_available_bytes,
                        ),
                      )}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"用量"}>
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
                      "text-lg font-semibold mb-3 flex items-center text-ink dark:text-ink",
                    )}
                  >
                    <div
                      data-r1a7d36e3={""}
                      className={classes(
                        "i-carbon-unlocked mr-2 text-accent dark:text-accent",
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
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"配额"}>
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo.public_quota_bytes),
                      )}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"已用"}>
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo.public_used_bytes),
                      )}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"Available"}>
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo.public_available_bytes),
                      )}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem data-r1a7d36e3={""} label={"用量"}>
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
                      "text-lg font-semibold mb-3 flex items-center text-ink dark:text-ink",
                    )}
                  >
                    <div
                      data-r1a7d36e3={""}
                      className={classes(
                        "i-carbon-data-volume mr-2 text-accent dark:text-accent",
                      )}
                    ></div>
                    {" 存储总用量 "}
                  </h3>
                  <ElStatistic
                    data-r1a7d36e3={""}
                    title={"存储总用量"}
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
                  <FormField data-r1a7d36e3={""} label={"私有配额"}>
                    <ModelInput
                      data-r1a7d36e3={""}
                      value={_ctx.editForm.privateQuota ?? undefined}
                      onValueChange={($event) => {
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
                    />
                    <div
                      data-r1a7d36e3={""}
                      className={classes(
                        "text-xs text-muted dark:text-muted mt-1",
                      )}
                    >
                      {" Current: "}
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo?.private_quota_bytes),
                      )}
                    </div>
                  </FormField>
                  <FormField data-r1a7d36e3={""} label={"公开配额"}>
                    <ModelInput
                      data-r1a7d36e3={""}
                      value={_ctx.editForm.publicQuota ?? undefined}
                      onValueChange={($event) => {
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
                    />
                    <div
                      data-r1a7d36e3={""}
                      className={classes(
                        "text-xs text-muted dark:text-muted mt-1",
                      )}
                    >
                      {" Current: "}
                      {display(
                        _ctx.formatBytes(_ctx.quotaInfo?.public_quota_bytes),
                      )}
                    </div>
                  </FormField>
                  <FormField data-r1a7d36e3={""}>
                    <Button
                      variant="primary"
                      data-r1a7d36e3={""}
                      onClick={_ctx.handleSaveQuota}
                    >
                      {"保存更改"}
                    </Button>
                    <Button
                      data-r1a7d36e3={""}
                      onClick={(_$event) => {
                        _ctx.editing = false;
                      }}
                    >
                      {"取消"}
                    </Button>
                  </FormField>
                </ElForm>
              </div>
            ) : (
              <ElSkeleton
                data-r1a7d36e3={""}
                rows={6}
                animated={true}
              ></ElSkeleton>
            )}
          </Card>
        </Loading>
      </div>
    </>
  );
});
