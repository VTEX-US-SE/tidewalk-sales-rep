"use client";

import { useState } from "react";

/** Product gallery (B2B store style): thumbnails beside a square main image. */
export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [i, setI] = useState(0);
  const current = images[Math.min(i, images.length - 1)];
  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row">
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto md:w-16 md:flex-col md:overflow-visible">
          {images.slice(0, 8).map((src, k) => (
            <button
              key={src + k}
              type="button"
              aria-label={`Show image ${k + 1} of ${images.length}`}
              aria-current={k === i}
              onClick={() => setI(k)}
              className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-[#f4f1ea] ${k === i ? "border-brand" : "border-line hover:border-brand-muted"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- VTEX images, no next/image loader configured */}
              <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain p-1" />
            </button>
          ))}
        </div>
      )}
      <div className="relative aspect-square flex-1 overflow-hidden rounded-card border border-line bg-[#f4f1ea]">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element -- VTEX images, no next/image loader configured
          <img src={current} alt={name} className="absolute inset-0 h-full w-full object-contain p-6" />
        ) : (
          <div className="grid h-full place-items-center text-sm text-muted">No image</div>
        )}
      </div>
    </div>
  );
}
