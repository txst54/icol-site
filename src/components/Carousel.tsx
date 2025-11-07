"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const sponsors = [
  "/assets/colleges/ut.png",
  "/assets/colleges/stanford.png",
  "/assets/colleges/nus.png",
  "/assets/colleges/ku.png",
  "/assets/colleges/ustc.png",
];

export default function SponsorCarousel() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);
  const speed = 1; // px per frame

  useEffect(() => {
    // Wait for images to load
    const timer = setTimeout(() => setIsReady(true), 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const scroll = scrollRef.current;
    const container = containerRef.current;
    if (!scroll || !container || !isReady) return;

    let animationFrame: number;
    let position = 0;

    // Get the actual width of the container holding one set of sponsors
    const halfWidth = scroll.scrollWidth / 2;

    const animate = () => {
      position += speed;

      // Reset seamlessly when one full set has scrolled past
      if (position >= halfWidth) {
        position = 0;
      }

      scroll.style.transform = `translateX(-${position}px)`;
      animationFrame = requestAnimationFrame(animate);
    };

    animationFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame);
  }, [isReady]);

  return (
    <div ref={containerRef} className="relative w-full overflow-hidden py-8">
      <div
        ref={scrollRef}
        className="flex w-max will-change-transform"
      >
        {/* Triple the list for ultra-smooth seamless scrolling */}
        {[...sponsors, ...sponsors, ...sponsors].map((src, i) => (
          <div
            key={i}
            className="mx-12 flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity duration-300"
            style={{ flexShrink: 0 }}
          >
            <Image
              src={src}
              alt="Sponsor logo"
              width={120}
              height={120}
              className="object-contain"
            />
          </div>
        ))}
      </div>
    </div>
  );
}