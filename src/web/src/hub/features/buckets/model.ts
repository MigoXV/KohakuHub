export type Bucket = {
  id: string;
  private: boolean;
  size: number;
  totalFiles: number;
  canWrite?: boolean;
  canManage?: boolean;
};
export type Entry = {
  type: "file" | "directory";
  path: string;
  size?: number;
  mtime?: string;
};
export type ObjectPage = { entries: Entry[]; next: string };

export const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");
export const detailPath = (id: string) => `/buckets/${encodePath(id)}`;
export const treePath = (base: string, prefix: string) =>
  `${base}/tree${prefix ? `/${encodePath(prefix)}` : ""}`;
export const displayName = (path: string) => path.split("/").at(-1) || path;
export const nextLink = (link?: string) =>
  link?.match(/<([^>]+)>;\s*rel="next"/)?.[1] || "";
export const isAudio = (path: string) =>
  /\.(?:wav|mp3|flac|ogg|opus|m4a|aac|aiff?|weba)$/i.test(path);
export const errorText = (error: unknown) => {
  const value = error as {
    response?: { data?: { error?: unknown; detail?: unknown } };
    message?: string;
  } | null;
  const details = value?.response?.data;
  return (
    [details?.error, details?.detail, value?.message].find(
      (item): item is string => typeof item === "string" && item.length > 0,
    ) || "操作失败，请重试。"
  );
};

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)) - 1,
    units.length - 1,
  );
  return `${(bytes / 1024 ** (index + 1)).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} ${units[index]}`;
}

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
export function formatDate(value?: string) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? dateFormat.format(date).replaceAll("/", "-")
    : "—";
}
