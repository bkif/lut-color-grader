export interface CubeLut {
  size: number;
  data: Uint8Array;
}

export function parseCubeLut(text: string): CubeLut {
  let size = 2;
  const values: number[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("LUT_3D_SIZE")) {
      size = Number(line.split(/\s+/)[1]) || 2;
      continue;
    }
    if (/^[A-Z_]+/.test(line)) continue;
    const parts = line.split(/\s+/).map(Number);
    if (parts.length >= 3) {
      values.push(
        Math.max(0, Math.min(255, Math.round(parts[0] * 255))),
        Math.max(0, Math.min(255, Math.round(parts[1] * 255))),
        Math.max(0, Math.min(255, Math.round(parts[2] * 255))),
        255
      );
    }
  }
  return { size, data: new Uint8Array(values) };
}

export function generateFilmicLut(preset: "teal-orange" | "noir" | "warm"): CubeLut {
  const size = 8;
  const data = new Uint8Array(size * size * size * 4);
  let ptr = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        let nr = r / (size - 1);
        let ng = g / (size - 1);
        let nb = b / (size - 1);
        if (preset === "teal-orange") {
          nr = Math.min(1, nr * 1.08 + 0.03);
          nb = Math.min(1, nb * 0.92 + (1 - nr) * 0.08);
        } else if (preset === "noir") {
          const l = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          nr = ng = nb = Math.pow(l, 1.15);
        } else {
          nr = Math.min(1, nr * 1.1);
          ng = Math.min(1, ng * 1.02);
          nb = nb * 0.85;
        }
        data[ptr++] = Math.round(nr * 255);
        data[ptr++] = Math.round(ng * 255);
        data[ptr++] = Math.round(nb * 255);
        data[ptr++] = 255;
      }
    }
  }
  return { size, data };
}

export class LutEngine {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private imgTex: WebGLTexture;
  private lutTex: WebGLTexture;
  private vao: WebGLVertexArrayObject;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL2 not supported");
    this.gl = gl;

    const vs = `#version 300 es
    const vec2 P[3] = vec2[3](vec2(-1,-1), vec2(3,-1), vec2(-1,3));
    out vec2 v_uv;
    void main(){ v_uv = P[gl_VertexID]*0.5+0.5; gl_Position = vec4(P[gl_VertexID],0,1); }`;

    const fs = `#version 300 es
    precision highp float;
    precision highp sampler3D;
    uniform sampler2D u_img;
    uniform sampler3D u_lut;
    uniform float u_wipe;
    in vec2 v_uv;
    out vec4 fragColor;
    void main(){
      vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
      vec3 orig = texture(u_img, uv).rgb;
      vec3 graded = texture(u_lut, orig).rgb;
      fragColor = vec4(v_uv.x < u_wipe ? graded : orig, 1.0);
    }`;

    const p = gl.createProgram()!;
    const cs = (t: number, s: string) => {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      return sh;
    };
    gl.attachShader(p, cs(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, cs(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    this.program = p;
    this.vao = gl.createVertexArray()!;
    this.imgTex = gl.createTexture()!;
    this.lutTex = gl.createTexture()!;
  }

  uploadImage(src: TexImageSource): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }

  uploadLut(lut: CubeLut): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, lut.size, lut.size, lut.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut.data);
  }

  render(wipe: number): void {
    const gl = this.gl;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.uniform1i(gl.getUniformLocation(this.program, "u_img"), 0);
    gl.uniform1i(gl.getUniformLocation(this.program, "u_lut"), 1);
    gl.uniform1f(gl.getUniformLocation(this.program, "u_wipe"), wipe);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
