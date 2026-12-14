import { useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  ConfirmDialog,
  Dialog,
  TextField,
  useToast,
  type ToastOptions,
} from "@eacsu/mina-ui";

type Message =
  | string
  | {
      message: string;
      type?: ToastOptions["tone"];
      duration?: number;
      showClose?: boolean;
    };
type Options = {
  confirmButtonText?: string;
  cancelButtonText?: string;
  type?: string;
  inputValue?: string;
  inputType?: string;
  inputPattern?: RegExp;
  inputValidator?: (_value: string) => string | boolean;
  inputErrorMessage?: string;
};
type Request = {
  id: number;
  prompt: boolean;
  title: string;
  text: string;
  options: Options;
  resolve: (_result: { value: string; action: "confirm" }) => void;
  reject: (_reason: "cancel") => void;
};

// API callbacks outside React dispatch to the active app's themed providers.
let host:
  | { notify: ReturnType<typeof useToast>; enqueue: (_item: Request) => void }
  | undefined;
let nextId = 0;
function message(input: Message, tone?: ToastOptions["tone"]) {
  const options = typeof input === "string" ? { message: input } : input;
  const close = host?.notify({
    title: String(options.message),
    tone: tone ?? options.type,
    duration: options.duration,
  });
  return { close: () => close?.() };
}
export const showMessage = Object.assign(message, {
  success: (input: Message) => message(input, "success"),
  info: (input: Message) => message(input, "info"),
  warning: (input: Message) => message(input, "warning"),
  error: (input: Message) => message(input, "error"),
});

function request(
  prompt: boolean,
  text: string,
  title: string,
  options: Options = {},
) {
  return new Promise<{ value: string; action: "confirm" }>(
    (resolve, reject) => {
      if (!host) {
        reject("cancel");
        return;
      }
      host.enqueue({
        id: ++nextId,
        prompt,
        title,
        text,
        options,
        resolve,
        reject,
      });
    },
  );
}
export const dialogs = {
  confirm: (text: string, title = "确认", options?: Options) =>
    request(false, text, title, options),
  prompt: (text: string, title = "输入", options?: Options) =>
    request(true, text, title, options),
};
export function FeedbackHost() {
  const notify = useToast();
  const [queue, setQueue] = useState<Request[]>([]);
  useLayoutEffect(() => {
    host = { notify, enqueue: (item) => setQueue((prev) => [...prev, item]) };
    return () => {
      host = undefined;
    };
  }, [notify]);
  const current = queue[0];
  return current ? (
    <RequestDialog
      key={current.id}
      item={current}
      done={() => setQueue((prev) => prev.filter((r) => r !== current))}
    />
  ) : null;
}
function RequestDialog({ item, done }: { item: Request; done: () => void }) {
  const { title, text, options } = item;
  const [value, setValue] = useState(options.inputValue ?? "");
  const [error, setError] = useState("");
  const settled = useRef(false);
  const finish = (accepted: boolean) => {
    if (settled.current) return;
    settled.current = true;
    if (accepted) item.resolve({ value, action: "confirm" });
    else item.reject("cancel");
    done();
  };
  const onOpenChange = (open: boolean) => {
    if (!open) finish(false);
  };
  const confirmLabel = options.confirmButtonText || "确认",
    cancelLabel = options.cancelButtonText || "取消";
  if (!item.prompt)
    return (
      <ConfirmDialog
        open
        title={title}
        description={text}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        tone={
          options.type === "warning" || options.type === "error"
            ? "danger"
            : "default"
        }
        onOpenChange={onOpenChange}
        onConfirm={() => finish(true)}
      />
    );
  const form = "prompt-" + item.id;
  return (
    <Dialog
      open
      title={title}
      size="sm"
      onOpenChange={onOpenChange}
      footer={
        <>
          <Button onClick={() => finish(false)}>{cancelLabel}</Button>
          <Button variant="primary" type="submit" form={form}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        id={form}
        onSubmit={(event) => {
          event.preventDefault();
          const valid =
            options.inputPattern && !options.inputPattern.test(value)
              ? false
              : (options.inputValidator?.(value) ?? true);
          if (valid !== true) {
            setError(
              typeof valid === "string"
                ? valid
                : options.inputErrorMessage || "请输入有效内容",
            );
            return;
          }
          finish(true);
        }}
      >
        <TextField
          autoFocus
          label={text}
          type={options.inputType}
          error={error || undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError("");
          }}
        />
      </form>
    </Dialog>
  );
}
