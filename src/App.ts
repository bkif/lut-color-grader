import { LutEngine, generateFilmicLut } from "./gl/lutEngine";

export function mountApp(root: HTMLElement): void {
  root.innerHTML = `
    <div style="padding:20px;display:flex;flex-direction:column;align-items:center;gap:12px;">
      <h1 style="margin:0;font-size:20px;">LUT Color Grader</h1>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
        <select id="preset" style="background:#18181b;color:#fff;padding:6px;border-radius:6px;">
          <option value="teal-orange">Teal &amp; Orange</option>
          <option value="noir">Filmic Noir</option>
          <option value="warm">Warm Sunset</option>
        </select>
        <label style="font-size:12px;">Before/After Wipe <input id="wipe" type="range" min="0" max="1" step="0.01" value="0.6"></label>
        <button id="export-btn" type="button" style="padding:6px 12px;border-radius:6px;border:none;background:#38bdf8;color:#000;font-weight:600;cursor:pointer;">Download PNG</button>
      </div>
      <canvas id="lut-canvas" width="640" height="360" style="max-width:100%;border-radius:10px;border:1px solid #27272a;"></canvas>
    </div>
  `;

  const canvas = root.querySelector<HTMLCanvasElement>("#lut-canvas")!;
  const engine = new LutEngine(canvas);

  const sample = document.createElement("canvas");
  sample.width = 640;
  sample.height = 360;
  const sctx = sample.getContext("2d")!;
  const grad = sctx.createLinearGradient(0, 0, 640, 360);
  grad.addColorStop(0, "#1e3a8a");
  grad.addColorStop(0.5, "#f97316");
  grad.addColorStop(1, "#fef08a");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 640, 360);

  engine.uploadImage(sample);
  engine.uploadLut(generateFilmicLut("teal-orange"));

  const wipeInput = root.querySelector<HTMLInputElement>("#wipe")!;
  const draw = () => engine.render(Number(wipeInput.value));
  draw();

  wipeInput.addEventListener("input", draw);
  root.querySelector<HTMLSelectElement>("#preset")!.addEventListener("change", (e) => {
    const val = (e.target as HTMLSelectElement).value as "teal-orange" | "noir" | "warm";
    engine.uploadLut(generateFilmicLut(val));
    draw();
  });

  root.querySelector<HTMLButtonElement>("#export-btn")!.addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "graded.png";
    a.click();
  });
}
