import { Button, Loading } from "@eacsu/mina-ui";

import { useEffect, useMemo, useState } from "react";
import { repoAPI } from "@/utils/api";
import { formatFileSize } from "@/utils/lfs";
import { buildTensorTree } from "@/utils/safetensors";
import "./SafetensorsFilePreview.css";

const number = new Intl.NumberFormat("zh-CN");
const shapeText = (shape) => (shape ? `[${shape.join(", ")}]` : "—");

function visibleRows(nodes, expanded, depth = 0) {
  return nodes.flatMap((node) => [
    { node, depth },
    ...(expanded.has(node.path) && node.children
      ? visibleRows(node.children, expanded, depth + 1)
      : []),
  ]);
}

export default function SafetensorsFilePreview({
  type,
  namespace,
  name,
  revision,
  path,
}) {
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(new Set());
  useEffect(() => {
    const controller = new AbortController();
    repoAPI
      .getSafetensorsPreview(
        type,
        namespace,
        name,
        revision,
        path,
        controller.signal,
      )
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setPreview(data);
        },
        (err) => {
          if (controller.signal.aborted) return;
          const detail = err.response?.data?.detail;
          setError(
            typeof detail === "string" ? detail : "无法读取 Safetensors 预览。",
          );
        },
      );
    return () => controller.abort();
  }, [attempt, type, namespace, name, revision, path]);

  const tree = useMemo(() => {
    if (!preview) return [];
    const entries = Object.entries(preview.tensors).map(([name, tensor]) => [
      name,
      { ...tensor, parameters: tensor.logical_parameters ?? 0 },
    ]);
    return buildTensorTree(
      Object.fromEntries(entries),
      preview.logical_parameters,
    );
  }, [preview]);

  function toggle(path) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  if (error)
    return (
      <div className="safetensors-file-state" role="alert">
        <p>{error}</p>
        <Button
          variant="ghost"
          className="btn"
          type="button"
          onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
        >
          重试
        </Button>
      </div>
    );
  if (!preview)
    return (
      <p className={"safetensors-file-state"}>
        <Loading label="正在读取 Safetensors 文件头…" />
      </p>
    );

  const hasLogicalTotal = preview.logical_parameters != null;
  const metadata = Object.entries(preview.metadata ?? {});
  return (
    <section className="safetensors-file-preview" aria-label="Safetensors 预览">
      <div className="safetensors-file-heading">
        <h2>Safetensors 预览</h2>
        <dl>
          <div>
            <dt>本文件参数量</dt>
            <dd>
              {hasLogicalTotal
                ? number.format(preview.logical_parameters)
                : "—"}
            </dd>
          </div>
          <div>
            <dt>张量数</dt>
            <dd>{number.format(Object.keys(preview.tensors).length)}</dd>
          </div>
          <div>
            <dt>文件大小</dt>
            <dd>{formatFileSize(preview.size)}</dd>
          </div>
        </dl>
      </div>
      {metadata.length > 0 && (
        <div className="safetensors-file-metadata">
          <h3>文件元数据</h3>
          <dl>
            {metadata.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="safetensors-file-table">
        <table aria-label="张量树">
          <thead>
            <tr>
              <th scope="col">张量</th>
              <th scope="col">存储形状</th>
              <th scope="col">存储类型</th>
              <th scope="col">逻辑形状</th>
              <th scope="col">逻辑参数量</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows(tree, expanded).map(({ node, depth }) => (
              <tr key={node.path}>
                <th scope="row" style={{ "--tensor-depth": depth }}>
                  {node.isLeaf ? (
                    <span title={node.path}>{node.segment}</span>
                  ) : (
                    <Button
                      variant="ghost"
                      type="button"
                      aria-expanded={expanded.has(node.path)}
                      onClick={() => toggle(node.path)}
                      title={node.path}
                    >
                      <span
                        className={
                          expanded.has(node.path)
                            ? "i-carbon-chevron-down"
                            : "i-carbon-chevron-right"
                        }
                        aria-hidden="true"
                      />
                      {node.segment}{" "}
                      <small>({number.format(node.leafCount)})</small>
                    </Button>
                  )}
                </th>
                <td>{node.isLeaf ? shapeText(node.shape) : "—"}</td>
                <td>{node.isLeaf ? node.dtype : "—"}</td>
                <td>{shapeText(preview.tensors[node.path]?.logical_shape)}</td>
                <td>
                  {hasLogicalTotal ? number.format(node.parameters) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
