import {
  Button,
  Checkbox,
  Field,
  IconButton,
  Input,
  Loading,
  SearchInput,
  Select,
} from "@eacsu/mina-ui";

import React, {
  Children,
  Fragment,
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { observer, Observer } from "mobx-react-lite";
import { classes } from "./state";
import { RouterLink } from "./router";
import "./styles/controls.css";

// Site-specific controls and bindings for the form and table models.
type Props = Record<string, any>;
const scoped = (props: Props, includeAria = true) =>
  Object.fromEntries(
    Object.entries(props).filter(
      ([name]) =>
        name.startsWith("data-") || (includeAria && name.startsWith("aria-")),
    ),
  );
const slot = (props: Props, name: string, args = {}) =>
  props.slots?.[name] ? (
    <Observer>{() => props.slots[name](args)}</Observer>
  ) : null;
const cx = (...values: any[]) => values.map(classes).filter(Boolean).join(" ");
const content = (props: Props) => props.children ?? slot(props, "default");
export const ElTag = (p: Props) => (
  <span
    {...scoped(p)}
    style={p.style}
    className={cx(
      "el-tag",
      `el-tag--${p.type || "primary"}`,
      `el-tag--${p.size || "default"}`,
      `el-tag--${p.effect || "light"}`,
      p.className,
    )}
  >
    <span className="el-tag__content">{content(p)}</span>
    {p.closable && (
      <Button
        variant="ghost"
        type="button"
        aria-label="移除"
        onClick={p.onClose}
      >
        ×
      </Button>
    )}
  </span>
);
export const ElIcon = (p: Props) => (
  <i {...scoped(p)} className={cx("el-icon", p.className)} style={p.style}>
    {content(p)}
  </i>
);
export const ElDivider = (p: Props) => (
  <div
    {...scoped(p)}
    className={cx(
      "el-divider",
      `el-divider--${p.direction || "horizontal"}`,
      p.className,
    )}
  >
    {p.children && (
      <div className="el-divider__text is-center">{p.children}</div>
    )}
  </div>
);
export const ElEmpty = (p: Props) => (
  <div {...scoped(p)} className={cx("el-empty", p.className)}>
    <div className="el-empty__image">
      <span className="i-carbon-inbox text-6xl opacity-30" />
    </div>
    <div className="el-empty__description">
      <p>{p.description || "暂无数据"}</p>
    </div>
    {p.children}
  </div>
);
export const ElResult = (p: Props) => (
  <div {...scoped(p)} className="el-result">
    <div className="el-result__icon">
      <span className="i-carbon-warning text-5xl" />
    </div>
    <div className="el-result__title">
      <p>{p.title}</p>
    </div>
    <div className="el-result__subtitle">
      <p>{p.subTitle}</p>
    </div>
    <div className="el-result__extra">{slot(p, "extra")}</div>
  </div>
);
export const ElAlert = (p: Props) => {
  const [open, setOpen] = useState(true);
  return open ? (
    <div
      {...scoped(p)}
      role="alert"
      className={cx(
        "el-alert",
        `el-alert--${p.type || "info"}`,
        "is-light",
        p.className,
      )}
    >
      {p.showIcon && <span className="i-carbon-information el-alert__icon" />}
      <div className="el-alert__content">
        {p.title && <span className="el-alert__title">{p.title}</span>}
        <div className="el-alert__description">{content(p)}</div>
      </div>
      {p.closable !== false && (
        <Button
          variant="ghost"
          type="button"
          className="el-alert__close-btn"
          onClick={() => setOpen(false)}
          aria-label="关闭"
        >
          ×
        </Button>
      )}
    </div>
  ) : null;
};
export const ElProgress = (p: Props) => {
  const value = Math.max(0, Math.min(100, Number(p.percentage) || 0));
  return (
    <div
      {...scoped(p)}
      className={cx(
        "el-progress el-progress--line",
        p.status && `is-${p.status}`,
        p.className,
      )}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="el-progress-bar">
        <div
          className="el-progress-bar__outer"
          style={{ height: p.strokeWidth || 6 }}
        >
          <div
            className="el-progress-bar__inner"
            style={{
              width: `${value}%`,
              background: typeof p.color === "string" ? p.color : undefined,
            }}
          />
        </div>
      </div>
      {p.showText !== false && (
        <div className="el-progress__text">
          {p.format ? p.format(value) : `${value}%`}
        </div>
      )}
    </div>
  );
};
export const ElSkeleton = (p: Props) =>
  p.loading === false ? (
    <>{p.children}</>
  ) : (
    <div
      {...scoped(p)}
      className={cx("el-skeleton", { "is-animated": p.animated }, p.className)}
    >
      {Array.from({ length: p.rows || 3 }, (_, i) => (
        <div key={i} className="el-skeleton__item el-skeleton__p" />
      ))}
    </div>
  );
export const ElStatistic = (p: Props) => (
  <div {...scoped(p)} className="el-statistic">
    <div className="el-statistic__head">{p.title}</div>
    <div className="el-statistic__content">
      {slot(p, "prefix")}
      {p.formatter
        ? p.formatter(p.value)
        : Number(p.value || 0).toLocaleString(undefined, {
            maximumFractionDigits: p.precision || 0,
          })}
      {slot(p, "suffix")}
    </div>
  </div>
);

type FormContextValue = {
  model: Props;
  rules: Props;
  errors: Props;
  labelPosition?: string;
  labelWidth?: any;
  validate: (_callback?: any) => Promise<boolean>;
};
const FormContext = createContext<FormContextValue | null>(null);
const ItemContext = createContext<{
  id: string;
  name?: string;
  errorId?: string;
  required?: boolean;
}>({ id: "" });
export const ElForm = observer(
  forwardRef<any, Props>((p, ref) => {
    const [errors, setErrors] = useState<Props>({});
    async function validate(callback?: any) {
      const found: Props = {};
      for (const [name, definition] of Object.entries(p.rules || {}) as [
        string,
        any,
      ][]) {
        const value = name
          .split(".")
          .reduce((obj: any, key: string) => obj?.[key], p.model);
        for (const rule of Array.isArray(definition)
          ? definition
          : [definition]) {
          let error = "";
          if (
            rule.required &&
            (value == null ||
              value === "" ||
              (Array.isArray(value) && !value.length))
          )
            error = rule.message || "This field is required";
          else if (
            rule.min != null &&
            (typeof value === "number" ? value : value?.length) < rule.min
          )
            error = rule.message || `Minimum ${rule.min}`;
          else if (
            rule.max != null &&
            (typeof value === "number" ? value : value?.length) > rule.max
          )
            error = rule.message || `Maximum ${rule.max}`;
          else if (rule.pattern && !rule.pattern.test(value))
            error = rule.message || "Invalid format";
          else if (
            rule.type === "email" &&
            value &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
          )
            error = rule.message || "Invalid email";
          else if (rule.validator)
            await new Promise<void>((resolve) => {
              const result = rule.validator(rule, value, (err: any) => {
                error = err?.message || "";
                resolve();
              });
              if (result?.then)
                result.then(resolve, (err: any) => {
                  error = err.message;
                  resolve();
                });
            });
          if (error) {
            found[name] = error;
            break;
          }
        }
      }
      setErrors(found);
      const valid = Object.keys(found).length === 0;
      if (callback) await callback(valid, found);
      else if (!valid) throw found;
      return valid;
    }
    useImperativeHandle(ref, () => ({
      validate,
      validateField: () => validate(),
      clearValidate: () => setErrors({}),
      resetFields: () => setErrors({}),
    }));
    return (
      <FormContext.Provider
        value={{
          model: p.model || {},
          rules: p.rules || {},
          errors,
          validate,
          labelPosition: p.labelPosition,
          labelWidth: p.labelWidth,
        }}
      >
        <form
          {...scoped(p)}
          className={cx(
            "el-form",
            `el-form--label-${p.labelPosition || "right"}`,
            p.className,
          )}
          style={p.style}
          noValidate={p.noValidate}
          onSubmit={p.onSubmit || ((event) => event.preventDefault())}
        >
          {content(p)}
        </form>
      </FormContext.Provider>
    );
  }),
);
// Form validation is owned by the MobX model. Mina owns labels, controls and errors.
export function FormField(p: Props) {
  const form = useContext(FormContext);
  const error = form?.errors[p.prop];
  const required =
    p.required || [form?.rules[p.prop]].flat().some((rule) => rule?.required);
  if (!p.label)
    return (
      <div className={cx("form-actions", p.className)} style={p.style}>
        {content(p)}
      </div>
    );
  return (
    <Field
      label={p.label}
      className={cx("hub-field", p.className, { "is-required": required })}
      error={error}
      renderControl={({ id, "aria-describedby": errorId }) => (
        <ItemContext.Provider value={{ id, name: p.prop, errorId, required }}>
          <div className="field-content">{content(p)}</div>
        </ItemContext.Provider>
      )}
    />
  );
}
export const ModelInput = forwardRef<any, Props>((p, ref) => {
  const item = useContext(ItemContext),
    input = useRef<HTMLInputElement | HTMLTextAreaElement>(null),
    [show, setShow] = useState(false);
  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    blur: () => input.current?.blur(),
    input: input.current,
  }));
  const change = (event: any) => {
    p.onValueChange?.(event.target.value);
    p.onInput?.(event.target.value);
  };
  const inputProps = {
    ...Object.fromEntries(
      Object.entries(p).filter(([name]) => name.startsWith("aria-")),
    ),
    id: item.id || p.id,
    name: item.name || p.name,
    "aria-label": p["aria-label"],
    "aria-describedby":
      [p["aria-describedby"], item.errorId].filter(Boolean).join(" ") ||
      undefined,
    "aria-invalid": item.errorId ? true : p["aria-invalid"],
    "aria-required": p["aria-required"] ?? (item.required || undefined),
    disabled: p.disabled,
    placeholder: p.placeholder,
    autoComplete: p.autoComplete ?? p.autocomplete,
    maxLength: p.maxlength || p.maxLength,
    readOnly: p.readonly || p.readOnly,
    value: p.value ?? "",
    onChange: change,
    onBlur: p.onBlur,
    onKeyDown: p.onKeydown || p.onKeyDown,
    onKeyUp: p.onKeyup || p.onKeyUp,
    onFocus: p.onFocus,
  };
  if (p.type === "textarea")
    return (
      <div
        {...scoped(p, false)}
        className={cx("el-textarea", p.className)}
        style={p.style}
      >
        <textarea
          {...inputProps}
          ref={input as React.Ref<HTMLTextAreaElement>}
          className="el-textarea__inner"
          rows={p.rows || 3}
          style={{
            minHeight: p.autosize?.minRows
              ? `${p.autosize.minRows * 24}px`
              : undefined,
          }}
        />
      </div>
    );
  const Control = p.slots?.prefix || p.type === "search" ? SearchInput : Input;
  return (
    <div className={cx("hub-control", p.className)} style={p.style}>
      {slot(p, "prepend")}
      <Control
        {...inputProps}
        ref={input as React.Ref<HTMLInputElement>}
        type={p.showPassword && show ? "text" : p.type || "text"}
      />
      {p.clearable && p.value && (
        <IconButton
          label="清除"
          disabled={p.disabled}
          onClick={() => {
            p.onValueChange?.("");
            p.onClear?.();
            p.onInput?.("");
            input.current?.focus();
          }}
        >
          ×
        </IconButton>
      )}
      {p.showPassword && p.value && (
        <IconButton
          label={show ? "隐藏密码" : "显示密码"}
          onClick={() => setShow(!show)}
        >
          <span className="i-carbon-view" />
        </IconButton>
      )}
      {slot(p, "suffix")}
      {slot(p, "append")}
    </div>
  );
});

