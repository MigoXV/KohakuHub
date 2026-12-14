import { Button } from "@eacsu/mina-ui";
import { ChoiceField } from "@shared/ui";
import { useEffect, useState } from "react";
import api from "@/utils/api";

export default function RevisionPicker({
  repoType = "dataset",
  namespace,
  name,
  revision,
  onChange,
  onRefresh,
}) {
  const [refs, setRefs] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    const root = [namespace, name].map(encodeURIComponent).join("/");
    api
      .get(`/api/${repoType}s/${root}/refs`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setRefs(
            [...(data.branches ?? []), ...(data.tags ?? [])].map(
              (ref) => ref.name,
            ),
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [repoType, namespace, name]);

  return (
    <div className="dataset-revision-controls">
      <ChoiceField
        label={"版本"}
        value={revision}
        onValueChange={(selected) => onChange(selected)}
        options={[
          ...[...new Set([revision, "main", ...refs])].map((ref) => ({
            value: ref,
            label: ref,
          })),
        ]}
      />
      {onRefresh && (
        <Button
          variant="ghost"
          type="button"
          className="dataset-quiet-button"
          onClick={onRefresh}
        >
          刷新版本
        </Button>
      )}
    </div>
  );
}
