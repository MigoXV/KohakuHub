import { Button } from "@eacsu/mina-ui";
import ArticleOutline from "@/components/repo/ArticleOutline";
import SidebarRelationshipsCard from "@/components/repo/metadata/SidebarRelationshipsCard.jsx";
import {
  ModelWeights,
  RepositoryDownloadTrend,
} from "@/components/repo/RepositorySummary";
import RepositoryStorage from "@/components/repo/RepositoryStorage";

import { useRepositoryFacts } from "./useRepositoryFacts";
import RevisionPicker from "@/features/dataset-detail/RevisionPicker";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

export default function RepositorySidebar({
  type,
  onRevision,
  hasSafetensors,
  external,
  namespace,
  namespaceLink,
  name,
  revision,
  info,
  metadata,
  facts,
  readmeContent,
  tab,
  onTab,
}) {
  const { factsList, summary, sha } = useRepositoryFacts({
    type,
    namespace,
    name,
    external,
    revision,
    facts,
    metadata,
    info,
    hasSafetensors,
  });
  return (
    <aside
      className={`repo-sidebar ${type === "dataset" ? "dataset-overview-sidebar" : "repo-" + type + "-sidebar"}`}
    >
      <section className="dataset-summary-group">
        <div className="dataset-section-heading">
          <h2>仓库信息</h2>
          <Button
            variant="ghost"
            type="button"
            className="dataset-name-button"
            onClick={() => onTab(tab === "metadata" ? "card" : "metadata")}
          >
            {tab === "metadata" ? "返回概览" : "查看元数据"}{" "}
            <span className="i-carbon-arrow-right" />
          </Button>
        </div>
        <dl className="repo-facts">
          {factsList.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {summary?.safetensors && <ModelWeights summary={summary.safetensors} />}
        {!factsList.length && !summary?.safetensors && (
          <p className="dataset-note">暂无仓库属性</p>
        )}
      </section>
      <section>
        <h2>版本与活动</h2>
        <dl className="repo-facts">
          <div>
            <dt>版本</dt>
            <dd>
              {external ? (
                revision
              ) : (
                <RevisionPicker
                  repoType={type}
                  namespace={namespace}
                  name={name}
                  revision={revision}
                  onChange={onRevision}
                />
              )}
            </dd>
          </div>
          {sha && (
            <div>
              <dt>最近提交</dt>
              <dd>
                <code title={sha}>{sha.slice(0, 7)}</code>
              </dd>
            </div>
          )}
          {revision === "main" &&
            info.lastModified &&
            dayjs(info.lastModified).isValid() && (
              <div>
                <dt>更新于</dt>
                <dd>
                  <time dateTime={info.lastModified}>
                    {dayjs(info.lastModified).fromNow()}
                  </time>
                </dd>
              </div>
            )}
        </dl>
        {!external && (
          <RepositoryDownloadTrend
            type={type}
            namespace={namespace}
            name={name}
          />
        )}
      </section>
      {tab === "card" && <ArticleOutline content={readmeContent} />}
      <SidebarRelationshipsCard
        namespace={namespace}
        namespaceLink={namespaceLink}
        metadata={metadata}
        metadataInHeader
        repoType={type}
      />
      <RepositoryStorage storage={info.storage} namespace={namespace} />
    </aside>
  );
}
