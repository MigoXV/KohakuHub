import { useEffect, useRef, useState } from "react";
import "./AudioControls.css";

function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const twoDigits = (value) => String(value).padStart(2, "0");
  const prefix = hours ? `${hours}:${twoDigits(minutes)}` : String(minutes);
  return `${prefix}:${twoDigits(whole % 60)}`;
}

function seekWindow(audio) {
  const { currentTime, duration, seekable, buffered } = audio;
  for (let index = 0; index < seekable.length; index += 1) {
    const start = seekable.start(index);
    const end = seekable.end(index);
    if (Number.isFinite(duration) && start <= 0.01 && end >= duration - 0.01) {
      return [0, duration];
    }
    for (let chunk = 0; chunk < buffered.length; chunk += 1) {
      const low = Math.max(start, buffered.start(chunk));
      const high = Math.min(end, buffered.end(chunk));
      if (high > low && currentTime >= low - 0.01 && currentTime <= high) {
        return [low, high];
      }
    }
  }
  return [0, 0];
}

/**
 * @param {{
 *   source: string,
 *   preparing?: boolean,
 *   onActivate?: (event: import("react").MouseEvent<HTMLButtonElement>) => void,
 *   label: string,
 *   focusPlayer?: boolean,
 *   onError: (position: number, resume: boolean) => void,
 *   inline?: boolean,
 *   objectPreview?: boolean,
 *   autoPlay?: boolean,
 *   progressive?: boolean,
 *   startWhenReady?: boolean,
 *   durationMs?: number,
 *   startOffset?: number,
 *   initialSeek?: number,
 *   loadId?: number,
 *   onSeek?: (position: number, resume: boolean) => void,
 * }} props
 */
