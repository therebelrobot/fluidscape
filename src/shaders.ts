/**
 * GLSL ES 3.00 shaders for the stable-fluids solver.
 *
 * The simulation follows Jos Stam's "Stable Fluids": velocity is advected,
 * made divergence-free with a Jacobi pressure solve, and a dye field is
 * advected through that velocity field. Curl/vorticity adds the swirling
 * detail that makes the result read as liquid rather than smoke.
 */

export const vertexShader = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPosition;

out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;

uniform vec2 texelSize;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const fragHeader = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

out vec4 fragColor;

`;

/** Scales a texture — used both to copy on resize and to decay pressure. */
export const clearShader =
  fragHeader +
  `uniform sampler2D uTexture;
uniform float value;

void main() {
  fragColor = value * texture(uTexture, vUv);
}
`;

/** Adds a soft gaussian blob of dye and/or velocity. */
export const splatShader =
  fragHeader +
  `uniform sampler2D uTarget;
uniform float aspectRatio;
uniform vec3 color;
uniform vec2 point;
uniform float radius;

void main() {
  vec2 p = vUv - point;
  p.x *= aspectRatio;
  vec3 splat = exp(-dot(p, p) / radius) * color;
  vec3 base = texture(uTarget, vUv).xyz;
  fragColor = vec4(base + splat, 1.0);
}
`;

/** Semi-Lagrangian advection: trace backwards through the velocity field. */
export const advectionShader =
  fragHeader +
  `uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 texelSize;
uniform float dt;
uniform float dissipation;

void main() {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
  fragColor = dissipation * texture(uSource, coord);
}
`;

/** Scalar curl of the velocity field, used for vorticity confinement. */
export const curlShader =
  fragHeader +
  `uniform sampler2D uVelocity;

void main() {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  fragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}
`;

/** Pushes velocity along curl gradients to restore small-scale swirl. */
export const vorticityShader =
  fragHeader +
  `uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float curl;
uniform float dt;

void main() {
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;

  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;

  vec2 velocity = texture(uVelocity, vUv).xy + force * dt;
  fragColor = vec4(clamp(velocity, -1000.0, 1000.0), 0.0, 1.0);
}
`;

/** Divergence of velocity, with reflective boundaries at the edges. */
export const divergenceShader =
  fragHeader +
  `uniform sampler2D uVelocity;

void main() {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;

  if (vL.x < 0.0) { L = -C.x; }
  if (vR.x > 1.0) { R = -C.x; }
  if (vT.y > 1.0) { T = -C.y; }
  if (vB.y < 0.0) { B = -C.y; }

  fragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}
`;

/** One Jacobi iteration of the Poisson pressure equation. */
export const pressureShader =
  fragHeader +
  `uniform sampler2D uPressure;
uniform sampler2D uDivergence;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float divergence = texture(uDivergence, vUv).x;
  fragColor = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
}
`;

/** Projects velocity back onto a divergence-free field. */
export const gradientSubtractShader =
  fragHeader +
  `uniform sampler2D uPressure;
uniform sampler2D uVelocity;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 velocity = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
  fragColor = vec4(velocity, 0.0, 1.0);
}
`;

/** Displays the dye with a little normal-based shading for depth. */
export const displayShader =
  fragHeader +
  `uniform sampler2D uTexture;
uniform vec2 texelSize;
uniform float uTransparent;

void main() {
  vec3 c = texture(uTexture, vUv).rgb;
  vec3 lc = texture(uTexture, vL).rgb;
  vec3 rc = texture(uTexture, vR).rgb;
  vec3 tc = texture(uTexture, vT).rgb;
  vec3 bc = texture(uTexture, vB).rgb;

  vec3 normal = normalize(vec3(length(rc) - length(lc), length(tc) - length(bc), 0.35));
  float diffuse = clamp(dot(normal, vec3(0.0, 0.0, 1.0)) + 0.65, 0.6, 1.0);
  c *= diffuse;
  c = c / (1.0 + c * 0.25);

  float alpha = mix(1.0, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0), uTransparent);
  fragColor = vec4(c, alpha);
}
`;
