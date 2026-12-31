import { shelf } from './online';
import { pocket, say, stopNarration } from './pocket';
import tracks from '../data/speech.json';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type TactileSound = 'click' | 'stamp' | 'correct' | 'soft-error' | 'chime';

export function playTactileSound(type: TactileSound, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (type === 'click') {

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.032);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } else if (type === 'stamp') {

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } else if (type === 'correct') {

    const notes = [523.25, 659.25]; // C5 -> E5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  } else if (type === 'chime') {

    const notes = [440, 587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  } else if (type === 'soft-error') {

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.12);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}

export function getJapaneseVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices.filter((v) => v.lang.toLowerCase().startsWith('ja'));
}

export function localSpeech(text: string) {
  return trackURL(tracks, text);
}

function trackURL(index: Record<string, string>, text: string) {
  return Object.hasOwn(index, text) ? (index===tracks?'':shelf('voice')) + '/voices/' + index[text] + (pocket ? '.flac' : '.wav') : undefined;
}

const extra = import.meta.glob<Record<string, string>>('../data/extraSpeech/*.json', { import:'default' });

function extraSpeech(text:string) {
  // Keep buckets in sync with scripts/sync-voices.py; only open one when a place or sentence is played.
  let bucket=0;
  for (const ch of text) bucket=(bucket*31+ch.codePointAt(0)!)&31;
  return extra['../data/extraSpeech/'+bucket+'.json']();
}

let current: HTMLAudioElement | undefined;
let currentSpeech = 0;
let onCancel: (() => void) | undefined;

export function stopJapaneseSpeech(): void {
  currentSpeech++;
  stopNarration();
  onCancel?.();
  onCancel = undefined;
  current?.pause();
  current = undefined;
  window.speechSynthesis?.cancel();
}

export function speakJapanese(
  text: string,
  options: {
    rate?: number;
    excerpt?: string;
    interval?: [number,number];
    recording?: string;
    pitch?: number;
    voiceIndex?: number;
    onEnd?: () => void;
    onStart?: () => void;
    onError?: () => void;
    onCancel?: () => void;
    onProgress?: (ratio: number) => void;
    cues?: { starts: number[]; mark: (unit: number) => void };
  } = {},
): void {
  stopJapaneseSpeech();
  const request = currentSpeech;
  const cues = options.cues;
  let frame = 0;
  // Excerpt boundaries run on the paint clock. A hidden tab could play past the requested line.
  const hide = () => { if (document.hidden) stopJapaneseSpeech(); };
  if (options.interval) document.addEventListener('visibilitychange', hide);
  const clearCues = () => {
    if (options.interval) document.removeEventListener('visibilitychange', hide);
    cancelAnimationFrame(frame);
    cues?.mark(-1);
  };
  onCancel = () => { clearCues(); options.onCancel?.(); };
  const complete = () => {
    if (request !== currentSpeech) return;
    current = undefined;
    onCancel = undefined;
    clearCues();
    options.onEnd?.();
  };
  const fail = () => {
    if (request !== currentSpeech) return;
    onCancel = undefined;
    current = undefined;
    window.dispatchEvent(new Event('speech-unavailable'));
    if (options.onError) { clearCues(); options.onError(); }
    else complete();
  };
  const synthesize = () => {
    if (request !== currentSpeech) return;
    const chunks = text.match(/[^。！？!?、]{1,140}[。！？!?、]?[」』]?|[。！？!?、]/gu) ?? [text];
    if (pocket) return say(chunks,options.rate??1,options.pitch??1,{
      id:request,start:()=>options.onStart?.(),done:complete,error:fail,
    });
    if (!window.speechSynthesis) return fail();
    const voicePool = getJapaneseVoices();
    if (window.speechSynthesis.getVoices().length && !voicePool.length) return fail();
    const voice = options.voiceIndex !== undefined
      ? voicePool[options.voiceIndex % voicePool.length]
      : voicePool.find(v => /nanami|keita|kyoko|otoya|haruka/i.test(v.name)) ??
        voicePool.find(v => v.localService) ?? voicePool[0];
    const readChunk = (i: number) => {
      if (request !== currentSpeech) return;
      const msg = new SpeechSynthesisUtterance(chunks[i]);
      msg.lang = 'ja-JP';
      if (voice) msg.voice = voice;
      msg.rate = options.rate ?? 1;
      msg.pitch = options.pitch ?? 1;
      msg.onstart = () => { if (!i && request === currentSpeech) options.onStart?.(); };
      msg.onend = () => i < chunks.length - 1 ? readChunk(i + 1) : complete();
      msg.onerror = fail;
      speechSynthesis.speak(msg);
    };
    readChunk(0);
  };
  const play = (url: string | undefined) => {
    if (request !== currentSpeech) return;
    if (!url) return synthesize();
    const audio = new Audio(url);
    current = audio;
    audio.playbackRate = options.rate ?? 1;
    const interval=options.interval;
    if(interval)audio.currentTime=interval[0]/1000;
    audio.onplaying = () => {
      if (request !== currentSpeech) return;
      audio.onplaying = null;
      options.onStart?.();
      if (!cues&&!interval) return;
      let previous = -1;
      const tick = () => {
        if (request !== currentSpeech || audio.ended) return;
        const time = audio.currentTime * 1000;
        if(interval&&time>=interval[1]){
          audio.pause();
          complete();
          return;
        }
        if(cues){
          const unit = cues.starts.findLastIndex(ms => ms >= 0 && ms <= time);
          if (unit !== previous) {
            cues.mark(unit);
            previous = unit;
          }
        }
        frame = requestAnimationFrame(tick);
      };
      tick();
    };
    if (options.onProgress) audio.ontimeupdate = () => {
      if (request === currentSpeech && audio.duration) options.onProgress?.(audio.currentTime / audio.duration);
    };
    audio.onended = complete;
    audio.play().catch(options.recording ? fail : synthesize);
  };
  if (options.recording) return play(options.recording);
  const direct = options.excerpt ? '/voices/' + options.excerpt + (pocket ? '.flac' : '.wav') : localSpeech(text);
  if (direct) return play(direct);
  if (text.length > 40) return synthesize();
  extraSpeech(text).then(words => play(trackURL(words, text)), synthesize);
}