export function NumericField(p: Props) {
  const item = useContext(ItemContext);
  return (
    <Input
      type="number"
      numberStyle="plain"
      id={item.id || p.id}
      aria-label={p["aria-label"]}
      aria-describedby={item.errorId}
      value={p.value ?? ""}
      min={p.min}
      max={p.max}
      step={p.step}
      disabled={p.disabled}
      onChange={(e) =>
        p.onValueChange?.(
          e.target.value === "" ? undefined : e.target.valueAsNumber,
        )
      }
    />
  );
}
function flatten(children: any): React.ReactElement<Props>[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<Props>(child)
      ? child.type === Fragment
        ? flatten(child.props.children)
        : [child]
      : [],
  );
}
// The empty string means "clear" to Radix, but is a valid filter in the API.
type Choice = string | number | boolean | null;
const choiceKey = (value: Choice) => typeof value + ":" + String(value);
export function ChoiceField<T extends Choice>({
  label,
  value,
  options,
  onValueChange,
  clearable,
  placeholder,
  disabled,
  required,
  className,
}: {
  label?: string;
  value?: T;
  options: { label: string; value: T; disabled?: boolean }[];
  onValueChange: (_value: T) => void;
  clearable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}) {
  const item = useContext(ItemContext);
  const entries = options.map((opt) => ({
    ...opt,
    value: choiceKey(opt.value),
  }));
  const selected = options.find((opt) => Object.is(opt.value, value));
  return (
    <Select
      {...(label ? { label } : { "aria-labelledby": item.id + "-label" })}
      id={item.id || undefined}
      className={className}
      disabled={disabled}
      required={required}
      aria-describedby={item.errorId}
      aria-invalid={!!item.errorId}
      placeholder={placeholder}
      options={
        clearable && !options.some((o) => o.value === "")
          ? [{ label: "清除选择", value: "clear" }, ...entries]
          : entries
      }
      value={selected ? choiceKey(selected.value) : ""}
      onValueChange={(key) => {
        const option = options.find((opt) => choiceKey(opt.value) === key);
        if (option) onValueChange(option.value);
        else if (key === "clear" && clearable) onValueChange("" as T);
      }}
    />
  );
}

