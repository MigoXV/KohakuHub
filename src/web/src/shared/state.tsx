import React, {
  cloneElement,
  Fragment,
  isValidElement,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useImperativeHandle,
  forwardRef,
} from "react";
import {
  computed,
  configure,
  observable,
  reaction,
  runInAction,
  toJS,
  autorun,
} from "mobx";
import { observer } from "mobx-react-lite";
import { NavigationContext } from "./router";

// Page models keep asynchronous business operations independent of React renders.
// MobX tracks only the fields read by each observer; effects belong to its mount.
configure({ enforceActions: "never" });
const CELL = Symbol("cell");
export type Cell<T = any> = { value: T; [CELL]: true };
export function cell<T>(value: T): Cell<T> {
  const box = observable.box(value, { deep: true });
  return {
    [CELL]: true,
    get value() {
      return box.get();
    },
    set value(next: T) {
      box.set(next);
    },
  };
}
export function shallowCell<T>(value: T): Cell<T> {
  const box = observable.box(value, { deep: false });
  return {
    [CELL]: true,
    get value() {
      return box.get();
    },
    set value(next: T) {
      box.set(next);
    },
  };
}
export const state = <T extends object>(value: T): T => observable(value);
export function derived<T>(read: () => T): Cell<T> {
  const value = computed(read);
  return {
    [CELL]: true,
    get value() {
      return value.get();
    },
  } as Cell<T>;
}
const unwrap = (value: any) => (value?.[CELL] ? value.value : value);
const readSource = (source: any): any =>
  Array.isArray(source)
    ? source.map(readSource)
    : typeof source === "function"
      ? source()
      : unwrap(source);

