import * as THREE from 'three';

export function makeSky(scene: THREE.Scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(465, 20, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 direction;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(direction);
        vec3 horizon = vec3(0.80, 0.77, 0.65);
        vec3 upper = vec3(0.26, 0.52, 0.71);
        vec3 color = mix(horizon, upper, pow(smoothstep(-0.02, 0.62, d.y), 0.61));
        vec3 sun = normalize(vec3(-0.74, 0.42, -0.52));
        float light = max(0.0, dot(d, sun));
        color += vec3(0.22, 0.15, 0.07) * pow(light, 8.0);
        color += vec3(0.58, 0.36, 0.18) * smoothstep(0.9985, 0.9997, light);
        vec2 p = d.xz / max(0.10, d.y + 0.15) * vec2(1.8, 2.4) + vec2(-2.7, 3.1);
        float n = noise(p) * 0.55 + noise(p * 2.13) * 0.27 + noise(p * 4.23) * 0.12 + noise(p * 8.81) * 0.06;
        float cloud = smoothstep(0.46, 0.70, n) * smoothstep(0.012, 0.21, d.y) * (1.0 - smoothstep(0.45, 0.85, d.y));
        color = mix(color, vec3(0.94, 0.90, 0.80), cloud * 0.84);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}