export const ElSwitch = (p: Props) => (
  <button
    {...scoped(p)}
    type="button"
    role="switch"
    aria-checked={!!p.modelValue}
    disabled={p.disabled}
    className={cx(
      "el-switch",
      { "is-checked": p.modelValue, "is-disabled": p.disabled },
      p.className,
    )}
    onClick={() => {
      p.onUpdateModelValue?.(!p.modelValue);
      p.onChange?.(!p.modelValue);
    }}
  >
    {p.inactiveText && (
      <span className="el-switch__label el-switch__label--left">
        {p.inactiveText}
      </span>
    )}
    <span className="el-switch__core">
      <span className="el-switch__action" />
    </span>
    {p.activeText && (
      <span className="el-switch__label el-switch__label--right">
        {p.activeText}
      </span>
    )}
  </button>
);
const RadioContext = createContext<Props>({});
export const ElRadioGroup = (p: Props) => (
  <RadioContext.Provider value={p}>
    <div
      {...scoped(p)}
      className={cx("el-radio-group", p.className)}
      style={p.style}
      role="radiogroup"
    >
      {content(p)}
    </div>
  </RadioContext.Provider>
);
function Radio(p: Props) {
  const group = useContext(RadioContext),
    value = p.value ?? p.label,
    checked = Object.is(group.modelValue, value),
    button = p.button;
  return (
    <label
      {...scoped(p)}
      className={cx(
        button ? "el-radio-button" : "el-radio",
        {
          "is-checked": checked,
          "is-active": checked,
          "is-bordered": p.border,
          "is-disabled": p.disabled,
        },
        p.className,
      )}
    >
      <input
        className={
          button ? "el-radio-button__original-radio" : "el-radio__original"
        }
        type="radio"
        name={group.name}
        checked={checked}
        disabled={p.disabled || group.disabled}
        onChange={() => {
          group.onUpdateModelValue?.(value);
          group.onChange?.(value);
        }}
      />
      <span className={button ? "el-radio-button__inner" : "el-radio__label"}>
        {content(p) || p.label}
      </span>
    </label>
  );
}
export const ElRadio = (p: Props) => <Radio {...p} />;
export const ElRadioButton = (p: Props) => <Radio {...p} button />;

