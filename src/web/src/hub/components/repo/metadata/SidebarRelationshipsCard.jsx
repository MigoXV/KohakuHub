import { Button } from "@eacsu/mina-ui";
import { view, bindings, cell, derived, withDefaults } from "@shared/state";
import { getLicenseName, getLanguageName } from "@/utils/metadata-helpers";
import { RouterLink } from "@shared/router";
import AccountAvatar from "@/components/profile/AccountAvatar";
export default view(function Page_SidebarRelationshipsCard({
  props: __props,
  lifecycle: ___life,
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
    namespaceLink: {
      type: String,
      required: true,
    },
    metadata: {
      type: Object,
      default: () => ({}),
    },
    repoType: {
      type: String,
      required: true,
    },
  });
  const INITIAL_SHOW = 2;
  const baseModelsExpanded = cell(false);
  const datasetsExpanded = cell(false);
  const allBaseModels = derived(() => {
    if (props.repoType === "dataset" || !props.metadata.base_model) return [];
    return Array.isArray(props.metadata.base_model)
      ? props.metadata.base_model
      : [props.metadata.base_model];
  });
  const visibleBaseModels = derived(() => {
    if (
      baseModelsExpanded.value ||
      allBaseModels.value.length <= INITIAL_SHOW
    ) {
      return allBaseModels.value;
    }
    return allBaseModels.value.slice(0, INITIAL_SHOW);
  });
  const hasMoreBaseModels = derived(() => {
    return allBaseModels.value.length > INITIAL_SHOW;
  });
  const remainingBaseModels = derived(() => {
    return allBaseModels.value.length - INITIAL_SHOW;
  });
  const allDatasets = derived(() => {
    if (props.repoType === "dataset" || !props.metadata.datasets) return [];
    return Array.isArray(props.metadata.datasets)
      ? props.metadata.datasets
      : [props.metadata.datasets];
  });
  const visibleDatasets = derived(() => {
    if (datasetsExpanded.value || allDatasets.value.length <= INITIAL_SHOW) {
      return allDatasets.value;
    }
    return allDatasets.value.slice(0, INITIAL_SHOW);
  });
  const hasMoreDatasets = derived(() => {
    return allDatasets.value.length > INITIAL_SHOW;
  });
  const remainingDatasets = derived(() => {
    return allDatasets.value.length - INITIAL_SHOW;
  });
  const hasContent = derived(() => {
    // Always show card since we always have author
    return true;
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get INITIAL_SHOW() {
        return INITIAL_SHOW;
      },
      get baseModelsExpanded() {
        return baseModelsExpanded;
      },
      get datasetsExpanded() {
        return datasetsExpanded;
      },
      get allBaseModels() {
        return allBaseModels;
      },
      get visibleBaseModels() {
        return visibleBaseModels;
      },
      get hasMoreBaseModels() {
        return hasMoreBaseModels;
      },
      get remainingBaseModels() {
        return remainingBaseModels;
      },
      get allDatasets() {
        return allDatasets;
      },
      get visibleDatasets() {
        return visibleDatasets;
      },
      get hasMoreDatasets() {
        return hasMoreDatasets;
      },
      get remainingDatasets() {
        return remainingDatasets;
      },
      get hasContent() {
        return hasContent;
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
    <section className="repo-details">
      <h3>仓库详情</h3>
      <RouterLink to={_ctx.namespaceLink} className="repo-author">
        <AccountAvatar
          namespace={_ctx.namespace}
          namespaceLink={_ctx.namespaceLink}
        />
        <span>
          <strong>{_ctx.namespace}</strong>
          <small>作者</small>
        </span>
      </RouterLink>
      <dl>
        {!_ctx.metadataInHeader && _ctx.metadata.license && (
          <div>
            <dt>许可证</dt>
            <dd>
              {_ctx.metadata.license === "apache-2.0"
                ? "Apache 2.0"
                : getLicenseName(String(_ctx.metadata.license))}
            </dd>
          </div>
        )}
        {!_ctx.metadataInHeader &&
          _ctx.repoType !== "dataset" &&
          _ctx.metadata.library_name && (
            <div>
              <dt>框架</dt>
              <dd>
                {_ctx.metadata.library_name === "transformers"
                  ? "Transformers"
                  : _ctx.metadata.library_name}
              </dd>
            </div>
          )}
        {_ctx.repoType !== "dataset" && _ctx.metadata.language?.length > 0 && (
          <div>
            <dt>语言</dt>
            <dd>
              {[..._ctx.metadata.language]
                .map(
                  (lang) =>
                    ({ en: "英语", zh: "中文", ja: "日语" })[lang] ||
                    getLanguageName(lang),
                )
                .join("、")}
            </dd>
          </div>
        )}
        {_ctx.sha && (
          <div>
            <dt>提交</dt>
            <dd>{_ctx.sha.slice(0, 7)}</dd>
          </div>
        )}
      </dl>
      {_ctx.allBaseModels.length > 0 && (
        <section className="repo-relationship-section">
          <h3>基础模型</h3>
          {_ctx.visibleBaseModels.map((model) => (
            <RouterLink key={model} to={"/models/" + model}>
              {model}
            </RouterLink>
          ))}
          {_ctx.hasMoreBaseModels && (
            <Button
              variant="ghost"
              onClick={() => {
                _ctx.baseModelsExpanded = !_ctx.baseModelsExpanded;
              }}
            >
              {_ctx.baseModelsExpanded ? "收起" : "显示更多"}
            </Button>
          )}
        </section>
      )}
      {_ctx.allDatasets.length > 0 && (
        <section className="repo-relationship-section">
          <h3>数据集</h3>
          {_ctx.visibleDatasets.map((dataset) => (
            <RouterLink key={dataset} to={"/datasets/" + dataset}>
              {dataset}
            </RouterLink>
          ))}
          {_ctx.hasMoreDatasets && (
            <Button
              variant="ghost"
              onClick={() => {
                _ctx.datasetsExpanded = !_ctx.datasetsExpanded;
              }}
            >
              {_ctx.datasetsExpanded ? "收起" : "显示更多"}
            </Button>
          )}
        </section>
      )}
    </section>
  );
});
