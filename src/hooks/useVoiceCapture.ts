import { useCallback, useRef, useState } from "react";
import { resampleTo } from "../lib/audio/resample";
import { voiceApi } from "../features/checkout/api";

const TARGET_SAMPLE_RATE = 16000;

export interface UseVoiceCaptureOptions {
  enabled: boolean;
  lang: string;
  onTranscript: (transcript: string) => void;
  onError?: (message: string) => void;
}

/** Push-to-talk mic capture: `start()` on press, `stop()` on release. Records
 * raw PCM via a muted `ScriptProcessorNode` tap (no audible playback),
 * resamples to 16kHz mono, and sends it to the offline `transcribe_voice`
 * command. Mirrors `useBarcodeScanner`'s "listen, then hand off a result"
 * shape, but driven by explicit press/release rather than a DOM listener. */
export function useVoiceCapture({ enabled, lang, onTranscript, onError }: UseVoiceCaptureOptions) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const muteRef = useRef<GainNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);

  const start = useCallback(async () => {
    if (!enabled || recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      const mute = audioContext.createGain();
      mute.gain.value = 0;

      chunksRef.current = [];
      processor.onaudioprocess = (event) => {
        chunksRef.current.push(new Float32Array(event.inputBuffer.getChannelData(0)));
      };

      source.connect(processor);
      processor.connect(mute);
      mute.connect(audioContext.destination);

      streamRef.current = stream;
      audioContextRef.current = audioContext;
      processorRef.current = processor;
      muteRef.current = mute;
      setRecording(true);
    } catch (e) {
      onError?.((e as Error).message);
    }
  }, [enabled, recording, onError]);

  const stop = useCallback(async () => {
    if (!recording) return;
    setRecording(false);

    const audioContext = audioContextRef.current;
    const sourceRate = audioContext?.sampleRate ?? TARGET_SAMPLE_RATE;

    processorRef.current?.disconnect();
    muteRef.current?.disconnect();
    void audioContext?.close();
    streamRef.current?.getTracks().forEach((track) => track.stop());

    const totalLength = chunksRef.current.reduce((sum, chunk) => sum + chunk.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of chunksRef.current) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    chunksRef.current = [];

    if (merged.length === 0) return;

    const resampled = resampleTo(merged, sourceRate, TARGET_SAMPLE_RATE);

    setTranscribing(true);
    try {
      const transcript = await voiceApi.transcribe(Array.from(resampled), lang);
      if (transcript.trim()) onTranscript(transcript.trim());
    } catch (e) {
      onError?.((e as Error).message);
    } finally {
      setTranscribing(false);
    }
  }, [recording, lang, onTranscript, onError]);

  return { recording, transcribing, start, stop };
}
