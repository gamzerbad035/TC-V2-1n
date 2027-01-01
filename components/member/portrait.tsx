"use client";
import { useState } from "react";
export function Portrait({ name }: { name: string }) {
  const [loaded, set] = useState(false);
  return (
    <span className="relative flex size-full items-center justify-center overflow-hidden rounded-full">
      {!loaded && name.charAt(0).toUpperCase()}
      <img
        src="/api/member/portrait"
        alt=""
        className={
          "absolute inset-0 size-full object-cover " +
          (loaded ? "" : "opacity-0")
        }
        onLoad={() => set(true)}
        onError={() => set(false)}
      />
    </span>
  );
}
