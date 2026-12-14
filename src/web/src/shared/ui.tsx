import React, {
  Children,
  Fragment,
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { observer, Observer } from "mobx-react-lite";
import { classes } from "./state";
import { NavigationContext, RouterLink } from "./router";
import "./styles/controls.css";
import { AnchoredPanel } from "./overlays";

// React controls retain the existing Element theme and DOM class names.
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
export const LoadingMask = () => (
  <div className="el-loading-mask" role="status" aria-label="加载中">
    <div className="el-loading-spinner">
      <span className="i-carbon-circle-dash animate-spin inline-block text-3xl" />
    </div>
  </div>
);

export const ElButton = forwardRef<HTMLButtonElement, Props>((p, ref) => (
  <button
    {...scoped(p)}
    ref={ref}
    style={p.style}
    type={p.nativeType || "button"}
    disabled={p.disabled || p.loading}
    aria-busy={!!p.loading}
    onClick={p.onClick}
    className={cx(
      "el-button",
      p.type && p.type !== "default" && `el-button--${p.type}`,
      p.size && `el-button--${p.size}`,
      {
        "is-plain": p.plain,
        "is-circle": p.circle,
        "is-text": p.text,
        "is-link": p.link,
        "is-round": p.round,
        "is-disabled": p.disabled,
        "is-loading": p.loading,
      },
      p.className,
    )}
  >
    {p.loading && <span className="i-carbon-circle-dash animate-spin mr-1" />}
    <span>{content(p)}</span>
  </button>
));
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
      <button type="button" aria-label="移除" onClick={p.onClose}>
        ×
      </button>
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
        <button
          type="button"
          className="el-alert__close-btn"
          onClick={() => setOpen(false)}
          aria-label="关闭"
        >
          ×
        </button>
      )}
    </div>
  ) : null;
};
export const ElCard = (p: Props) => (
  <section
    {...scoped(p)}
    className={cx("el-card", `is-${p.shadow || "always"}-shadow`, p.className)}
    style={p.style}
  >
    {(p.header || p.slots?.header) && (
      <div className="el-card__header">{p.header || slot(p, "header")}</div>
    )}
    <div className="el-card__body" style={p.bodyStyle}>
      {content(p)}
    </div>
    {p.slots?.footer && (
      <div className="el-card__footer">{slot(p, "footer")}</div>
    )}
  </section>
);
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
export function ElFormItem(p: Props) {
  const form = useContext(FormContext),
    id = useId();
  const error = form?.errors[p.prop];
  const errorId = error ? `${id}-error` : undefined;
  const required =
    p.required ||
    (Array.isArray(form?.rules[p.prop])
      ? form!.rules[p.prop]
      : [form?.rules[p.prop]]
    ).some((r: any) => r?.required);
  return (
    <ItemContext.Provider value={{ id, name: p.prop, errorId, required }}>
      <div
        {...scoped(p)}
        className={cx(
          "el-form-item",
          form?.labelPosition === "top" && "el-form-item--label-top",
          {
            "is-error": !!error,
            "is-required": required,
            "asterisk-left": required,
          },
          p.className,
        )}
        style={p.style}
      >
        {p.label && (
          <label
            className="el-form-item__label"
            htmlFor={id}
            style={{
              width:
                form?.labelPosition === "top" ? undefined : form?.labelWidth,
            }}
          >
            {p.label}
          </label>
        )}
        <div className="el-form-item__content">
          {content(p)}
          {error && (
            <div id={errorId} className="el-form-item__error" role="alert">
              {error}
            </div>
          )}
        </div>
      </div>
    </ItemContext.Provider>
  );
}
export const ElInput = forwardRef<any, Props>((p, ref) => {
  const item = useContext(ItemContext),
    input = useRef<HTMLInputElement | HTMLTextAreaElement>(null),
    [show, setShow] = useState(false);
  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    blur: () => input.current?.blur(),
    input: input.current,
  }));
  const change = (event: any) => {
    p.onUpdateModelValue?.(event.target.value);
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
    value: p.modelValue ?? p.value ?? "",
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
  return (
    <div
      {...scoped(p, false)}
      className={cx(
        "el-input",
        p.size && `el-input--${p.size}`,
        {
          "is-disabled": p.disabled,
          "el-input--suffix": p.clearable || p.showPassword,
        },
        p.className,
      )}
      style={p.style}
    >
      {p.slots?.prepend && (
        <div className="el-input-group__prepend">{slot(p, "prepend")}</div>
      )}
      <div className="el-input__wrapper">
        {(p.prefixIcon || p.slots?.prefix) && (
          <span className="el-input__prefix">
            {slot(p, "prefix") || <span className="i-carbon-locked" />}
          </span>
        )}
        <input
          {...inputProps}
          ref={input as React.Ref<HTMLInputElement>}
          type={p.showPassword && show ? "text" : p.type || "text"}
          className="el-input__inner"
          onChange={change}
          onBlur={(event) => {
            p.onBlur?.(event);
            p.onChange?.(event.target.value);
          }}
        />
        {(p.clearable || p.showPassword || p.slots?.suffix) && (
          <span className="el-input__suffix">
            {slot(p, "suffix")}
            {p.clearable && p.modelValue && (
              <button
                type="button"
                aria-label="Clear"
                onClick={() => {
                  p.onUpdateModelValue?.("");
                  p.onClear?.();
                  p.onInput?.("");
                }}
              >
                ×
              </button>
            )}
            {p.showPassword && p.modelValue && (
              <button
                type="button"
                aria-label={show ? "隐藏密码" : "显示密码"}
                onClick={() => setShow(!show)}
              >
                <span className="i-carbon-view" />
              </button>
            )}
          </span>
        )}
      </div>
      {p.slots?.append && (
        <div className="el-input-group__append">{slot(p, "append")}</div>
      )}
    </div>
  );
});
export const ElInputNumber = (p: Props) => {
  const item = useContext(ItemContext);
  return (
    <div
      {...scoped(p)}
      className={cx(
        "el-input-number",
        p.size && `el-input-number--${p.size}`,
        p.className,
      )}
      style={p.style}
    >
      <button
        type="button"
        className="el-input-number__decrease"
        disabled={p.disabled || p.modelValue <= p.min}
        onClick={() => {
          const n = Math.max(
            p.min ?? -Infinity,
            Number(p.modelValue || 0) - (p.step || 1),
          );
          p.onUpdateModelValue?.(n);
          p.onChange?.(n);
        }}
      >
        −
      </button>
      <div className="el-input">
        <div className="el-input__wrapper">
          <input
            id={item.id}
            className="el-input__inner"
            type="number"
            value={p.modelValue ?? ""}
            min={p.min}
            max={p.max}
            step={p.step}
            disabled={p.disabled}
            onChange={(e) => {
              const n =
                e.target.value === "" ? undefined : e.target.valueAsNumber;
              p.onUpdateModelValue?.(n);
              p.onChange?.(n);
            }}
          />
        </div>
      </div>
      <button
        type="button"
        className="el-input-number__increase"
        disabled={p.disabled || p.modelValue >= p.max}
        onClick={() => {
          const n = Math.min(
            p.max ?? Infinity,
            Number(p.modelValue || 0) + (p.step || 1),
          );
          p.onUpdateModelValue?.(n);
          p.onChange?.(n);
        }}
      >
        +
      </button>
    </div>
  );
};
export const ElOption = (p: Props) => (
  <option value={String(p.value)} disabled={p.disabled}>
    {p.label ?? content(p)}
  </option>
);
function flatten(children: any): React.ReactElement<Props>[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<Props>(child)
      ? child.type === Fragment
        ? flatten(child.props.children)
        : [child]
      : [],
  );
}
export function ElSelect(p: Props) {
  const item = useContext(ItemContext),
    listId = useId(),
    host = useRef<HTMLDivElement>(null);
  const controlId = item.id || p.id || listId + "-control";
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const options = flatten(p.children).filter(
    (option) => option.type === ElOption,
  );
  const filtered = options.filter(
    (option) =>
      !query ||
      String(option.props.label ?? option.props.value)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const selected = p.multiple ? p.modelValue || [] : [p.modelValue];
  const selectedOptions = options.filter((option) =>
    selected.some((value: any) => Object.is(value, option.props.value)),
  );
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const openOptions = () => {
    const selectedIndex = options.findIndex(
      (option) =>
        !option.props.disabled && selected.includes(option.props.value),
    );
    setActive(
      selectedIndex < 0
        ? options.findIndex((option) => !option.props.disabled)
        : selectedIndex,
    );
    setOpen(true);
  };
  const update = (value: any) => {
    p.onUpdateModelValue?.(value);
    p.onChange?.(value);
  };
  const handleOptionsKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      for (let i = 1; i <= filtered.length; i++) {
        const index =
          (active + step * i + filtered.length * 2) % filtered.length;
        if (!filtered[index].props.disabled) {
          setActive(index);
          break;
        }
      }
    } else if (
      filtered[active] &&
      (event.key === "Enter" || (event.key === " " && !p.filterable))
    ) {
      event.preventDefault();
      choose(filtered[active].props);
    }
  };
  useEffect(() => {
    if (open)
      document
        .getElementById(listId + "-option-" + active)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId, open]);
  const choose = (option: Props) => {
    if (option.disabled) return;
    if (p.multiple)
      update(
        selected.includes(option.value)
          ? selected.filter((value: any) => value !== option.value)
          : [...selected, option.value],
      );
    else {
      update(option.value);
      close();
      document.getElementById(controlId)?.focus();
    }
  };
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: MouseEvent) => {
      if (!host.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("mousedown", dismiss);
    return () => document.removeEventListener("mousedown", dismiss);
  }, [open]);
  return (
    <div
      {...scoped(p, false)}
      ref={host}
      className={cx(
        "el-select react-select",
        p.size && `el-select--${p.size}`,
        p.className,
      )}
      style={p.style}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        )
          close();
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
          document.getElementById(controlId)?.focus();
        }
      }}
    >
      <div
        id={controlId}
        role="combobox"
        aria-label={p["aria-label"] || p.placeholder || "选择"}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && filtered[active] ? `${listId}-option-${active}` : undefined
        }
        aria-invalid={item.errorId ? true : p["aria-invalid"]}
        aria-describedby={item.errorId || p["aria-describedby"]}
        aria-disabled={!!p.disabled}
        tabIndex={p.disabled ? -1 : 0}
        className={cx("el-select__wrapper", {
          "is-focused": open,
          "is-disabled": p.disabled,
        })}
        onClick={() => {
          if (!p.disabled) open ? close() : openOptions();
        }}
        onKeyDown={(event) => {
          if (p.disabled) return;
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            if (!open) {
              openOptions();
              return;
            }
            handleOptionsKey(event);
          }
        }}
      >
        <div className="el-select__selection">
          {p.multiple ? (
            selectedOptions.map((option) => (
              <span
                key={String(option.props.value)}
                className="el-tag el-tag--info el-tag--small"
              >
                <span className="el-tag__content">
                  {option.props.label ?? option.props.value}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${option.props.label}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    choose(option.props);
                  }}
                >
                  ×
                </button>
              </span>
            ))
          ) : (
            <div
              className={cx("el-select__selected-item el-select__placeholder", {
                "is-transparent": !selectedOptions.length,
              })}
            >
              <span>
                {selectedOptions[0]?.props.label ??
                  selectedOptions[0]?.props.value ??
                  p.placeholder ??
                  "请选择"}
              </span>
            </div>
          )}
        </div>
        <div className="el-select__suffix">
          {p.clearable && p.modelValue != null && p.modelValue !== "" && (
            <button
              type="button"
              aria-label="Clear selection"
              className="react-select-clear"
              onClick={(event) => {
                event.stopPropagation();
                update(p.multiple ? [] : "");
                p.onClear?.();
              }}
            >
              ×
            </button>
          )}
          <span
            className={cx("el-icon el-select__caret i-carbon-chevron-down", {
              "is-reverse": open,
            })}
          />
        </div>
      </div>
      {open && (
        <AnchoredPanel
          align="start"
          matchWidth
          className="el-popper is-light react-select-popup"
        >
          <div className="el-select-dropdown">
            {p.filterable && (
              <input
                className="react-select-filter"
                placeholder="Search"
                aria-label="Filter options"
                autoFocus
                onKeyDown={handleOptionsKey}
                value={query}
                onChange={(event) => {
                  const search = event.target.value;
                  setQuery(search);
                  setActive(
                    options
                      .filter((option) =>
                        String(option.props.label ?? option.props.value)
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .findIndex((option) => !option.props.disabled),
                  );
                }}
              />
            )}
            <ul
              id={listId}
              role="listbox"
              aria-multiselectable={!!p.multiple}
              className="el-select-dropdown__list"
            >
              {filtered.map((option, index) => (
                <li
                  key={String(option.props.value)}
                  id={`${listId}-option-${index}`}
                  role="option"
                  aria-selected={selected.includes(option.props.value)}
                  aria-disabled={!!option.props.disabled}
                  className={cx("el-select-dropdown__item", {
                    "is-selected": selected.includes(option.props.value),
                    "is-disabled": option.props.disabled,
                    "is-hovering": index === active,
                  })}
                  onMouseEnter={() => {
                    if (!option.props.disabled) setActive(index);
                  }}
                  onClick={() => choose(option.props)}
                >
                  {option.props.label ??
                    option.props.children ??
                    String(option.props.value)}
                </li>
              ))}
              {!filtered.length && (
                <li className="el-select-dropdown__empty">No matching data</li>
              )}
            </ul>
          </div>
        </AnchoredPanel>
      )}
    </div>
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
export const ElCheckbox = (p: Props) => (
  <label
    {...scoped(p)}
    className={cx(
      "el-checkbox",
      { "is-checked": p.modelValue, "is-disabled": p.disabled },
      p.className,
    )}
  >
    <span className={cx("el-checkbox__input", { "is-checked": p.modelValue })}>
      <span className="el-checkbox__inner" />
      <input
        type="checkbox"
        className="el-checkbox__original"
        checked={!!p.modelValue}
        disabled={p.disabled}
        onChange={(e) => {
          p.onUpdateModelValue?.(e.target.checked);
          p.onChange?.(e.target.checked);
        }}
      />
    </span>
    <span className="el-checkbox__label">{content(p) || p.label}</span>
  </label>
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

const isSubmitting = (node: HTMLElement | null, props: Props) =>
  props.busy || !!node?.querySelector('button[aria-busy="true"]');
const dialogStack: HTMLDivElement[] = [];
let savedBodyOverflow = "";

export const ElDialog = (p: Props) => {
  const mobileNavigation = p.presentation === "mobile-navigation";
  const modal = !mobileNavigation && p.presentation !== "drawer";
  const dialog = useRef<HTMLDivElement>(null),
    close = () => {
      if (
        isSubmitting(dialog.current, p) ||
        dialogStack.at(-1) !== dialog.current
      )
        return;
      p.onUpdateModelValue?.(false);
      p.onClose?.();
      p.onClosed?.();
    };
  const callbacks = useRef(p);
  callbacks.current = p;
  useEffect(() => {
    const node = dialog.current;
    if (!p.modelValue || !node) return;
    const previous = document.activeElement as HTMLElement | null;
    if (!dialogStack.length) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    dialogStack.push(node);
    const target = p.initialFocus
      ? node.querySelector<HTMLElement>(p.initialFocus)
      : null;
    (target || node).focus({ preventScroll: true });
    p.onOpen?.();
    p.onOpened?.();
    const key = (event: KeyboardEvent) => {
      if (dialogStack.at(-1) !== node || event.defaultPrevented) return;
      if (
        event.key === "Escape" &&
        !isSubmitting(node, callbacks.current) &&
        callbacks.current.closeOnPressEscape !== false
      ) {
        event.preventDefault();
        callbacks.current.onUpdateModelValue?.(false);
        callbacks.current.onClose?.();
        callbacks.current.onClosed?.();
      }
      if (event.key === "Tab") {
        const targets = Array.from(
          node.querySelectorAll<HTMLElement>(
            "button,input,select,textarea,a[href],[tabindex]",
          ),
        ).filter(
          (target) =>
            target.tabIndex >= 0 &&
            !target.matches(":disabled, [aria-disabled=true]") &&
            target.getClientRects().length > 0,
        );
        if (!targets.length) {
          event.preventDefault();
          return;
        }
        const first = targets[0],
          last = targets[targets.length - 1];
        const active = document.activeElement;
        if (active === node || !node.contains(active)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      const wasTop = dialogStack.at(-1) === node;
      dialogStack.splice(dialogStack.indexOf(node), 1);
      const top = dialogStack.at(-1);
      if (!top) document.body.style.overflow = savedBodyOverflow;
      if (wasTop) {
        const restore =
          previous?.isConnected && (!top || top.contains(previous))
            ? previous
            : top;
        restore?.focus({ preventScroll: true });
      }
    };
  }, [p.modelValue]);
  if (!p.modelValue) return null;
  return createPortal(
    <div
      className={cx("el-overlay", {
        "react-modal-overlay": modal,
        "paper-mobile-overlay": mobileNavigation,
      })}
      style={{ zIndex: p.zIndex || 2000 }}
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          p.closeOnClickModal !== false
        )
          close();
      }}
    >
      <div
        className="el-overlay-dialog"
        onClick={(event) => {
          if (
            event.target === event.currentTarget &&
            p.closeOnClickModal !== false
          )
            close();
        }}
      >
        <div
          {...scoped(p)}
          ref={dialog}
          className={cx(
            "el-dialog",
            { "is-fullscreen": p.fullscreen, "react-modal-panel": modal },
            p.className,
          )}
          style={
            mobileNavigation
              ? undefined
              : {
                  width: p.fullscreen ? "100%" : p.width || "560px",
                  marginTop: p.top || "min(15vh, 112px)",
                  ...p.style,
                }
          }
          role="dialog"
          aria-modal="true"
          aria-label={p["aria-label"] || p.title || "Dialog"}
          aria-busy={p.busy}
          onClickCapture={(event) => {
            if (
              isSubmitting(dialog.current, p) &&
              (event.target as Element).closest(
                ".el-dialog__footer button, .el-dialog__headerbtn",
              )
            ) {
              event.stopPropagation();
              event.preventDefault();
            }
          }}
          tabIndex={-1}
        >
          <header className="el-dialog__header">
            <span className="el-dialog__title">
              {slot(p, "header") || p.title}
            </span>
            {p.showClose !== false && (
              <button
                type="button"
                className="el-dialog__headerbtn"
                disabled={p.busy}
                aria-label="关闭"
                onClick={close}
              >
                {mobileNavigation ? (
                  "关闭"
                ) : (
                  <span className="i-carbon-close" aria-hidden="true" />
                )}
              </button>
            )}
          </header>
          <div className="el-dialog__body">{content(p)}</div>
          {p.slots?.footer && (
            <footer className="el-dialog__footer">{slot(p, "footer")}</footer>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
export const ElDrawer = (p: Props) =>
  p.modelValue ? (
    <ElDialog
      {...p}
      presentation="drawer"
      width={p.size || "30%"}
      top="0"
      className={cx(
        "react-drawer",
        p.direction === "ltr" ? "react-drawer-left" : "react-drawer-right",
        p.className,
      )}
    />
  ) : null;
export const ElDropdown = (p: Props) => {
  const [open, setOpen] = useState(false),
    host = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    openFromEnd = useRef(false);
  const popupId = useId();
  const items = () =>
    Array.from(
      host.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:enabled',
      ) ?? [],
    );
  const dismiss = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!host.current?.contains(e.target as Node)) dismiss();
    };
    document.addEventListener("click", close);
    if (p.trigger === "click")
      items()
        .at(openFromEnd.current ? -1 : 0)
        ?.focus({ preventScroll: true });
    openFromEnd.current = false;
    return () => document.removeEventListener("click", close);
  }, [open]);
  return (
    <div
      {...scoped(p)}
      ref={host}
      className={cx("el-dropdown react-dropdown", p.className)}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        )
          dismiss();
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          dismiss(true);
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!open) {
            openFromEnd.current = event.key === "ArrowUp";
            setOpen(true);
            return;
          }
          const options = items();
          if (!options.length) return;
          const active = options.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const step = event.key === "ArrowDown" ? 1 : -1;
          options[(active + step + options.length) % options.length]?.focus();
        }
      }}
      onMouseEnter={() => {
        if (p.trigger !== "click") setOpen(true);
      }}
      onMouseLeave={() => {
        if (p.trigger !== "click") setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={p.triggerClassName}
        aria-haspopup="menu"
        aria-controls={open ? popupId : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {p.children}
      </button>
      {open && (
        <AnchoredPanel
          id={popupId}
          className="el-popper is-light react-dropdown-menu"
          onClick={(event) => {
            if ((event.target as Element).closest('[role="menuitem"]'))
              dismiss(true);
          }}
        >
          {slot(p, "dropdown")}
        </AnchoredPanel>
      )}
    </div>
  );
};
export const ElDropdownMenu = (p: Props) => (
  <ul {...scoped(p)} className="el-dropdown-menu" role="menu">
    {content(p)}
  </ul>
);
export const ElDropdownItem = (p: Props) => (
  <li role="presentation">
    <button
      {...scoped(p)}
      type="button"
      className={cx("el-dropdown-menu__item", {
        "el-dropdown-menu__item--divided": p.divided,
        "is-disabled": p.disabled,
      })}
      role="menuitem"
      disabled={p.disabled}
      onClick={p.onClick}
    >
      {content(p)}
    </button>
  </li>
);

const TabsContext = createContext<Props>({});
export const ElTabs = (p: Props) => {
  const panes = flatten(p.children);
  const [local, setLocal] = useState(p.modelValue ?? panes[0]?.props.name);
  const current = p.modelValue ?? local;
  return (
    <TabsContext.Provider value={{ current }}>
      <div
        {...scoped(p)}
        className={cx(
          "el-tabs el-tabs--top",
          p.type && `el-tabs--${p.type}`,
          p.className,
        )}
      >
        <div className="el-tabs__header is-top">
          <div className="el-tabs__nav-wrap is-top">
            <div className="el-tabs__nav is-top" role="tablist">
              {panes.map((pane, index) => (
                <button
                  type="button"
                  key={pane.props.name || index}
                  className={cx("el-tabs__item is-top", {
                    "is-active": current === pane.props.name,
                  })}
                  role="tab"
                  aria-selected={current === pane.props.name}
                  onClick={() => {
                    setLocal(pane.props.name);
                    p.onUpdateModelValue?.(pane.props.name);
                    p.onTabClick?.({
                      props: pane.props,
                      paneName: pane.props.name,
                    });
                    p.onTabChange?.(pane.props.name);
                  }}
                >
                  {pane.props.label || slot(pane.props, "label")}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="el-tabs__content">{p.children}</div>
      </div>
    </TabsContext.Provider>
  );
};
export const ElTabPane = (p: Props) => {
  const { current } = useContext(TabsContext);
  return current === p.name ? (
    <div {...scoped(p)} role="tabpanel" className="el-tab-pane">
      {content(p)}
    </div>
  ) : null;
};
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
                            <input
                              type="checkbox"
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
                            <button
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
                            </button>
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
                              <input
                                type="checkbox"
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
        {p.loading && <LoadingMask />}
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
        <select
          className="react-page-size"
          value={size}
          aria-label="Page size"
          onChange={(e) => {
            const size = Number(e.target.value);
            p.onUpdatePageSize?.(size);
            p.onSizeChange?.(size);
          }}
        >
          {p.pageSizes.map((value: number) => (
            <option key={value} value={value}>
              {value}/page
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="btn-prev"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        ‹
      </button>
      <ul className="el-pager">
        {Array.from(
          { length: Math.min(count, 7) },
          (_, i) => Math.max(1, Math.min(page - 3, count - 6)) + i,
        ).map((value) => (
          <li key={value}>
            <button
              type="button"
              className={page === value ? "is-active" : ""}
              onClick={() => change(value)}
              aria-label={`Page ${value}`}
            >
              {value}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn-next"
        aria-label="Next page"
        disabled={page >= count}
        onClick={() => change(page + 1)}
      >
        ›
      </button>
    </div>
  );
};
export const ElContainer = (p: Props) => (
  <section
    {...scoped(p)}
    className={cx(
      "el-container",
      (p.direction === "vertical" ||
        flatten(p.children).some((child) => child.type === ElHeader)) &&
        "is-vertical",
      p.className,
    )}
  >
    {content(p)}
  </section>
);
export const ElHeader = (p: Props) => (
  <header
    {...scoped(p)}
    className={cx("el-header", p.className)}
    style={{ height: p.height, ...p.style }}
  >
    {content(p)}
  </header>
);
export const ElAside = (p: Props) => (
  <aside
    {...scoped(p)}
    className={cx("el-aside", p.className)}
    style={{ width: p.width, ...p.style }}
  >
    {content(p)}
  </aside>
);
export const ElMain = (p: Props) => (
  <main {...scoped(p)} className={cx("el-main", p.className)}>
    {content(p)}
  </main>
);
const MenuContext = createContext<Props>({});
export const ElMenu = (p: Props) => {
  const navigation = useContext(NavigationContext);
  return (
    <MenuContext.Provider
      value={{
        ...p,
        onSelect:
          p.onSelect ||
          (p.router ? (path: string) => navigation.push(path) : undefined),
      }}
    >
      <nav
        {...scoped(p)}
        className={cx("el-menu", p.className)}
        style={{ backgroundColor: p.backgroundColor, color: p.textColor }}
      >
        {content(p)}
      </nav>
    </MenuContext.Provider>
  );
};
export const ElMenuItem = (p: Props) => {
  const menu = useContext(MenuContext);
  return (
    <button
      {...scoped(p)}
      type="button"
      className={cx(
        "el-menu-item",
        { "is-active": menu.defaultActive === p.index },
        p.className,
      )}
      onClick={() => {
        p.onClick?.();
        menu.onSelect?.(p.index);
      }}
    >
      {slot(p, "title") || content(p)}
    </button>
  );
};

function message(input: any) {
  const options = typeof input === "string" ? { message: input } : input;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const close = () => {
    if (timer) clearTimeout(timer);
    root.unmount();
    host.remove();
  };
  root.render(
    <div
      role="status"
      className={cx("el-message", `el-message--${options.type || "info"}`)}
      style={{ top: 20, zIndex: 10000 }}
    >
      <span className="el-message__content">{options.message}</span>
      {options.showClose && (
        <button type="button" onClick={close} aria-label="关闭">
          ×
        </button>
      )}
    </div>,
  );
  if (options.duration !== 0)
    timer = setTimeout(close, options.duration || 3000);
  return { close };
}
export const ElMessage = Object.assign(message, {
  success: (input: any) =>
    message(
      typeof input === "string"
        ? { message: input, type: "success" }
        : { ...input, type: "success" },
    ),
  error: (input: any) =>
    message(
      typeof input === "string"
        ? { message: input, type: "error" }
        : { ...input, type: "error" },
    ),
  warning: (input: any) =>
    message(
      typeof input === "string"
        ? { message: input, type: "warning" }
        : { ...input, type: "warning" },
    ),
  info: (input: any) =>
    message(
      typeof input === "string"
        ? { message: input, type: "info" }
        : { ...input, type: "info" },
    ),
});
function messageBox(
  kind: string,
  text: string,
  title: string,
  options: Props = {},
) {
  return new Promise<{ value: string; action: string }>((resolve, reject) => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    let finished = false;
    const finish = (accepted: boolean, value = "") => {
      if (finished) return;
      finished = true;
      queueMicrotask(() => {
        root.unmount();
        host.remove();
      });
      if (accepted) resolve({ value, action: "confirm" });
      else reject("cancel");
    };
    function Box() {
      const [value, setValue] = useState(options.inputValue || ""),
        [error, setError] = useState("");
      const submit = () => {
        if (options.inputPattern && !options.inputPattern.test(value)) {
          setError(options.inputErrorMessage || "Invalid value");
          return;
        }
        if (options.inputValidator) {
          const valid = options.inputValidator(value);
          if (valid !== true) {
            setError(typeof valid === "string" ? valid : "Invalid value");
            return;
          }
        }
        finish(true, value);
      };
      return (
        <ElDialog
          modelValue
          title={title}
          width="420px"
          closeOnClickModal={options.closeOnClickModal ?? kind === "alert"}
          initialFocus={
            kind === "prompt" ? "input" : ".el-dialog__footer button"
          }
          onUpdateModelValue={() => finish(false)}
          slots={{
            footer: () => (
              <>
                <ElButton onClick={() => finish(false)}>
                  {options.cancelButtonText || "取消"}
                </ElButton>
                <ElButton
                  type={
                    options.type === "warning" ||
                    options.type === "error" ||
                    title.includes("删除")
                      ? "danger"
                      : "primary"
                  }
                  onClick={submit}
                >
                  {options.confirmButtonText || "确认"}
                </ElButton>
              </>
            ),
          }}
        >
          <p>{text}</p>
          {kind === "prompt" && (
            <>
              <ElInput
                modelValue={value}
                onUpdateModelValue={setValue}
                type={options.inputType}
                onKeyDown={(e: KeyboardEvent) => {
                  if (e.key === "Enter") submit();
                }}
              />
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </ElDialog>
      );
    }
    root.render(<Box />);
  });
}
export const ElMessageBox = {
  confirm: (text: string, title = "Confirm", options?: Props) =>
    messageBox("confirm", text, title, options),
  prompt: (text: string, title = "Input", options?: Props) =>
    messageBox("prompt", text, title, options),
  alert: (text: string, title = "Notice", options?: Props) =>
    messageBox("alert", text, title, options),
};
