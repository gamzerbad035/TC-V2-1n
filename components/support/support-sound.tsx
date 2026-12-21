"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";

const preference = "coovanta.support.muted";
let audio: AudioContext | undefined;
function muted() {
  try {
    return localStorage.getItem(preference) === "yes";
  } catch {
    return false;
  }
}
let disabled = false;
export function useSupportAudio(active: boolean) {
  useEffect(() => {
    if (!active) return;
    disabled = muted();
    const unlock = () => {
      if (disabled || !window.AudioContext) return;
      try {
        audio ??= new AudioContext();
        if (audio.state !== "running") void audio.resume().catch(() => {});
      } catch {
        /* The visual notification remains available. */
      }
    };
    const sync = () => {
      disabled = muted();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("pointerup", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pointerup", unlock);
      window.removeEventListener("keydown", unlock);
      void audio?.close().catch(() => {});
      audio = undefined;
    };
  }, [active]);
}
function chime() {
  if (!audio || audio.state !== "running") return false;
  const at = audio.currentTime;
  for (const [index, hz] of [659, 880].entries()) {
    const tone = audio.createOscillator(),
      gain = audio.createGain();
    const start = at + index * 0.16;
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.13, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.52);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.53);
  }
  return true;
}

export function notifySupport(id: string) {
  if (disabled) return;
  const play = () => {
    if (disabled || audio?.state !== "running") return;
    // Share only an opaque conversation ID so several tabs don't ring together.
    const key = "coovanta.support.lastAlert";
    try {
      if (localStorage.getItem(key) === id) return;
    } catch {}
    if (chime()) {
      try {
        localStorage.setItem(key, id);
      } catch {}
    }
  };
  if (navigator.locks)
    void navigator.locks
      .request("coovanta.support.chime", play)
      .catch(() => {});
  else play();
}

export function SupportSoundControl() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const sync = () => setOff(muted());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  async function sample() {
    try {
      audio ??= new AudioContext();
      if (audio.state !== "running") await audio.resume();
      if (chime()) return;
    } catch {}
    toast.error("Allow sound in your browser to hear support alerts.");
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        aria-pressed={!off}
        aria-label="Sound for new cooperative requests"
        className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 font-medium text-slate-800"
        onClick={() => {
          disabled = !off;
          setOff(!off);
          try {
            localStorage.setItem(preference, disabled ? "yes" : "no");
          } catch {}
          if (!disabled) void sample();
        }}
      >
        {off ? (
          <VolumeX className="size-4" />
        ) : (
          <Volume2 className="size-4 text-blue-700" />
        )}
        Sound {off ? "off" : "on"}
      </button>
      {!off && (
        <button
          type="button"
          className="p-2 font-medium text-blue-700 hover:underline"
          onClick={sample}
        >
          Test sound
        </button>
      )}
      <p className="basis-full text-xs text-slate-500">
        New requests for an agent chime while this portal is open. Test sound
        once to allow audio in this tab.
      </p>
    </div>
  );
}
