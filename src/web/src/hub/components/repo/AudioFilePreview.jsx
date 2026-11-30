import { useEffect, useState } from "react";
import { AudioControls } from "@/components/common/AudioControls.jsx";

export function VideoFilePreview({ source, name }) {
  return (
    <div className="text-center">
      <video
        src={source}
        controls
        className="max-w-full h-auto mx-auto"
        style={{ maxHeight: 600 }}
        aria-label={`视频预览，${name}`}
      >
        <track kind="captions" label={`${name} captions`} />
      </video>
    </div>
  );
}

export default function AudioFilePreview({ source, name, ambiguous }) {
  const [kind, setKind] = useState(ambiguous ? "" : "audio");
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ambiguous) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function detectOgg() {
      let contentType = "";
      try {
        const response = await fetch(source, { method: "HEAD", signal });
        if (response.ok)
          contentType = response.headers.get("Content-Type") || "";
      } catch {
        // Repositories with generic metadata use the conventional audio extension.
      }
      if (!signal.aborted)
        setKind(contentType.startsWith("video/") ? "video" : "audio");
    }
    detectOgg();
    return () => controller.abort();
  }, [ambiguous, source]);

  if (kind === "video") return <VideoFilePreview source={source} name={name} />;
  return (
    <div className="repo-audio-preview">
      <AudioControls
        key={attempt}
        source={kind && !error ? source : ""}
        preparing={!kind}
        label={name}
        objectPreview
        autoPlay={attempt > 0}
        startWhenReady={attempt > 0}
        onError={() => setError(true)}
        onActivate={() => {
          setError(false);
          setAttempt((previous) => previous + 1);
        }}
      />
      {error && (
        <p className="repo-audio-error" role="alert">
          无法播放音频，可重试播放或下载原文件。
        </p>
      )}
    </div>
  );
}
