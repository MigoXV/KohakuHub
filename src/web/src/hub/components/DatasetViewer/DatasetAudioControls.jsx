import { useEffect, useRef, useState } from "react";

function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const twoDigits = (value) => String(value).padStart(2, "0");
  const prefix = hours ? `${hours}:${twoDigits(minutes)}` : String(minutes);
  return `${prefix}:${twoDigits(whole % 60)}`;
}

export function DatasetAudioControls({ source, label, focusPlayer, onError }) {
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
  const silent = muted || volume === 0;
  const elapsed = formatTime(position);
  const total = duration ? formatTime(duration) : "–:–";

  useEffect(() => {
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

  async function togglePlayback() {
    const audio = player.current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch (error) {
      if (error.name !== "AbortError") onError();
    }
  }

  function finishScrubbing() {
    if (scrubbing.current === null) return;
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
      className="dataset-audio-player"
      role="group"
      aria-label={`音频播放器，${label}`}
      onKeyDown={(event) => {
        if (volumeOpen && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setVolumeOpen(false);
          volumeButton.current.focus();
        }
      }}
    >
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
      <div className="dataset-audio-controls">
        <button
          type="button"
          className="dataset-audio-button"
          ref={playButton}
          aria-label={playing ? "暂停" : "继续播放"}
          onClick={togglePlayback}
        >
          <span
            className={
              playing ? "i-carbon-pause-filled" : "i-carbon-play-filled"
            }
            aria-hidden="true"
          />
        </button>
        <span className="dataset-audio-time" aria-hidden="true">
          {elapsed}
        </span>
        <input
          className="dataset-audio-range"
          aria-label="播放进度"
          aria-valuetext={duration ? `${elapsed}，共 ${total}` : undefined}
          type="range"
          min="0"
          max={duration || 1}
          step="any"
          value={Math.min(position, duration)}
          disabled={!duration}
          style={{
            "--audio-progress": `${duration ? Math.min(100, (position / duration) * 100) : 0}%`,
          }}
          onPointerDown={() => {
            scrubbing.current = player.current.currentTime;
          }}
          onPointerUp={finishScrubbing}
          onBlur={finishScrubbing}
          onPointerCancel={() => {
            scrubbing.current = null;
            setPosition(player.current.currentTime);
          }}
          onChange={(event) => {
            const next = Number(event.target.value);
            setPosition(next);
            if (scrubbing.current === null) player.current.currentTime = next;
            else scrubbing.current = next;
          }}
        />
        <span
          className="dataset-audio-time dataset-audio-duration"
          aria-hidden="true"
        >
          {total}
        </span>
        <button
          type="button"
          className="dataset-audio-button"
          ref={volumeButton}
          aria-label="调节音量"
          aria-expanded={volumeOpen}
          onClick={() => setVolumeOpen((open) => !open)}
        >
          <span
            className={silent ? "i-carbon-volume-mute" : "i-carbon-volume-up"}
            aria-hidden="true"
          />
        </button>
      </div>
      {volumeOpen && (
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