export const ElCollapse = (p: Props) => (
  <div {...scoped(p)} className={cx("el-collapse", p.className)}>
    {content(p)}
  </div>
);
export const ElCollapseItem = (p: Props) => (
  <details {...scoped(p)} className="el-collapse-item" open={p.defaultOpen}>
    <summary className="el-collapse-item__header">
      {slot(p, "title") || p.title}
      <span className="el-collapse-item__arrow">›</span>
    </summary>
    <div className="el-collapse-item__wrap">
      <div className="el-collapse-item__content">{content(p)}</div>
    </div>
  </details>
);
export const ElBreadcrumb = (p: Props) => (
  <nav
    {...scoped(p)}
    className={cx("el-breadcrumb", p.className)}
    aria-label="Breadcrumb"
  >
    {Children.toArray(p.children).map((child, i) => (
      <Fragment key={i}>
        {i > 0 && (
          <span className="el-breadcrumb__separator">{p.separator || "/"}</span>
        )}
        {child}
      </Fragment>
    ))}
  </nav>
);
export const ElBreadcrumbItem = (p: Props) => (
  <span {...scoped(p)} className="el-breadcrumb__item">
    {p.to ? (
      <RouterLink to={p.to} className="el-breadcrumb__inner is-link">
        {content(p)}
      </RouterLink>
    ) : (
      <span className="el-breadcrumb__inner">{content(p)}</span>
    )}
  </span>
);
export const ElDescriptions = (p: Props) => (
  <section
    {...scoped(p)}
    className={cx("el-descriptions", p.border && "is-bordered", p.className)}
  >
    {p.title && (
      <div className="el-descriptions__header">
        <div className="el-descriptions__title">{p.title}</div>
      </div>
    )}
    <div className="el-descriptions__body">
      <dl
        className="react-descriptions"
        style={{
          gridTemplateColumns: `repeat(${p.column || 3},minmax(0,1fr))`,
        }}
      >
        {content(p)}
      </dl>
    </div>
  </section>
);
export const ElDescriptionsItem = (p: Props) => (
  <div
    {...scoped(p)}
    className="react-description"
    style={{ gridColumn: `span ${p.span || 1}` }}
  >
    <dt className="el-descriptions__label">{p.label}</dt>
    <dd className="el-descriptions__content">{content(p)}</dd>
  </div>
);