export function bindings(fields: any, props: any = {}, extra: any = {}) {
  return new Proxy(fields, {
    get(target, key) {
      return key in extra
        ? extra[key]
        : key in target
          ? unwrap(Reflect.get(target, key))
          : props[key];
    },
    set(target, key, value) {
      const field = Reflect.get(target, key);
      if (field?.[CELL]) field.value = value;
      else if (Reflect.getOwnPropertyDescriptor(target, key)?.set)
        Reflect.set(target, key, value);
      return true;
    },
  });
}
export function withDefaults(props: any, definitions: any) {
  const defaults: Record<string, any> = {};
  for (const [name, definition] of Object.entries(definitions) as [
    string,
    any,
  ][]) {
    if (definition && "default" in definition)
      defaults[name] =
        typeof definition.default === "function" && definition.type !== Function
          ? definition.default()
          : definition.default;
    else if (definition === Boolean || definition?.type === Boolean)
      defaults[name] = false;
  }
  return new Proxy(props, {
    get: (target, name) =>
      target[name] === undefined ? defaults[name as string] : target[name],
  });
}
export function createStore(_name: string, definition: any) {
  let store: any;
  return () => {
    if (store) return store;
    if (typeof definition === "function") {
      store = bindings(definition());
      return store;
    }
    const data = observable(definition.state());
    const getters = Object.fromEntries(
      Object.entries(definition.getters || {}).map(
        ([name, get]: [string, any]) => [name, derived(() => get(store))],
      ),
    );
    const actions: Record<string, any> = {};
    store = new Proxy(data, {
      get(target, key) {
        return key in getters
          ? getters[key as string].value
          : key in actions
            ? actions[key as string]
            : target[key];
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    });
    for (const [name, action] of Object.entries(definition.actions || {}) as [
      string,
      any,
    ][])
      actions[name] = action.bind(store);
    return store;
  };
}
export function storeFields(store: any) {
  return new Proxy(
    {},
    {
      get: (_, key) => ({
        [CELL]: true,
        get value() {
          return store[key];
        },
        set value(next) {
          store[key] = next;
        },
      }),
    },
  );
}
const eventProp = (name: string) =>
  "on" +
  name
    .split(/[-:]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

function rootAttributes(node: React.ReactNode, props: any): React.ReactNode {
  if (!isValidElement<any>(node)) return node;
  const element = node as React.ReactElement<any>;
  if (element.type === Fragment)
    return (
      <>
        {React.Children.map(element.props.children, (child) =>
          rootAttributes(child, props),
        )}
      </>
    );
  const attributes = Object.fromEntries(
    Object.entries(props).filter(([name]) => name.startsWith("data-r")),
  );
  return cloneElement(element, {
    ...attributes,
    ...(props.className
      ? { className: classes([element.props.className, props.className]) }
      : {}),
    ...(props.style
      ? { style: { ...element.props.style, ...props.style } }
      : {}),
  });
}

export function view(setup: (_context: any) => () => React.ReactNode) {
  const Component = observer(
    forwardRef(function PageView(props: any, forwardedRef) {
      const navigation = useContext(NavigationContext);
      const latest = useRef(props);
      latest.current = props;
      const [model] = useState(() => {
        const reactiveProps = observable.object(
          { ...props },
          {},
          { deep: false },
        );
        const mounts: (() => any)[] = [],
          cleanups: (() => void)[] = [],
          effects: (() => () => void)[] = [];
        const refs: Record<string, any> = {};
        const model: any = {
          props: reactiveProps,
          mounts,
          cleanups,
          effects,
          exposed: {},
        };
        const lifecycle = {
          onMount: (fn: () => any) => mounts.push(fn),
          onDispose: (fn: () => void) => cleanups.push(fn),
          observe(source: any, fn: any, options: any = {}) {
            let dispose = () => {};
            let stopped = false;
            effects.push(() => {
              if (stopped) return () => {};
              dispose = reaction(
                () =>
                  options.deep ? toJS(readSource(source)) : readSource(source),
                (value, old) => fn(value, old),
                { fireImmediately: !!options.immediate },
              );
              return dispose;
            });
            return () => {
              stopped = true;
              dispose();
            };
          },
          effect(fn: () => void) {
            effects.push(() => autorun(fn));
          },
          beforeLeave(fn: any) {
            effects.push(() => navigation.registerLeave(fn));
          },
        };
        model.render = setup({
          props: reactiveProps,
          lifecycle,
          router: navigation,
          route: navigation.route,
          slots: new Proxy(
            {},
            { get: (_, key) => latest.current.slots?.[key] },
          ),
          refs,
          expose: (exposed: any) => {
            model.exposed = exposed;
          },
          emit: (name: string, ...args: any[]) =>
            latest.current[eventProp(name)]?.(...args),
        });
        return model;
      });
      useLayoutEffect(() => {
        runInAction(() => {
          for (const key of Object.keys(model.props))
            if (!(key in props)) delete model.props[key];
          Object.assign(model.props, props);
        });
      });
      useImperativeHandle(forwardedRef, () => model.exposed, [model]);
      useLayoutEffect(() => {
        const disposers = model.effects.map((effect: any) => effect());
        model.mounts.forEach((mount: any) => {
          const result = mount();
          if (typeof result === "function") disposers.push(result);
        });
        return () => {
          disposers.forEach((dispose: any) => dispose?.());
          model.cleanups.forEach((fn: any) => fn());
        };
      }, [model]);
      return rootAttributes(model.render(), props);
    }),
  );
  Component.displayName = setup.name.replace(/^Page_/, "");
  return Component;
}

export function classes(value: any): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(classes).filter(Boolean).join(" ");
  return Object.entries(value)
    .filter(([, on]) => on)
    .map(([name]) => name)
    .join(" ");
}
export function styleObject(value: any): React.CSSProperties | undefined {
  if (!value) return undefined;
  if (typeof value === "object") return value;
  return Object.fromEntries(
    value
      .split(";")
      .filter(Boolean)
      .map((rule: string) => {
        const index = rule.indexOf(":");
        return [
          rule
            .slice(0, index)
            .trim()
            .replace(/-([a-z])/g, (_: string, c: string) => c.toUpperCase()),
          rule.slice(index + 1).trim(),
        ];
      }),
  );
}
export const display = (value: any) =>
  value == null
    ? ""
    : typeof value === "object"
      ? JSON.stringify(value, null, 2)
      : String(value);
export function each(source: any, render: any, addKeys = false) {
  const values =
    typeof source === "number"
      ? Array.from({ length: source }, (_, i) => [i, i + 1])
      : source == null
        ? []
        : Object.entries(source);
  return values.map(([key, value], index) => {
    const node = render(
      value,
      Array.isArray(source) || typeof source === "number" ? index : key,
      index,
    );
    return addKeys || (isValidElement(node) && node.key == null) ? (
      <Fragment key={key}>{node}</Fragment>
    ) : (
      node
    );
  });
}
export function withEvent(handler: any, modifiers: string[]) {
  return (event: any) => {
    if (modifiers.includes("enter") && event.key !== "Enter") return;
    if (modifiers.includes("esc") && event.key !== "Escape") return;
    if (modifiers.includes("stop")) event.stopPropagation?.();
    if (modifiers.includes("prevent")) event.preventDefault?.();
    return handler?.(event);
  };
}
export const afterPaint = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));
