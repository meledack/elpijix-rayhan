import { useEffect, useRef } from "react";

interface Blob {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

export function LiquidInkCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<SVGFEDisplacementMapElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(pointer: fine)");
    if (!finePointer.matches) return;
    canvasRef.current?.classList.remove("hidden");

    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const blobs: Blob[] = [];
    const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, px: 0, py: 0, speed: 0 };
    let raf = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      canvas.width = window.innerWidth * ratio;
      canvas.height = window.innerHeight * ratio;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();

    const onMove = (event: PointerEvent) => {
      pointer.px = pointer.x;
      pointer.py = pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.speed = Math.min(40, Math.hypot(pointer.x - pointer.px, pointer.y - pointer.py));
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${pointer.x - 18}px, ${pointer.y - 18}px, 0)`;
        ringRef.current.style.opacity = "1";
      }
      if (blobs.length > (reduced ? 8 : 26)) blobs.shift();
      const count = pointer.speed > 12 && !reduced ? 2 : 1;
      for (let index = 0; index < count; index += 1) {
        blobs.push({
          x: pointer.x + (Math.random() - 0.5) * 22,
          y: pointer.y + (Math.random() - 0.5) * 22,
          radius: 16 + Math.random() * 34 + pointer.speed * 0.8,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45 + 0.16,
          life: 1,
          hue: 158 + Math.random() * 62,
        });
      }
    };

    const onLeave = () => {
      if (ringRef.current) ringRef.current.style.opacity = "0";
    };

    let smoothedScale = 0;
    const render = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      context.globalCompositeOperation = "screen";
      for (let index = blobs.length - 1; index >= 0; index -= 1) {
        const blob = blobs[index];
        blob.x += blob.vx;
        blob.y += blob.vy;
        blob.life -= 0.016;
        if (blob.life <= 0) {
          blobs.splice(index, 1);
          continue;
        }
        const gradient = context.createRadialGradient(
          blob.x,
          blob.y,
          0,
          blob.x,
          blob.y,
          blob.radius,
        );
        gradient.addColorStop(0, `hsla(${blob.hue}, 100%, 68%, ${0.22 * blob.life})`);
        gradient.addColorStop(0.45, `hsla(${blob.hue + 28}, 95%, 58%, ${0.1 * blob.life})`);
        gradient.addColorStop(1, "hsla(220, 100%, 50%, 0)");
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(blob.x, blob.y, blob.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalCompositeOperation = "source-over";

      const targetScale = Math.min(58, pointer.speed * 1.6);
      smoothedScale += (targetScale - smoothedScale) * 0.08;
      pointer.speed *= 0.92;
      if (filterRef.current) {
        filterRef.current.setAttribute("scale", reduced ? "0" : smoothedScale.toFixed(2));
      }

      raf = requestAnimationFrame(render);
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <>
      <svg className="absolute h-0 w-0 overflow-hidden" aria-hidden>
        <defs>
          <filter id="liquid-ink-distortion" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.022"
              numOctaves={2}
              seed={7}
              result="inkNoise"
            />
            <feDisplacementMap
              ref={filterRef}
              id="liquid-ink-displacement"
              in="SourceGraphic"
              in2="inkNoise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-[5] hidden opacity-80"
        aria-hidden
      />
      <div
        ref={ringRef}
        className="pointer-events-none fixed left-0 top-0 z-[6] hidden h-9 w-9 rounded-full border border-teal/50 opacity-0 mix-blend-screen transition-opacity duration-200 lg:block"
        aria-hidden
      >
        <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal shadow-[0_0_12px_rgba(0,245,212,0.9)]" />
      </div>
    </>
  );
}
