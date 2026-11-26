import { useEffect, useState } from "react";
import api from "@/utils/api";

export function useBucketsEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/api/site-config", { signal: controller.signal })
      .then(({ data }) => setEnabled(data.buckets_enabled === true))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return enabled;
}
