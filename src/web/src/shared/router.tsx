import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Link,
  useBlocker,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { ElDialog, ElButton } from "./ui";
import { observable } from "mobx";
import type { ReactNode } from "react";

export const NavigationContext = createContext<any>(null);
function destination(to: any): string {
  if (typeof to === "string") return to;
  const query = new URLSearchParams(
    Object.entries(to.query || {})
      .filter(([, value]) => value != null)
      .map(([key, value]) => [key, String(value)]),
  ).toString();
  return `${to.path || ""}${query ? "?" + query : ""}${to.hash || ""}`;
}
export function NavigationProvider({
  children,
  repoType,
  catchall,
}: {
  children: ReactNode;
  repoType?: string;
  catchall?: string;
}) {
  const location = useLocation(),
    params = useParams(),
    navigate = useNavigate();
  const next = {
    path: location.pathname,
    fullPath: location.pathname + location.search + location.hash,
    hash: location.hash,
    query: Object.fromEntries(new URLSearchParams(location.search)),
    params: {
      ...params,
      ...(repoType ? { type: repoType } : {}),
      ...(catchall ? { [catchall]: params["*"] || "" } : {}),
    },
  };
  const latest = useRef(next);
  latest.current = next;
  const [navigation] = useState(() => {
    const revision = observable.box(0);
    const route: Record<string, any> = {};
    for (const key of Object.keys(next) as (keyof typeof next)[])
      Object.defineProperty(route, key, {
        enumerable: true,
        get() {
          revision.get();
          return latest.current[key];
        },
      });
    const guards = new Set<any>();
    function allowed(to: any) {
      for (const guard of guards) {
        let proceed = true;
        guard(to, route, (result?: boolean) => {
          if (result === false) proceed = false;
        });
        if (!proceed) return false;
      }
      return true;
    }
    return {
      route,
      currentRoute: { value: route },
      refreshRoute() {
        revision.set(revision.get() + 1);
      },
      allowed,
      push(to: any) {
        navigate(destination(to));
      },
      replace(to: any) {
        navigate(destination(to), { replace: true });
      },
      back() {
        navigate(-1);
      },
      go(n: number) {
        navigate(n);
      },
      registerLeave(guard: any) {
        guards.add(guard);
        const beforeUnload = (event: BeforeUnloadEvent) => {
          if (!allowed({ path: window.location.pathname })) {
            event.preventDefault();
            event.returnValue = "";
          }
        };
        window.addEventListener("beforeunload", beforeUnload);
        return () => {
          guards.delete(guard);
          window.removeEventListener("beforeunload", beforeUnload);
        };
      },
    };
  });
  const blocker = useBlocker(
    ({ nextLocation }) => !navigation.allowed({ path: nextLocation.pathname }),
  );

  // New models can read the current route immediately. Existing models are
  // notified after React commits, avoiding updates during another render.
  useLayoutEffect(() => {
    navigation.refreshRoute();
  }, [
    navigation,
    location.pathname,
    location.search,
    location.hash,
    repoType,
    catchall,
  ]);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return (
    <NavigationContext.Provider value={navigation}>
      {children}
      {blocker.state === "blocked" && (
        <ElDialog
          modelValue
          width="420px"
          title="放弃未保存的修改？"
          closeOnClickModal={false}
          initialFocus=".el-dialog__footer button"
          onClose={blocker.reset}
          slots={{
            footer: () => (
              <>
                <ElButton onClick={blocker.reset}>继续编辑</ElButton>
                <ElButton type="danger" onClick={() => blocker.proceed()}>
                  放弃修改
                </ElButton>
              </>
            ),
          }}
        >
          离开此页后，未提交的内容将丢失。
        </ElDialog>
      )}
    </NavigationContext.Provider>
  );
}
export function RouterLink({ to, children, onClick, ...props }: any) {
  const navigation = useContext(NavigationContext);
  return (
    <Link
      to={destination(to)}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (
          !event.defaultPrevented &&
          !event.metaKey &&
          !event.ctrlKey &&
          event.button === 0
        ) {
          event.preventDefault();
          navigation.push(to);
        }
      }}
    >
      {children}
    </Link>
  );
}
