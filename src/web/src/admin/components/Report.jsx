import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminStore } from "@admin/stores/admin";
import { ElMessage } from "@shared/ui";

// Each report owns its request. A late response cannot replace a newer period.
export function useReport(fetchData, token, revision, period) {
  const admin = useAdminStore();
  const navigate = useNavigate();
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({ pending: true });
  useEffect(() => {
    if (!token) return;
    let current = true;
    setState((prev) => ({
      pending: true,
      period,
      data: prev.period === period ? prev.data : null,
    }));
    Promise.resolve()
      .then(() => current && fetchData(token, period))
      .then((data) => {
        if (current) setState({ data, period, received: Date.now() });
      })
      .catch((error) => {
        if (!current) return;
        if ([401, 403].includes(error.response?.status)) {
          if (admin.token) {
            admin.logout();
            ElMessage.error("管理员令牌无效，请重新登录。");
            navigate("/login", { replace: true });
          }
        } else {
          setState({ failed: true, period });
        }
      });
    return () => {
      current = false;
    };
  }, [admin, navigate, token, fetchData, period, retry, revision]);
  if (state.period !== period) return { pending: true };
  return { ...state, retry: () => setRetry((n) => n + 1) };
}

export function Report({ report, label, children, silent = false }) {
  if (report.failed)
    return (
      <div role="alert" className="admin-notice">
        {label}加载失败
        <button
          type="button"
          className="admin-link"
          aria-label={"重试" + label}
          onClick={report.retry}
        >
          重试
        </button>
      </div>
    );
  if (!report.data)
    return silent ? null : (
      <p role="status" className="admin-note">
        正在读取{label}…
      </p>
    );
  return children(report.data);
}
