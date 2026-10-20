import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
} from "@shared/state";
import {
  getLicenseName,
  getStandardLicenseLink,
} from "@/utils/metadata-helpers";
export default view(function Page_LicenseCard({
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
    metadata: {
      type: Object,
      required: true,
    },
  });
  const licenseName = derived(() => {
    if (props.metadata.license_name) {
      return props.metadata.license_name;
    }
    return props.metadata.license
      ? getLicenseName(props.metadata.license)
      : "Unknown";
  });
  const licenseLink = derived(() => {
    if (props.metadata.license_link) {
      return props.metadata.license_link;
    }
    return props.metadata.license
      ? getStandardLicenseLink(props.metadata.license)
      : null;
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get licenseName() {
        return licenseName;
      },
      get licenseLink() {
        return licenseLink;
      },
      get getLicenseName() {
        return getLicenseName;
      },
      get getStandardLicenseLink() {
        return getStandardLicenseLink;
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
      <div data-r096bbcbb={""} className={classes("card")}>
        <h3
          data-r096bbcbb={""}
          className={classes(
            "font-semibold mb-3 text-gray-900 dark:text-white",
          )}
        >
          {"License"}
        </h3>
        <div data-r096bbcbb={""} className={classes("space-y-2")}>
          <div
            data-r096bbcbb={""}
            className={classes("flex items-center gap-2")}
          >
            <div
              data-r096bbcbb={""}
              className={classes(
                "i-carbon-document text-base text-blue-500 dark:text-blue-400",
              )}
            ></div>
            <span
              data-r096bbcbb={""}
              className={classes("font-medium text-gray-900 dark:text-white")}
            >
              {display(_ctx.licenseName)}
            </span>
          </div>
          {_ctx.licenseLink ? (
            <a
              data-r096bbcbb={""}
              href={_ctx.licenseLink}
              target={"_blank"}
              rel={"noopener noreferrer"}
              className={classes(
                "text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1",
              )}
            >
              {" View License "}
              <div
                data-r096bbcbb={""}
                className={classes("i-carbon-launch text-xs")}
              ></div>
            </a>
          ) : null}
        </div>
      </div>
    </>
  );
});
