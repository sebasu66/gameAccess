import { useEffect, useRef } from "react";

/** Las brasas que suben por la escena; su color es del sabor (`--ga-arch-ember`). */
export default function ArchEmbers() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const air = canvas.current, pen = air?.getContext("2d");
    if (!air || !pen) return;
    const sparks = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + .6, v: Math.random() * .035 + .012, p: Math.random() * 7 }));
    const color = getComputedStyle(air).color;
    let frame = 0, last = 0;
    const draw = (time: number) => {
      const step = Math.min(.05, (time - last) / 1000);
      last = time;
      if (air.width !== air.clientWidth || air.height !== air.clientHeight) { air.width = air.clientWidth; air.height = air.clientHeight; }
      pen.clearRect(0, 0, air.width, air.height);
      pen.fillStyle = color;
      for (const spark of sparks) {
        spark.y -= spark.v * step;
        if (spark.y < 0) { spark.y = 1; spark.x = Math.random(); }
        pen.globalAlpha = .35 + .35 * Math.sin(time / 600 + spark.p);
        pen.beginPath();
        pen.arc((spark.x + Math.sin(time / 2400 + spark.p) * .012) * air.width, spark.y * air.height, spark.r, 0, 7);
        pen.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} className="ga-arch-embers" aria-hidden="true" />;
}
