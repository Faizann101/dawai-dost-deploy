// Voice service with browser Web Speech fallback and clean backend hook for ElevenLabs.
// NEVER place an ElevenLabs API key in frontend code; fetch audio via a secure backend endpoint when enabled.

const LANG_MAP = {
  en: 'en-IN',
  hi: 'hi-IN',
};

const RATE_NORMAL = 0.95;
const RATE_SLOW = 0.50;

let currentState = {
  activeId: null, // e.g. 'amoxicillin|morning' or 'global'
  status: 'idle', // 'idle' | 'playing' | 'paused'
  text: '',
  lang: 'en',
  slow: false,
};

let activeUtterance = null;
let fallbackTimer = null;
const listeners = new Set();

// ElevenLabs audio from the backend. The app registers a resolver that returns the audio URL for a
// medicine's instruction (or null for short status phrases, which stay on browser speech).
let audioResolver = null;
let activeAudio = null;

export function setAudioResolver(fn) {
  audioResolver = fn;
}

function stopAudio() {
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio = null;
  }
}

/** Play stored ElevenLabs audio; if it cannot play (offline first time, no key), fall back to speech. */
function startAudio(url, text, lang, slow, activeId) {
  clearFallbackTimer();
  stopAudio();
  if (hasSpeechSynthesis()) window.speechSynthesis.cancel();
  const id = activeId || 'global';
  const audio = new Audio(url);
  activeAudio = audio;
  currentState = { activeId: id, status: 'playing', text, lang, slow: Boolean(slow) };
  notify();
  const done = () => {
    if (activeAudio !== audio) return;
    activeAudio = null;
    currentState = { ...currentState, activeId: null, status: 'idle' };
    notify();
  };
  const fallback = () => {
    if (activeAudio !== audio) return;
    activeAudio = null;
    speechOnly(text, lang, slow, activeId);
  };
  audio.onended = done;
  audio.onerror = fallback;
  audio.play().catch(fallback);
}

function notify() {
  const snapshot = { ...currentState };
  listeners.forEach((fn) => fn(snapshot));
}

function clearFallbackTimer() {
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
}

function hasSpeechSynthesis() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Future ElevenLabs integration point:
 * Replace this browser synthesis call with fetch('/api/tts', { method: 'POST', body: JSON.stringify({ text, lang, slow }) })
 * and play the returned audio blob via HTMLAudioElement.
 */
function startUtterance(text, lang, slow, activeId) {
  const url = audioResolver ? audioResolver(text, lang, slow, activeId) : null;
  if (url) {
    startAudio(url, text, lang, slow, activeId);
    return;
  }
  speechOnly(text, lang, slow, activeId);
}

function speechOnly(text, lang, slow, activeId) {
  clearFallbackTimer();
  stopAudio();
  activeUtterance = null;

  if (!text) {
    currentState = { activeId: null, status: 'idle', text: '', lang, slow };
    notify();
    return;
  }

  currentState = {
    activeId: activeId || 'global',
    status: 'playing',
    text,
    lang,
    slow: Boolean(slow),
  };
  notify();

  if (!hasSpeechSynthesis()) {
    // Graceful timed fallback when Web Speech API is unavailable
    const durationMs = Math.max(1500, Math.min(8000, text.length * (slow ? 85 : 55)));
    fallbackTimer = setTimeout(() => {
      if (currentState.activeId === (activeId || 'global') && currentState.status === 'playing') {
        currentState = { ...currentState, activeId: null, status: 'idle' };
        notify();
      }
    }, durationMs);
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANG_MAP[lang] || 'en-IN';
    utterance.rate = slow ? RATE_SLOW : RATE_NORMAL;

    const myId = activeId || 'global';
    activeUtterance = utterance;

    utterance.onend = () => {
      if (activeUtterance === utterance) {
        activeUtterance = null;
        currentState = { ...currentState, activeId: null, status: 'idle' };
        notify();
      }
    };

    utterance.onerror = () => {
      if (activeUtterance === utterance) {
        activeUtterance = null;
        currentState = { ...currentState, activeId: null, status: 'idle' };
        notify();
      }
    };

    window.speechSynthesis.speak(utterance);

    // Safety guard for headless environments where speechSynthesis.speak() neither plays nor fires onend
    const voices = window.speechSynthesis.getVoices?.() || [];
    if (voices.length === 0) {
      const approxMs = Math.max(1800, Math.min(7000, text.length * (slow ? 85 : 55)));
      fallbackTimer = setTimeout(() => {
        if (activeUtterance === utterance && currentState.status === 'playing') {
          activeUtterance = null;
          currentState = { ...currentState, activeId: null, status: 'idle' };
          notify();
        }
      }, approxMs);
    }
    void myId;
  } catch {
    currentState = { ...currentState, activeId: null, status: 'idle' };
    notify();
  }
}

export const voiceController = {
  subscribe(listener) {
    listeners.add(listener);
    listener({ ...currentState });
    return () => listeners.delete(listener);
  },

  getState() {
    return { ...currentState };
  },

  play(text, lang = 'en', slow = false, activeId = 'global') {
    const id = activeId || 'global';
    // If same instruction is currently paused, genuinely resume it
    if (currentState.activeId === id && currentState.status === 'paused' && activeAudio) {
      activeAudio.play().catch(() => {});
      currentState = { ...currentState, status: 'playing' };
      notify();
      return;
    }
    if (currentState.activeId === id && currentState.status === 'paused') {
      if (hasSpeechSynthesis() && window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
          currentState = { ...currentState, status: 'playing' };
          notify();
          return;
        } catch {
          // Fall through to restart cleanly if resume fails
        }
      } else if (!hasSpeechSynthesis()) {
        currentState = { ...currentState, status: 'playing' };
        notify();
        return;
      }
    }
    startUtterance(text, lang, slow, id);
  },

  pause(activeId) {
    if (activeId && currentState.activeId !== activeId) return;
    if (currentState.status !== 'playing') return;

    clearFallbackTimer();
    if (activeAudio) {
      activeAudio.pause();
    } else if (hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore browser quirk
      }
    }
    currentState = { ...currentState, status: 'paused' };
    notify();
  },

  replay(text, lang = 'en', slow = false, activeId = 'global') {
    this.stop();
    startUtterance(text, lang, slow, activeId);
  },

  stop() {
    clearFallbackTimer();
    stopAudio();
    activeUtterance = null;
    if (hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    if (currentState.status !== 'idle' || currentState.activeId !== null) {
      currentState = { ...currentState, activeId: null, status: 'idle' };
      notify();
    }
  },
};

export function speak(text, lang = 'en', slow = false, activeId = 'global') {
  voiceController.play(text, lang, slow, activeId);
}

export function stop() {
  voiceController.stop();
}
