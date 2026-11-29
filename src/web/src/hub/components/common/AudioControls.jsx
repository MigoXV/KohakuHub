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

/**
 * @param {{
 *   source: string,
 *   preparing?: boolean,
 *   onActivate?: (event: import("react").MouseEvent<HTMLButtonElement>) => void,
 *   label: string,
 *   focusPlayer?: boolean,
 *   onError: () => void,
 *   inline?: boolean,
 *   objectPreview?: boolean,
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
}) {
  const player = useRef(null);
  const playButton = useRef(null);
  const volumeButton = useRef(null);
  const scrubbing = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const silent = muted || volume === 0;
  const elapsed = formatTime(source ? position : 0);
  const canSeek = Boolean(source && duration);
  const total = canSeek ? formatTime(duration) : "–:–";
  const showVolume = Boolean(source && volumeOpen);

  useEffect(() => {
    if (!source) {
      scrubbing.current = null;
      setPlaying(false);
      setPosition(0);
      setDuration(0);
      setVolume(1);
      setMuted(false);
      setVolumeOpen(false);
      setPlaybackRate(1);
      return;
    }
    const audio = player.current;
    audio.setAttribute("src", source);
    if (focusPlayer && document.activeElement === document.body) {
      playButton.current.focus({ preventScroll: true });
    }
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [source, focusPlayer]);

  function updateDuration(event) {
    const next = event.currentTarget.duration;
    setDuration(Number.isFinite(next) && next > 0 ? next : 0);
  }

  function updatePosition(event) {
    const audio = event.currentTarget;
    if (scrubbing.current === null && !audio.seeking) {
      setPosition(audio.currentTime);
    }
  }

  async function togglePlayback(event) {
    if (!source) {
      if (!preparing) onActivate?.(event);
      return;
    }
    const audio = player.current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch (error) {
      if (player.current === audio && error.name !== "AbortError") onError();
    }
  }

  function finishScrubbing() {
    if (scrubbing.current === null || !player.current) return;
    player.current.currentTime = scrubbing.current;
    scrubbing.current = null;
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
          autoPlay
          preload="metadata"
          onLoadedMetadata={updateDuration}
          onDurationChange={updateDuration}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={updatePosition}
          onSeeked={updatePosition}
          onVolumeChange={(event) => {
            setVolume(event.currentTarget.volume);
            setMuted(event.currentTarget.muted);
          }}
          onError={onError}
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
            source ? (playing ? "暂停" : "继续播放") : `播放音频，${label}`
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
          min="0"
          max={canSeek ? duration : 1}
          step="any"
          value={canSeek ? Math.min(position, duration) : 0}
          disabled={!canSeek}
          style={{
            "--audio-progress": `${canSeek ? Math.min(100, (position / duration) * 100) : 0}%`,
          }}
          onPointerDown={() => {
            scrubbing.current = player.current.currentTime;
          }}
          onPointerUp={finishScrubbing}
          onBlur={finishScrubbing}
          onPointerCancel={() => {
            scrubbing.current = null;
            setPosition(player.current?.currentTime ?? 0);
          }}
          onChange={(event) => {
            const next = Number(event.target.value);
            setPosition(next);
            if (scrubbing.current === null) player.current.currentTime = next;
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
