/*! StickerPeel © 2026 David Haz · MIT + Commons Clause · /licenses/react-bits.md
 * https://github.com/DavidHDev/react-bits/blob/main/src/content/Animations/StickerPeel/StickerPeel.jsx
 * Original vertex shader, grid, program helpers and spring. Adapted for a
 * fixed corner, matte back and a shared, on-demand WebGL2 renderer.
 */
const GRID = 96;
const VERTEX = `#version 300 es
in vec2 aGrid;
uniform vec2 uCanvas;
uniform vec2 uMesh;
uniform vec2 uCenter;
uniform vec2 uDir;
uniform float uFold;
uniform float uRadius;
uniform float uAngle;
uniform float uScale;
uniform float uLift;
uniform int uPass;
uniform vec2 uShadowOffset;
uniform vec2 uShadowSlope;
out vec2 vUv;
out float vFold;
out vec3 vNormal;
out vec3 vPos;
out float vHeight;
out float vCurl;
const float PI = 3.14159265;

void main() {
  vec2 local = (aGrid - 0.5) * uMesh;
  float s = dot(local, uDir);
  float d = uFold - s;
  vec3 normal = vec3(0.0, 0.0, 1.0);
  float z = 0.0;
  vec2 p = local;
  if (d > 0.0) {
    float theta = d / uRadius;
    float along = uFold + d - PI * uRadius;
    z = 2.0 * uRadius;
    normal = vec3(0.0, 0.0, -1.0);
    if (theta < PI) {
      along = uFold - uRadius * sin(theta);
      z = uRadius * (1.0 - cos(theta));
      normal = vec3(uDir * sin(theta), cos(theta));
    }
    p += (along - s) * uDir;
  }
  float c = cos(uAngle);
  float sn = sin(uAngle);
  vec2 turned = vec2(c * p.x - sn * p.y, sn * p.x + c * p.y) * uScale;
  vNormal = vec3(c * normal.x - sn * normal.y, sn * normal.x + c * normal.y, normal.z);
  vUv = aGrid;
  vFold = d;
  vCurl = z * uScale;
  float height = z * uScale + uLift;
  vec2 screen = uCenter + turned;
  float depth = 0.0;
  if (uPass == 0 || uPass == 2) {
    vHeight = uPass == 0 ? height : z * uScale;
    screen += uShadowOffset + uShadowSlope * vHeight;
  } else {
    vHeight = height;
    depth = clamp(-height / 1000.0, -1.0, 1.0);
  }
  vPos = vec3(uCenter + turned, height);
  gl_Position = vec4(screen.x / uCanvas.x * 2.0 - 1.0, 1.0 - screen.y / uCanvas.y * 2.0, depth, 1.0);
}`;

export const spring = (state, key, target, frequency, damping, dt) => {
  const omega = 2 * Math.PI * frequency;
  const velocity = `${key}V`;
  state[velocity] += (omega * omega * (target - state[key]) - 2 * damping * omega * state[velocity]) * dt;
  state[key] += state[velocity] * dt;
};

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
};

const link = (gl, vertexSource, fragmentSource) => {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'aGrid');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
in float vFold;
in vec3 vNormal;
uniform vec3 uBack, uCrease;
uniform float uRound, uRadius;
uniform vec3 uCurlShade; // strength, width, softness
uniform vec2 uDir;
out vec4 outColor;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  if (vFold <= 0.0) discard;
  vec2 corner = (1.0-vUv)*160.0;
  if (length(max(vec2(uRound)-corner,0.0)) > uRound) discard;
  // The panel already fills the front up to the foil cut. Only the
  // underside should contribute alpha to the canvas drop-shadow.
  if (vNormal.z >= 0.0) discard;
  // Measure distance along the paper from the outermost bend. Remap
  // lighting only, leaving the mesh, silhouette and cast shadow alone.
  const float halfPi = 1.57079633;
  float arc = max(0.0, vFold / uRadius - halfPi);
  float t = clamp(arc / (halfPi * uCurlShade.y), 0.0, 1.0);
  float angle = halfPi * pow(t, 1.0 / uCurlShade.z);
  vec3 n = vec3(-uDir * cos(angle), sin(angle));
  float diffuse = max(dot(n, normalize(vec3(-0.45,-0.6,0.85))), 0.0);
  float grain = hash(floor(vUv * 700.0)) * 0.06 - 0.03;
  vec3 paper = mix(uCrease, uBack, abs(n.z));
  vec3 flatPaper = uBack * (0.77 + 0.3 * normalize(vec3(-0.45,-0.6,0.85)).z);
  vec3 shaded = paper * (0.77 + 0.3 * diffuse);
  outColor = vec4(mix(flatPaper, shaded, uCurlShade.x) + paper * grain, 1.0);
}`;

function createRenderer() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const gl = canvas.getContext('webgl2', {antialias:true, alpha:true});
    if (!gl) return null;
    const program = link(gl, VERTEX, FRAGMENT);
    if (!program) return null;
    const u = program.uniforms;
    const vertices = new Float32Array((GRID + 1) * (GRID + 1) * 2);
    for (let y = 0; y <= GRID; y++) {
      for (let x = 0; x <= GRID; x++) {
        const i = (y * (GRID + 1) + x) * 2;
        vertices[i] = x / GRID;
        vertices[i + 1] = y / GRID;
      }
    }
    const indices = new Uint16Array(GRID * GRID * 6);
    let cursor = 0;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const a = y * (GRID + 1) + x;
        const b = a + 1;
        const c = a + GRID + 1;
        const d = c + 1;
        indices.set([a, b, d, a, d, c], cursor);
        cursor += 6;
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.useProgram(program.program);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform2f(u.uCanvas,160,160);
    gl.uniform2f(u.uMesh,160,160);
    gl.uniform2f(u.uCenter,80,80);
    gl.uniform1f(u.uScale,1);
    gl.uniform1i(u.uPass,3);
    const color = (location,hex) => gl.uniform3fv(location,
      hex.slice(1).match(/../g).map(pair => parseInt(pair,16)/255));
    canvas.addEventListener('webglcontextrestored', () => { renderer = undefined; });
    return (ctx, s, x, y, distance) => {
      if (gl.isContextLost()) return false;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.uDir,-x,-y);
      gl.uniform1f(u.uFold,distance - 80*(x+y));
      gl.uniform1f(u.uRadius,s.curl);
      gl.uniform1f(u.uRound,s.round);
      gl.uniform3f(u.uCurlShade,s.curlStrength,s.curlWidth,s.curlSoftness);
      color(u.uBack,s.paper);
      color(u.uCrease,s.crease);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      ctx.clearRect(0,0,256,256);
      ctx.drawImage(canvas,0,0);
      return true;
    };
}

let renderer;
export function renderCorner(ctx, settings, x, y, distance) {
  if (renderer === undefined) renderer = createRenderer();
  return renderer?.(ctx, settings, x, y, distance) ?? false;
}
