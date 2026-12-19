// The pond canvas already contains the koi and the bottom of the pond.
// Sample it through the moving surface, leaving the DOM completely untouched.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0., 1.);
  uv = vec2(corner.x, 1.0 - corner.y);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D pond;
uniform highp sampler2D heights;
uniform vec2 size;
uniform float cell;
out vec4 color;
void main() {
  vec2 texel = 1.0 / vec2(textureSize(heights, 0));
  vec2 p = (uv * size / cell + 2.5) * texel;
  vec2 slope = vec2(
    textureOffset(heights, p, ivec2(1,0)).r - textureOffset(heights, p, ivec2(-1,0)).r,
    textureOffset(heights, p, ivec2(0,1)).r - textureOffset(heights, p, ivec2(0,-1)).r);
  vec3 normal = normalize(vec3(slope, 1.0));
  vec3 below = texture(pond, uv + normal.xy * 16.0 / size).rgb;
  float facing = dot(normal.xy, vec2(0.68,0.73));
  float sun = max(0.0, dot(normal, vec3(0.263, 0.283, 0.922)));
  // Subtract the flat-surface response so the still pond has no tint.
  float highlight = 0.45 * (pow(sun, 64.0) - 0.0055);
  vec3 sky = vec3(0.18,0.28,0.35) * (1.0 - normal.z);
  color = vec4(below * (1.0 + 0.84 * facing) + sky + highlight, 1.0);
}`;

// Use an independent layer so that loss of a WebGL context never takes
// the pond or pointer input down with it.
export function createRenderer(layer) {
  const gl = layer.getContext("webgl2", {
    failIfMajorPerformanceCaveat: true,
    antialias: false,
    depth: false,
    alpha: false,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const size = gl.getUniformLocation(program, "size");
  const cell = gl.getUniformLocation(program, "cell");
  const textures = ["pond", "heights"].map((name, i) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), i);
    return texture;
  });
  return {
    resize(canvas, water, w, h) {
      layer.width = canvas.width;
      layer.height = canvas.height;
      gl.viewport(0, 0, layer.width, layer.height);
      gl.uniform2f(size, w, h);
      gl.uniform1f(cell, water.cell);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R16F,
        water.cols,
        water.rows,
        0,
        gl.RED,
        gl.FLOAT,
        null,
      );
    },
    render(canvas, water) {
      if (gl.isContextLost()) return false;
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        canvas,
      );
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        water.cols,
        water.rows,
        gl.RED,
        gl.FLOAT,
        water.heightMap,
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    destroy() {
      for (const texture of textures) gl.deleteTexture(texture);
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}
