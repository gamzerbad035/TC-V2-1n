"use client";
import { useState } from "react";
export function ProductGallery({
  images,
  name,
  cover,
}: {
  images?: string[];
  name: string;
  cover?: string;
}) {
  const [selected, select] = useState(0);
  const photos =
    Array.isArray(images) && images.length
      ? images.slice(0, 4)
      : cover
        ? [cover]
        : [];
  if (!photos.length) return null;
  const index = selected < photos.length ? selected : 0;
  return (
    <div className="min-w-0 space-y-2">
      <div className="relative overflow-hidden rounded-xl bg-slate-50">
        <img
          src={photos[index]}
          className="aspect-[16/9] max-h-64 w-full object-contain"
          alt={name + " · photo " + (index + 1)}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
        {photos.length > 1 && (
          <span className="absolute bottom-2 right-2 rounded-full bg-slate-950/75 px-2 py-1 text-xs text-white">
            {index + 1} / {photos.length}
          </span>
        )}
      </div>
      {photos.length > 1 && (
        <div className="flex gap-2 px-1 py-1">
          {photos.map((url, i) => (
            <button
              type="button"
              key={url + i}
              aria-label={"Show photo " + (i + 1)}
              aria-pressed={index === i}
              onClick={() => select(i)}
              className={
                "overflow-hidden rounded-lg border-2 " +
                (index === i ? "border-blue-600" : "border-transparent")
              }
            >
              <img
                src={url}
                className="h-10 w-14 object-cover"
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
