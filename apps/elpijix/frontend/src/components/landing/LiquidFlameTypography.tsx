import { useEffect, useRef } from "react";

interface Splat { x: number; y: number; radius: number; life: number; vx: number; vy: number }

export function LiquidFlameTypography({ text }: { text: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const splatsRef = useRef<Splat[]>([]);
  const shapeRef = useRef<HTMLCanvasElement | null>(null);
  const revealRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const shape = document.createElement("canvas");
    const reveal = document.createElement("canvas");
    const shapeContext = shape.getContext("2d");
    const revealContext = reveal.getContext("2d");
    if (!shapeContext || !revealContext) return;
    shapeRef.current = shape;
    revealRef.current = reveal;
    let width = 1;
    let height = 1;
    let frame = 0;
    let time = 0;
    let lastSplat = 0;

    const paintShape = (): void => {
      shape.width = Math.max(1, width); shape.height = Math.max(1, height);
      shapeContext.clearRect(0, 0, width, height);
      shapeContext.fillStyle = "#000";
      const size = Math.max(38, Math.min(112, width / Math.max(10, text.length * 0.52)));
      shapeContext.font = `900 ${size}px Inter, system-ui, sans-serif`;
      shapeContext.textBaseline = "middle";
      shapeContext.letterSpacing = `${Math.max(0, size * .02)}px`;
      const words = text.split(" · ");
      if (width < 680) {
        const smallSize = Math.max(32, Math.min(58, width / 9)); shapeContext.font = `900 ${smallSize}px Inter, system-ui, sans-serif`;
        shapeContext.textAlign = "center";
        words.forEach((word, index) => shapeContext.fillText(word, width / 2, height / 2 + (index - (words.length - 1) / 2) * smallSize * 1.1));
      } else {
        shapeContext.textAlign = "center";
        shapeContext.fillText(text, width / 2, height / 2);
      }
    };

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect(); if (rect.width < 1 || rect.height < 1) return;
      width = Math.floor(rect.width); height = Math.floor(rect.height);
      const dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.max(1, Math.floor(width * dpr)); canvas.height = Math.max(1, Math.floor(height * dpr)); canvas.style.width = `${width}px`; canvas.style.height = `${height}px`; context.scale(dpr, dpr); context.imageSmoothingEnabled = false;
      reveal.width = width; reveal.height = height; revealContext.clearRect(0, 0, width, height); paintShape(); canvas.dataset.ready = "true";
    };

    const addSplat = (x: number, y: number, strength = 1): void => { splatsRef.current.push({ x, y, radius: 25 + Math.random() * 38 * strength, life: 1, vx: (Math.random() - .5) * 12, vy: (Math.random() - .5) * 12 }); if (splatsRef.current.length > 80) splatsRef.current.shift(); };
    const pointer = (event: PointerEvent): void => { const rect = canvas.getBoundingClientRect(); const x = event.clientX - rect.left; const y = event.clientY - rect.top; pointerRef.current = { x, y }; if (performance.now() - lastSplat > 18) { addSplat(x, y); lastSplat = performance.now(); } };
    const leave = (): void => { pointerRef.current = null; };
    canvas.addEventListener("pointermove", pointer); canvas.addEventListener("pointerdown", pointer); canvas.addEventListener("pointerleave", leave);

    const render = (): void => {
      time += .025;
      context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, canvas.width, canvas.height); context.imageSmoothingEnabled = false; context.scale(Math.min(2, window.devicePixelRatio || 1), Math.min(2, window.devicePixelRatio || 1));
      // Animated emerald + blue plasma source.
      context.globalCompositeOperation = "source-over"; context.fillStyle = "#FFFFFF"; context.fillRect(0, 0, width, height);
      const plasmaCanvas = document.createElement("canvas"); plasmaCanvas.width = Math.max(1, width); plasmaCanvas.height = Math.max(1, height); const plasma = plasmaCanvas.getContext("2d");
      if (plasma) {
        const gradient = plasma.createLinearGradient(0, 0, width, height); gradient.addColorStop(0, "#16A34A"); gradient.addColorStop(.45, "#22C55E"); gradient.addColorStop(1, "#0284C7"); plasma.fillStyle = gradient; plasma.fillRect(0, 0, width, height);
        plasma.globalCompositeOperation = "screen"; plasma.fillStyle = "#38BDF8"; for (let index = 0; index < 14; index += 1) { const x = (Math.sin(time + index * 1.7) * .5 + .5) * width; const y = (Math.cos(time * .8 + index) * .5 + .5) * height; plasma.beginPath(); plasma.arc(x, y, 18 + Math.sin(time + index) * 10, 0, Math.PI * 2); plasma.fill(); }
        context.drawImage(plasmaCanvas, 0, 0, width, height);
      }
      // Draw fading splats into the reveal mask. Letters are applied afterward.
      const activeSplats = splatsRef.current.filter((splat) => splat.life > 0); splatsRef.current = activeSplats;
      revealContext.clearRect(0, 0, width, height); revealContext.fillStyle = "#FFFFFF";
      for (const splat of activeSplats) { splat.x += splat.vx; splat.y += splat.vy; splat.vx *= .92; splat.vy *= .92; splat.life *= .992; revealContext.globalAlpha = Math.min(1, splat.life * .75); revealContext.beginPath(); revealContext.arc(splat.x, splat.y, splat.radius * (.7 + .3 * splat.life), 0, Math.PI * 2); revealContext.fill(); }
      revealContext.globalAlpha = 1; revealContext.globalCompositeOperation = "source-over";
      context.globalCompositeOperation = "destination-in"; context.drawImage(reveal, 0, 0); context.globalCompositeOperation = "destination-in"; context.drawImage(shape, 0, 0); context.globalCompositeOperation = "source-over";
      frame = requestAnimationFrame(render);
    };

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null; observer?.observe(canvas); resize(); render();
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); canvas.removeEventListener("pointermove", pointer); canvas.removeEventListener("pointerdown", pointer); canvas.removeEventListener("pointerleave", leave); };
  }, [text]);

  return <div className="relative mx-auto mt-14 w-full max-w-6xl px-2"><h2 className="sr-only">{text}</h2><canvas ref={canvasRef} className="h-52 w-full touch-none sm:h-44" aria-hidden="true" /></div>;
}