export const ElTableColumn = (_p: Props) => null;
export const ElTable = observer(
  forwardRef<any, Props>((p, ref) => {
    const [selected, setSelected] = useState<any[]>([]),
      [sort, setSort] = useState<{ prop?: string; order?: string }>({});
    const columns = flatten(p.children).filter(
      (child) => child.type === ElTableColumn,
    );
    const rows = [...(p.data || [])];
    if (
      sort.prop &&
      sort.order &&
      !columns.some(
        (c) => c.props.prop === sort.prop && c.props.sortable === "custom",
      )
    )
      rows.sort(
        (a, b) =>
          String(a[sort.prop!] ?? "").localeCompare(
            String(b[sort.prop!] ?? ""),
            undefined,
            { numeric: true },
          ) * (sort.order === "ascending" ? 1 : -1),
      );
    const select = (next: any[]) => {
      setSelected(next);
      p.onSelectionChange?.(next);
    };
    useImperativeHandle(ref, () => ({
      clearSelection: () => select([]),
      toggleRowSelection: (row: any, on: boolean) =>
        select(on ? [...selected, row] : selected.filter((r) => r !== row)),
    }));
    return (
      <div
        {...scoped(p)}
        className={cx(
          "el-table el-table--fit el-table--enabled-hover el-table--layout-fixed",
          { "el-table--border": p.border, "el-table--striped": p.stripe },
          p.className,
        )}
        style={{ ...p.style, maxHeight: p.maxHeight, height: p.height }}
      >
        <div className="el-table__inner-wrapper">
          <div className="el-table__body-wrapper">
            <table className="react-table">
              <thead>
                <tr>
                  {columns.map((column, i) => {
                    const c = column.props;
                    return (
                      <th
                        key={i}
                        className="el-table__cell"
                        style={{
                          width:
                            typeof c.width === "string" && /^\d+$/.test(c.width)
                              ? Number(c.width)
                              : c.width,
                          minWidth:
                            typeof c.minWidth === "string" &&
                            /^\d+$/.test(c.minWidth)
                              ? Number(c.minWidth)
                              : c.minWidth,
                          textAlign: c.align || "left",
                        }}
                      >
                        <div className="cell">
                          {c.type === "selection" ? (
                            <Checkbox
                              aria-label="全选"
                              checked={
                                rows.length > 0 &&
                                rows.every((r) => selected.includes(r))
                              }
                              onChange={(e) =>
                                select(e.target.checked ? rows : [])
                              }
                            />
                          ) : (
                            <Button
                              variant="ghost"
                              type="button"
                              className="react-column-label"
                              disabled={!c.sortable}
                              onClick={() => {
                                const order =
                                  sort.prop !== c.prop ||
                                  sort.order === "descending"
                                    ? "ascending"
                                    : "descending";
                                setSort({ prop: c.prop, order });
                                p.onSortChange?.({ prop: c.prop, order });
                              }}
                            >
                              {c.label}
                              {c.sortable && (
                                <span className="ml-1 opacity-40">↕</span>
                              )}
                            </Button>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr
                    key={
                      typeof p.rowKey === "function"
                        ? p.rowKey(row)
                        : (row[p.rowKey] ?? row.id ?? index)
                    }
                    className={cx("el-table__row", {
                      "el-table__row--striped": p.stripe && index % 2,
                      "is-selected": selected.includes(row),
                    })}
                    onClick={(event) => p.onRowClick?.(row, undefined, event)}
                  >
                    {columns.map((column, i) => {
                      const c = column.props;
                      return (
                        <td
                          key={i}
                          className="el-table__cell"
                          style={{ textAlign: c.align || "left" }}
                        >
                          <div className="cell">
                            {c.type === "selection" ? (
                              <Checkbox
                                aria-label={`选择第 ${index + 1} 行`}
                                checked={selected.includes(row)}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  select(
                                    e.target.checked
                                      ? [...selected, row]
                                      : selected.filter((r) => r !== row),
                                  )
                                }
                              />
                            ) : c.type === "index" ? (
                              index + 1
                            ) : c.slots?.default ? (
                              slot(c, "default", {
                                row,
                                $index: index,
                                column: c,
                              })
                            ) : c.formatter ? (
                              c.formatter(row, c, row[c.prop], index)
                            ) : row[c.prop] == null ? (
                              ""
                            ) : (
                              String(row[c.prop])
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && (
              <div className="el-table__empty-block">
                <span className="el-table__empty-text">
                  {slot(p, "empty") || p.emptyText || "暂无数据"}
                </span>
              </div>
            )}
          </div>
        </div>
        {p.loading && <Loading label="加载中" />}
      </div>
    );
  }),
);
export const ElPagination = (p: Props) => {
  const page = p.currentPage || 1,
    size = p.pageSize || 10,
    count = Math.max(1, Math.ceil((p.total || 0) / size));
  const change = (value: number) => {
    p.onUpdateCurrentPage?.(value);
    p.onCurrentChange?.(value);
  };
  return (
    <div
      {...scoped(p)}
      className={cx(
        "el-pagination",
        { "is-background": p.background },
        p.className,
      )}
    >
      <span className="el-pagination__total">Total {p.total || 0}</span>
      {p.pageSizes && (
        <ChoiceField
          label="Page size"
          value={size}
          options={p.pageSizes.map((n: number) => ({
            value: n,
            label: n + "/page",
          }))}
          onValueChange={(n) => {
            p.onUpdatePageSize?.(n);
            p.onSizeChange?.(n);
          }}
        />
      )}
      <Button
        variant="ghost"
        type="button"
        className="btn-prev"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        ‹
      </Button>
      <ul className="el-pager">
        {Array.from(
          { length: Math.min(count, 7) },
          (_, i) => Math.max(1, Math.min(page - 3, count - 6)) + i,
        ).map((value) => (
          <li key={value}>
            <Button
              variant="ghost"
              type="button"
              className={page === value ? "is-active" : ""}
              onClick={() => change(value)}
              aria-label={`Page ${value}`}
            >
              {value}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="ghost"
        type="button"
        className="btn-next"
        aria-label="Next page"
        disabled={page >= count}
        onClick={() => change(page + 1)}
      >
        ›
      </Button>
    </div>
  );
};
export { showMessage, dialogs } from "./feedback";
