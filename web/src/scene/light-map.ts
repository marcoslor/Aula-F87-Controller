import * as THREE from 'three';
import type { Layout } from '@/lib/layout';

/** Light on a plane, as a small texture: every LED drawn as a soft spot, by the GPU. */
export class LightMap {
  /** The part of the board it covers: its first corner, from the middle of the board, and its size. */
  readonly rect: THREE.Vector4;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly spots: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  /** Covers the board and `margin` keys around it, with `px` texels to a key. Light under `least` is left out. */
  constructor(layout: Layout, margin: number, px: number, sigma: number, least: number, leds: THREE.Texture) {
    const w = layout.width + margin * 2;
    const h = layout.height + margin * 2;
    this.rect = new THREE.Vector4(-w / 2, -h / 2, w, h);
    this.target = new THREE.WebGLRenderTarget(Math.round(w * px), Math.round(h * px), { type: THREE.HalfFloatType, depthBuffer: false });

    const reach = sigma * Math.sqrt(-2 * Math.log(least));
    const at: number[] = [];
    const index: number[] = [];
    layout.keys.forEach((key, i) => {
      // LEDs face the typist, so the pool of light sits toward the front.
      const middle = [key.x + (key.w - layout.width) / 2, key.y + (key.h - layout.height) / 2 + 0.26];
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at.push(...middle, x * reach, z * reach, i);
      index.push(...[0, 1, 2, 0, 2, 3].map((v) => i * 4 + v));
    });
    const data = new THREE.InterleavedBuffer(new Float32Array(at), 5);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 2, 0));
    g.setAttribute('aOff', new THREE.InterleavedBufferAttribute(data, 2, 2));
    g.setAttribute('aLed', new THREE.InterleavedBufferAttribute(data, 1, 4));
    g.setIndex(index);
    this.spots = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        uniforms: {
          uLeds: { value: leds },
          uRect: { value: this.rect },
          // Wide spots overlap, so they add up to about one where every LED is on.
          uSpot: { value: new THREE.Vector3(Math.min(1, 1 / (2 * Math.PI * sigma * sigma)), 2 * sigma * sigma, least) },
        },
        vertexShader: `
          attribute vec2 aOff; attribute float aLed;
          uniform sampler2D uLeds; uniform vec4 uRect; uniform vec3 uSpot;
          varying vec2 vOff; varying vec3 vLight;
          void main() {
            vOff = aOff;
            vLight = texelFetch(uLeds, ivec2(int(aLed + 0.5), 0), 0).rgb * uSpot.x;
            gl_Position = vec4((position.xy + aOff - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.0, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 uSpot;
          varying vec2 vOff; varying vec3 vLight;
          void main() {
            float weight = exp(-dot(vOff, vOff) / uSpot.y);
            gl_FragColor = vec4(weight > uSpot.z ? vLight * weight : vec3(0.0), 1.0);
          }`,
      }),
    );
    this.spots.frustumCulled = false;
  }

  get texture(): THREE.Texture {
    return this.target.texture;
  }

  /** Adds up every LED's light. */
  cast(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(this.spots, camera);
    renderer.setRenderTarget(null);
  }

  dispose(): void {
    this.target.dispose();
    this.spots.geometry.dispose();
    this.spots.material.dispose();
  }
}
