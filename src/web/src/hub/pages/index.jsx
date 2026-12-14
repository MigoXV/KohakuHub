import { view } from "@shared/state";
import { showMessage } from "@shared/ui";
import HomeFlow from "@/components/layout/HomeFlow.jsx";
import "./index.css";

export default view(function Page_index({ lifecycle, route, router }) {
  lifecycle.onMount(() => {
    if (route.query.error) {
      showMessage.error(
        route.query.error === "user_not_found"
          ? "账户不存在"
          : decodeURIComponent(route.query.message || "验证链接无效"),
      );
      router.replace("/");
    }
  });

  return () => (
    <div className="home-page">
      <div className="home-intro">
        <h1>探索 AI 资源</h1>
        <p>模型、数据集与应用空间的托管平台。</p>
      </div>
      <HomeFlow />
    </div>
  );
});
