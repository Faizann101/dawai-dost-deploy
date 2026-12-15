import React from 'react';
import {
  PlayVoiceIcon,
  PauseVoiceIcon,
  ReplayVoiceIcon,
  SlowVoiceIcon,
  AudioWaveIcon,
} from '../icons';

export function VoiceControls({
  voiceKey,
  speechText,
  lang,
  slow,
  onToggleSlow,
  voiceState,
  onPlay,
  onPause,
  onReplay,
  t,
  compact = false,
}) {
  const isActive = voiceState.activeId === voiceKey;
  const isPlaying = isActive && voiceState.status === 'playing';
  const isPaused = isActive && voiceState.status === 'paused';

  return (
    <div
      className={`dd-voice-bar ${compact ? 'is-compact' : ''} ${isPlaying ? 'is-playing' : ''} ${isPaused ? 'is-paused' : ''}`}
      data-testid={`voice-controls-${voiceKey}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`dd-vbtn dd-vbtn-play ${isPlaying ? 'is-active' : ''} ${isPaused ? 'is-resume' : ''}`}
        onClick={() => onPlay(speechText, lang, slow, voiceKey)}
        aria-label={isPaused ? t.resume : t.play}
        aria-pressed={isPlaying}
        data-testid={`voice-play-${voiceKey}`}
      >
        <PlayVoiceIcon size={compact ? 19 : 22} />
        <span className="sr-only">{isPaused ? t.resume : t.play}</span>
      </button>

      <button
        type="button"
        className={`dd-vbtn dd-vbtn-pause ${isPaused ? 'is-active' : ''}`}
        onClick={() => onPause(voiceKey)}
        disabled={!isPlaying}
        aria-label={t.pause}
        aria-pressed={isPaused}
        data-testid={`voice-pause-${voiceKey}`}
      >
        <PauseVoiceIcon size={compact ? 19 : 22} />
        <span className="sr-only">{t.pause}</span>
      </button>

      <button
        type="button"
        className="dd-vbtn dd-vbtn-replay"
        onClick={() => onReplay(speechText, lang, slow, voiceKey)}
        aria-label={t.replay}
        data-testid={`voice-replay-${voiceKey}`}
      >
        <ReplayVoiceIcon size={compact ? 19 : 22} />
        <span className="sr-only">{t.replay}</span>
      </button>

      <button
        type="button"
        className={`dd-vbtn dd-vbtn-slow ${slow ? 'is-on' : ''}`}
        onClick={() => onToggleSlow(voiceKey, speechText, isPlaying)}
        aria-label={t.slowMode}
        aria-pressed={slow}
        data-testid={`voice-slow-${voiceKey}`}
      >
        <SlowVoiceIcon size={compact ? 19 : 22} />
        <span className="sr-only">{t.slowMode}</span>
      </button>

      {(isPlaying || isPaused) && (
        <span
          className={`dd-audio-indicator ${isPlaying ? 'is-playing' : 'is-paused'}`}
          data-testid={`voice-indicator-${voiceKey}`}
        >
          <AudioWaveIcon
            active={isPlaying}
            paused={isPaused}
            size={compact ? 18 : 22}
            label={isPlaying ? t.playing : t.paused}
          />
        </span>
      )}
    </div>
  );
}