export function AudioControls({
  source,
  preparing,
  onActivate,
  label,
  focusPlayer,
  onError,
  inline = false,
  objectPreview = false,
  autoPlay = true,
  progressive = false,
  startWhenReady = false,
  durationMs,
  startOffset = 0,
  initialSeek = 0,
  loadId,
  onSeek,
}) {
  const player = useRef(null);
  const playButton = useRef(null);
  const volumeButton = useRef(null);
  const scrubbing = useRef(null);
  const pendingSeek = useRef(0);
  const shouldPlay = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekBounds, setSeekBounds] = useState([0, 0]);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const silent = muted || volume === 0;
  const elapsed = formatTime(source ? position : 0);
  const fullDuration = durationMs ? durationMs / 1000 : duration;
  const [seekStart, seekEnd] =
    progressive && !onSeek ? seekBounds : [0, fullDuration];
  const canSeek = Boolean(source && seekEnd > seekStart);
  const total = source && fullDuration ? formatTime(fullDuration) : "–:–";
  const seekPosition = Math.max(seekStart, Math.min(position, seekEnd));
  const showVolume = Boolean(source && volumeOpen);

  useEffect(() => {
    scrubbing.current = null;
    setPlaying(false);
    setPosition(startOffset || initialSeek);
    setDuration(0);
    setSeekBounds([0, 0]);
    pendingSeek.current = initialSeek;
    shouldPlay.current = autoPlay || startWhenReady;
    if (!source) {
      setVolume(1);
      setMuted(false);
      setVolumeOpen(false);
      setPlaybackRate(1);
      return;
    }
    const audio = player.current;
    audio.setAttribute("src", source);
    if (startWhenReady && !initialSeek) {
      // 显式播放可以在浏览器已解码首段时开始，autoplay 可能等待更多缓冲。
      // 正常媒体错误由 onError 处理，自动播放受限时仍可点击播放。
      audio.play().catch(() => {});
    }
    if (focusPlayer && document.activeElement === document.body) {
      playButton.current.focus({ preventScroll: true });
    }
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [
    source,
    focusPlayer,
    autoPlay,
    startWhenReady,
    startOffset,
    initialSeek,
    loadId,
  ]);

  function updateDuration(event) {
    const next = event.currentTarget.duration;
    setDuration(Number.isFinite(next) && next > 0 ? next : 0);
    updateSeekBounds(event);
  }

  function loadMetadata(event) {
    updateDuration(event);
    const audio = event.currentTarget;
    if (pendingSeek.current) {
      const target = pendingSeek.current;
      pendingSeek.current = 0;
      audio.currentTime = Number.isFinite(audio.duration)
        ? Math.min(target, audio.duration)
        : target;
      if (shouldPlay.current) audio.play().catch(() => {});
    }
  }

  function updateSeekBounds(event) {
    if (!progressive) return;
    const next = seekWindow(event.currentTarget);
    setSeekBounds((previous) =>
      previous[0] === next[0] && previous[1] === next[1] ? previous : next,
    );
  }

  function updatePosition(event) {
    const audio = event.currentTarget;
    if (scrubbing.current === null && !audio.seeking && !pendingSeek.current) {
      setPosition(
        Math.min(startOffset + audio.currentTime, fullDuration || Infinity),
      );
    }
    updateSeekBounds(event);
  }

  async function togglePlayback(event) {
    if (!source) {
      if (!preparing) onActivate?.(event);
      return;
    }
    const audio = player.current;
    if (!audio.paused) {
      shouldPlay.current = false;
      audio.pause();
      return;
    }
    shouldPlay.current = true;
    if (audio.ended && startOffset > 0 && onSeek) {
      onSeek(0, true);
      return;
    }
    if (pendingSeek.current) return;
    try {
      if (progressive && audio.ended && !audio.seekable.length) audio.load();
      await audio.play();
    } catch (error) {
      if (player.current === audio && error.name !== "AbortError") {
        onError(position, shouldPlay.current);
      }
    }
  }

  function seekTo(next) {
    if (onSeek) {
      onSeek(next, shouldPlay.current);
    } else if (player.current.readyState) {
      player.current.currentTime = next;
    } else {
      pendingSeek.current = next;
    }
  }

  function finishScrubbing() {
    if (scrubbing.current === null || !player.current) return;
    const next = scrubbing.current;
    scrubbing.current = null;
    seekTo(next);
  }

  function toggleMute() {
    const audio = player.current;
    if (volume === 0) audio.volume = 1;
    audio.muted = !silent;
  }

  return (
    <div
      className={
        inline
          ? "dataset-audio-player dataset-audio-inline"
          : "dataset-audio-player"
      }
      role="group"
      aria-label={`音频播放器，${label}`}
      onKeyDown={(event) => {
        if (showVolume && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setVolumeOpen(false);
          volumeButton.current.focus();
        }
      }}
    >
      {preparing && (
        <span className="sr-only" role="status">
          正在准备音频…
        </span>
      )}
      {source && (
        <audio
          ref={player}
          hidden
          autoPlay={autoPlay && !initialSeek}
          preload="metadata"
          onLoadedMetadata={loadMetadata}
          onDurationChange={updateDuration}
          onProgress={updateSeekBounds}
          onCanPlay={updateSeekBounds}
          onPlay={() => {
            shouldPlay.current = true;
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            shouldPlay.current = false;
            setPlaying(false);
            if (fullDuration) setPosition(fullDuration);
          }}
          onTimeUpdate={updatePosition}
          onSeeked={updatePosition}
          onVolumeChange={(event) => {
            setVolume(event.currentTarget.volume);
            setMuted(event.currentTarget.muted);
          }}
          onError={() => onError(position, shouldPlay.current)}
        />
      )}
      <div
        className="dataset-audio-controls"
        data-volume-open={inline && showVolume ? "true" : undefined}
      >
        <button
          type="button"
          className="dataset-audio-button"
          ref={playButton}
          aria-label={
            source && playing
              ? "暂停"
              : source && (position > 0 || autoPlay)
                ? "继续播放"
                : `播放音频，${label}`
          }
          aria-disabled={preparing || undefined}
          onClick={togglePlayback}
        >
          <span
            className={
              preparing
                ? "i-carbon-circle-dash"
                : source && playing
                  ? "i-carbon-pause-filled"
                  : "i-carbon-play-filled"
            }
            aria-hidden="true"
          />
        </button>
        <span
          className="dataset-audio-time"
          aria-hidden="true"
          title={objectPreview ? `${elapsed} / ${total}` : elapsed}
        >
          {objectPreview ? `${elapsed} / ${total}` : elapsed}
        </span>
        <input
          className="dataset-audio-range"
          aria-label="播放进度"
          aria-valuetext={canSeek ? `${elapsed}，共 ${total}` : undefined}
          type="range"
          min={canSeek ? seekStart : 0}
          max={canSeek ? seekEnd : 1}
          step="any"
          value={canSeek ? seekPosition : 0}
          disabled={!canSeek}
          style={{
            "--audio-progress": `${canSeek ? ((seekPosition - seekStart) / (seekEnd - seekStart)) * 100 : 0}%`,
          }}
          onPointerDown={() => {
            scrubbing.current = seekPosition;
          }}
          onPointerUp={finishScrubbing}
          onBlur={finishScrubbing}
          onPointerCancel={() => {
            scrubbing.current = null;
            setPosition(startOffset + (player.current?.currentTime ?? 0));
          }}
          onChange={(event) => {
            const next = Number(event.target.value);
            setPosition(next);
            if (scrubbing.current === null) seekTo(next);
            else scrubbing.current = next;
          }}
        />
        {!objectPreview && (
          <span
            className="dataset-audio-time dataset-audio-duration"
            aria-hidden="true"
            title={total}
          >
            {total}
          </span>
        )}
        <button
          type="button"
          className="dataset-audio-button"
          ref={volumeButton}
          aria-label="调节音量"
          aria-expanded={showVolume}
          disabled={!source}
          onClick={() => setVolumeOpen((open) => !open)}
        >
          <span
            className={
              source && silent ? "i-carbon-volume-mute" : "i-carbon-volume-up"
            }
            aria-hidden="true"
          />
        </button>
        {objectPreview && (
          <select
            className="audio-playback-rate"
            aria-label="播放速度"
            value={playbackRate}
            disabled={!source}
            onChange={(event) => {
              const next = Number(event.currentTarget.value);
              player.current.playbackRate = next;
              setPlaybackRate(next);
            }}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
        )}
      </div>
      {showVolume && (
        <div className="dataset-audio-volume">
          <button
            type="button"
            className="dataset-audio-button"
            aria-label={silent ? "取消静音" : "静音"}
            onClick={toggleMute}
          >
            <span
              className={silent ? "i-carbon-volume-mute" : "i-carbon-volume-up"}
              aria-hidden="true"
            />
          </button>
          <input
            className="dataset-audio-range"
            type="range"
            aria-label="音量"
            aria-valuetext={`${Math.round(volume * 100)}%`}
            min="0"
            max="1"
            step="0.01"
            value={volume}
            style={{ "--audio-progress": `${volume * 100}%` }}
            onChange={(event) => {
              const audio = player.current;
              audio.volume = Number(event.target.value);
              if (audio.volume > 0) audio.muted = false;
              setVolume(audio.volume);
              setMuted(audio.muted);
            }}
          />
          <span className="dataset-audio-time" aria-hidden="true">
            {Math.round(volume * 100)}%
          </span>
        </div>
      )}
    </div>
  );
}
