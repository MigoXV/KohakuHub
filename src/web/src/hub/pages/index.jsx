import { view, cell } from "@shared/state";
import { RouterLink } from "@shared/router";
import { ElButton, ElMessage } from "@shared/ui";
import { DesignIcon } from "@shared/DesignIcon";
import { repoAPI } from "@/utils/api";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "./index.css";

dayjs.extend(relativeTime);
const categories = [
  ["model", "模型"],
  ["dataset", "数据集"],
  ["space", "应用空间"],
];
export default view(function Page_index({ lifecycle, route, router }) {
  const resources = cell({ model: [], dataset: [], space: [] });
  const loading = cell(true),
    failed = cell(false);
  let mounted = false;
  async function loadResources() {
    loading.value = true;
    failed.value = false;
    try {
      const results = await Promise.all(
        categories.map(([type]) =>
          repoAPI.listRepos(type, {
            limit: 100,
            sort: "trending",
            fallback: false,
          }),
        ),
      );
      if (mounted)
        resources.value = Object.fromEntries(
          results.map(({ data }, i) => [categories[i][0], data.slice(0, 3)]),
        );
    } catch {
      if (mounted) failed.value = true;
    } finally {
      if (mounted) loading.value = false;
    }
  }
  lifecycle.onMount(() => {
    mounted = true;
    if (route.query.error) {
      ElMessage.error(
        route.query.error === "user_not_found"
          ? "账户不存在"
          : decodeURIComponent(route.query.message || "验证链接无效"),
      );
      router.replace("/");
    }
    void loadResources();
    return () => {
      mounted = false;
    };
  });
  return () => (
    <div className="home-page">
      <div className="home-intro">
        <h1>
          <span className="home-desktop-title">KohakuHub 热门资源</span>
          <span className="home-mobile-title">探索 KohakuHub</span>
        </h1>
        <p className="home-desktop-title">浏览本站的模型、数据集与应用空间。</p>
        <p className="home-mobile-title">热门模型、数据集与应用空间。</p>
      </div>
      <nav aria-label="资源类别" className="home-category-links">
        {categories.map(([type, label]) => (
          <RouterLink key={type} to={`/${type}s`}>
            {label}
          </RouterLink>
        ))}
      </nav>
      <div className="home-sections" aria-busy={loading.value}>
        {categories.map(([type, label]) => (
          <section
            className="home-resource-section"
            id={`home-${type}`}
            key={type}
          >
            <div className="home-category-heading">
              <h2>{label}</h2>
              <RouterLink to={`/${type}s`}>查看全部</RouterLink>
            </div>
            {loading.value ? (
              <div className="home-placeholder" role="status">
                正在加载{label}…
              </div>
            ) : resources.value[type].length ? (
              resources.value[type].map((repo) => {
                const [owner, ...parts] = repo.id.split("/");
                return (
                  <RouterLink
                    className="home-resource-row"
                    to={`/${type}s/${repo.id}`}
                    key={repo.id}
                  >
                    <h3>{parts.join("/") || repo.name || repo.id}</h3>
                    <div className="home-resource-metadata">
                      <span className="home-resource-owner">
                        {repo.author || owner}
                      </span>
                      <span className="home-resource-updated">
                        {repo.lastModified
                          ? `${dayjs(repo.lastModified).fromNow()}更新`
                          : "暂无更新记录"}
                      </span>
                      <span className="home-resource-counts">
                        <span>
                          <DesignIcon name="download" />
                          {Number(repo.downloads || 0).toLocaleString()}
                        </span>
                        <span>
                          <DesignIcon name="like" />
                          {Number(repo.likes || 0).toLocaleString()}
                        </span>
                      </span>
                    </div>
                  </RouterLink>
                );
              })
            ) : (
              <div className="home-placeholder">
                {failed.value ? "资源加载失败，请稍后重试。" : `暂无${label}`}
                <ElButton
                  size="small"
                  text
                  onClick={
                    failed.value
                      ? loadResources
                      : () => router.push(`/${type}s`)
                  }
                >
                  {failed.value ? "重试" : `浏览${label}`}
                </ElButton>
              </div>
            )}
          </section>
        ))}
      </div>
      <nav className="home-help-links" aria-label="使用帮助">
        <RouterLink to="/get-started">使用指南</RouterLink>
        <RouterLink to="/self-hosted">自部署</RouterLink>
      </nav>
    </div>
  );
});
