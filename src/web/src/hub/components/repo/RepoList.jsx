import { view } from "@shared/state";
import { RouterLink } from "@shared/router";
import { DesignIcon } from "@shared/DesignIcon";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "./RepoList.css";

dayjs.extend(relativeTime);
const taskLabels = {
  "text-generation": "文本生成",
  "feature-extraction": "特征提取",
  "image-classification": "图像分类",
  "text-classification": "文本分类",
  "text-to-image": "文生图",
  "automatic-speech-recognition": "语音识别",
};
function taskIcon(repo) {
  const task =
    repo.pipeline_tag ||
    repo.cardData?.pipeline_tag ||
    repo.tags?.find((tag) => tag in taskLabels);
  if (task === "text-generation") return "text";
  if (task === "feature-extraction") return "embedding";
  if (task === "image-classification") return "image";
  return null;
}
export default view(function Page_RepoList({ props }) {
  return () => (
    <div
      className={`repo-list repo-list-${props.type || "model"} repo-list-${props.variant || "discovery"}`}
    >
      {!props.repos?.length ? (
        <p className="repo-list-empty">暂无资源</p>
      ) : (
        props.repos.map((repo) => {
          const [namespace, ...name] = repo.id.split("/");
          const tags = [
            ...new Set(
              [
                repo.pipeline_tag || repo.cardData?.pipeline_tag,
                ...(repo.tags || []),
              ].filter(Boolean),
            ),
          ];
          const icon = taskIcon(repo),
            type = props.type || "model";
          return (
            <RouterLink
              key={repo.id}
              to={`/${type}s/${repo.id}`}
              className="repo-result"
            >
              <span className="repo-task-icon">
                <span className="repo-generic-icon">
                  <DesignIcon name="model" />
                </span>
                <span className="repo-pipeline-icon">
                  {icon ? (
                    <DesignIcon name={icon} />
                  ) : (
                    <span
                      className={
                        type === "dataset"
                          ? "i-carbon-data-table"
                          : type === "space"
                            ? "i-carbon-application"
                            : "i-carbon-model"
                      }
                      aria-hidden="true"
                    />
                  )}
                </span>
              </span>
              <div className="repo-result-content">
                <h3>
                  <span className="repo-namespace">
                    {namespace}
                    <span className="repo-id-divider">
                      <span className="repo-id-desktop"> / </span>
                      <span className="repo-id-mobile">/</span>
                    </span>
                  </span>
                  {name.join("/") || repo.id}
                  {repo.private && (
                    <span className="repo-visibility">私有</span>
                  )}
                </h3>
                <p className="repo-mobile-author">
                  作者：{repo.author || namespace}
                </p>
                {(repo.description || repo.cardData?.description) && (
                  <p className="repo-description">
                    {repo.description || repo.cardData.description}
                  </p>
                )}
                <div className="repo-result-meta">
                  <span className="repo-tags">
                    {type !== "model" && (
                      <span className="repo-type-tag">
                        {type === "dataset" ? "数据集" : "应用空间"}
                      </span>
                    )}
                    {tags.slice(0, 5).map((tag) => (
                      <span
                        className={
                          tag in taskLabels
                            ? "repo-tag repo-task-tag"
                            : "repo-tag"
                        }
                        key={tag}
                      >
                        {tag in taskLabels ? (
                          taskLabels[tag]
                        ) : (
                          <>
                            <span className="repo-tag-desktop">{tag}</span>
                            <span className="repo-tag-small">
                              {tag.toLowerCase()}
                            </span>
                          </>
                        )}
                      </span>
                    ))}
                  </span>
                  <span className="repo-result-counts">
                    <span>
                      <span className="repo-stat-desktop">
                        <DesignIcon name="resultDownload" />
                      </span>
                      <span className="repo-stat-mobile">
                        <DesignIcon name="mobileDownload" />
                      </span>
                      {Number(repo.downloads || 0).toLocaleString()}
                    </span>
                    <span>
                      <span className="repo-stat-desktop">
                        <DesignIcon name="resultLike" />
                      </span>
                      <span className="repo-stat-mobile">
                        <DesignIcon name="mobileLike" />
                      </span>
                      {Number(repo.likes || 0).toLocaleString()}
                    </span>
                  </span>
                  <span className="repo-updated">
                    {repo.lastModified
                      ? `${dayjs(repo.lastModified).fromNow()}更新`
                      : "暂无更新记录"}
                  </span>
                </div>
              </div>
              <span className="repo-result-arrow">
                <DesignIcon name="arrow" />
              </span>
            </RouterLink>
          );
        })
      )}
    </div>
  );
});
