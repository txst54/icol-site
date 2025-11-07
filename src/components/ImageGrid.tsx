"use client";

import Image from "next/image";

interface ImageGridProps {
  images: string[];
}

export default function ImageGrid({ images }: ImageGridProps) {
  return (
    <div className="grid grid-cols-4 gap-4 w-full max-w-7xl mx-auto p-4">
      {images.slice(0, 9).map((src, index) => (
        <div
          key={index}
          className="relative w-full overflow-hidden rounded-xl flex items-center justify-center"
          style={{
            aspectRatio: "4 / 3", // keeps them rectangular
            maxHeight: "70px",   // keeps grid compact
          }}
        >
          <Image
            src={src}
            alt={`Grid image ${index + 1}`}
            fill
            className="object-contain p-2 invert"
            sizes="(max-width: 768px) 100vw, 33vw"
          />
        </div>
      ))}
    </div>
  );
}
