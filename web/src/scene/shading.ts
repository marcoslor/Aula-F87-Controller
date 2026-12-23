/**
 * The board's materials. What differs from one keyboard to the next is a
 * uniform, never part of the shader, so they all run on the same programs.
 */

import * as THREE from 'three';
import { BAR, PLATE_Y } from './geometry';
import { SHEET } from './legends';

/** Keys rest down inside the opening, so only a hairline shows around them. */
export const CAP_Y = -0.15;
/** The light bar when it's off. */
export const SMOKE = '#4c4a49';

/** What every material reads. */
export const boardUniforms = () => ({
  /** Half the size of the block of keys. */
  uHalf: { value: new THREE.Vector2(9, 3) },
  /** The sides and the front of the case, from the middle. */
  uCase: { value: new THREE.Vector2(9.5, 3.6) },
  uDesk: { value: new THREE.Vector2(-1.3, 0) },
  /** Whether there are light bars in the sides. */
  uBars: { value: 0 },
  uGlow: { value: null as THREE.Texture | null },
  uGlowAt: { value: new THREE.Vector4(0, 0, 1, 1) },
  uBounce: { value: null as THREE.Texture | null },
  uBounceAt: { value: new THREE.Vector4(0, 0, 1, 1) },
  uEdge: { value: null as THREE.Texture | null },
  uLeak: { value: 0 },
  uGain: { value: 1 },
  uTrans: { value: 0.3 },
  uTint: { value: 0 },
  uIdle: { value: 0 },
  uInk: { value: 0 },
  uMark: { value: new THREE.Color('#ffffff') },
  /** How closed the openings for the keys are. */
  uLid: { value: 0 },
  /** The case on its way from one shape to another, or less than 0 at rest. */
  uMorph: { value: -1 },
  // Legends come in two sets, to fade from one to the other: texels to a key, and whether they are on the fronts.
  uTop0: { value: null as THREE.Texture | null },
  uTop1: { value: null as THREE.Texture | null },
  uFront0: { value: null as THREE.Texture | null },
  uFront1: { value: null as THREE.Texture | null },
  uPx: { value: new THREE.Vector2(224, 224) },
  uPrint: { value: new THREE.Vector2(0, 0) },
});
export type BoardUniforms = ReturnType<typeof boardUniforms>;

/** What belongs to one set of caps. */
export interface CapUniforms {
  /** Four texels for each key, listed at `KEY`. */
  uKeys: { value: THREE.Texture };
  uLeds: { value: THREE.Texture };
  /** Which legends show, 0–1. */
  uSet: { value: number };
}

/** Where things are in a key's texels. Legends are found by the middle of their cell, its back edge, and how they're stretched. */
export const KEY = { hover: 0, mark: 1, y: 2, size: 3, x: 4, z: 5, wide: 6, tall: 7, legend: [8, 10], back: [12, 13], stretch: [14, 15] } as const;

/** Reads a key's texels and puts its cap in place. */
const PLACED = `
  int slot = int(aInfo.x + 0.5);
  vec4 keyState = texelFetch(uKeys, ivec2(slot, 0), 0);
  vec4 keyPlace = texelFetch(uKeys, ivec2(slot, 1), 0);
  transformed = transformed * vec3(keyPlace.z, keyPlace.w, 1.0) * keyState.w + vec3(keyPlace.x, keyState.z, keyPlace.y);`;

/** The outside of the case, on its way to another shape. */
const RESHAPED = 'if (uMorph >= 0.0) transformed = mix(aFrom, aTo, uMorph);';

export type Kind = 'cap' | 'plate' | 'case' | 'base';

const VERTEX: Record<Kind, { declare: string; normal?: string; place: string }> = {
  cap: {
    declare: 'attribute vec2 aFace; attribute vec3 aInfo; uniform sampler2D uKeys; uniform vec2 uPx; varying vec3 vInfo; varying vec2 vTop0; varying vec2 vTop1; varying vec2 vBack; varying float vFacing;',
    place: `${PLACED}
      vInfo = aInfo;
      vFacing = normal.z;
      vec4 cell = texelFetch(uKeys, ivec2(slot, 2), 0);
      vec4 more = texelFetch(uKeys, ivec2(slot, 3), 0);
      vBack = more.xy;
      vec2 sheet = vec2(${SHEET.w}.0, ${SHEET.h}.0);
      vTop0 = (cell.xy + aFace * vec2(more.z, 1.0)) * uPx.x / sheet;
      vTop1 = (cell.zw + aFace * vec2(more.w, 1.0)) * uPx.y / sheet;
      vTop0.y = 1.0 - vTop0.y;
      vTop1.y = 1.0 - vTop1.y;`,
  },
  plate: { declare: '', place: '' },
  case: {
    declare: 'attribute vec3 aFrom; attribute vec3 aTo; attribute vec3 aFromNormal; attribute vec3 aToNormal; attribute vec3 aFromColor; attribute vec3 aToColor; uniform float uMorph; varying vec3 vPaint;',
    normal: 'if (uMorph >= 0.0) objectNormal = normalize(mix(aFromNormal, aToNormal, uMorph));',
    place: `${RESHAPED} vPaint = mix(aFromColor, aToColor, max(uMorph, 0.0));`,
  },
  get base() {
    return this.case;
  },
};

/** Light added to each. */
const LIGHT: Record<Kind, string> = {
  // Every LED sits right on it, so it shows their colour even in daylight.
  plate: 'totalEmissiveRadiance += (texture2D(uGlow, onGlow(vAt)).rgb + fromSides(vAt)) * mix(vec3(1.0), diffuseColor.rgb, 0.5) * (0.7 + 1.3 * uGain) * (1.0 - uLid);',
  // Only the walls around the keys catch it. The outside of the case stays dark.
  case: `
    float inside = step(abs(vAt.x), uHalf.x + 0.15) * step(abs(vAt.z), uHalf.y + 0.15);
    float well = inside * smoothstep(-0.02, ${PLATE_Y.toFixed(2)}, vAt.y);
    totalEmissiveRadiance += (texture2D(uGlow, onGlow(vAt)).rgb + fromSides(vAt)) * diffuseColor.rgb * well * (0.35 + 0.9 * uGain);`,
  // Light gets through the case and off the desk, most of all low down.
  base: `
    float under = smoothstep(0.6, 0.05, vAt.y - (uDesk.x + uDesk.y * vAt.z));
    totalEmissiveRadiance += texture2D(uBounce, (vAt.xz - uBounceAt.xy) / uBounceAt.zw).rgb * uGain * uLeak * (0.3 + 0.9 * under);
    if (uBars > 0.5) {
      // And the light bar shines on the plastic around it.
      float along = alongBar(vAt.z);
      float off = abs(vAt.y + 0.68 + 0.0514 * (uCase.y - vAt.z));
      vec4 bar = textureLod(uEdge, vec2(along, 0.5), 0.0);
      float near = smoothstep(uCase.x - 0.35, uCase.x - 0.12, abs(vAt.x))
        * smoothstep(-0.06, 0.04, along) * smoothstep(1.06, 0.96, along) * exp(-off * 6.0);
      totalEmissiveRadiance += bar.rgb * bar.a * near * (0.2 + 0.35 * uGain);
    }`,
  cap: `
    vec3 around = texture2D(uGlow, onGlow(vAt)).rgb;
    vec3 own = texelFetch(uLeds, ivec2(int(vInfo.x + 0.5), 0), 0).rgb;
    float up = clamp(vInfo.y, 0.0, 1.0);
    float edge = clamp(vInfo.z, 0.0, 1.0);
    float low = pow(1.0 - up, 1.7);
    vec3 plastic = mix(vec3(1.0), diffuseColor.rgb, 0.65);
    // Black plastic hardly lets any through.
    float clear = 0.2 + 0.8 * smoothstep(0.01, 0.25, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
    totalEmissiveRadiance += around * plastic * uGain * (low * 1.25 + uTrans * (1.0 - 0.55 * up)) * clear;
    // A bright line where the cap meets the plate, washed out like a real LED up close.
    float foot = pow(1.0 - up, 9.0);
    totalEmissiveRadiance += fromSides(vAt) * plastic * low * (0.3 + 0.5 * uGain);
    totalEmissiveRadiance += mix(around, vec3(max(around.r, max(around.g, around.b))), 0.18) * uGain * foot * 0.9;
    diffuseColor.rgb *= 1.0 - 0.8 * uTint * max(own.r, max(own.g, own.b));
    totalEmissiveRadiance += own * uTint * (0.35 + 0.65 * up) * mix(vec3(1.0), diffuseColor.rgb, 0.25);
    float fronts = mix(uPrint.x, uPrint.y, uSet);
    if (fronts > 0.0) {
      float face = 1.0 - vInfo.y / 0.9;
      vec2 at0 = vec2(vTop0.x, 1.0 - (vBack.x + face) * uPx.x / ${SHEET.h}.0);
      vec2 at1 = vec2(vTop1.x, 1.0 - (vBack.y + face) * uPx.y / ${SHEET.h}.0);
      float front = step(0.0, face) * smoothstep(0.55, 0.8, vFacing);
      float print = legend(uFront0, uFront1, at0, at1, uPrint).a * front;
      // Blurred copies of the legend stand in for light scattering in the cap around it.
      float halo = mix(textureLod(uFront0, at0, 4.5).a * uPrint.x, textureLod(uFront1, at1, 4.5).a * uPrint.y, uSet) * front;
      float shine = max(own.r, max(own.g, own.b));
      // Lit by the LED, or in plain ink that contrasts with the cap while editing.
      float bright = dot(own, vec3(0.3, 0.6, 0.1)) * uTint;
      vec3 ink = mix(vec3(0.95, 0.98, 1.0) * uGain * 0.75, vec3(0.0), max(step(uInk, 1.5), step(0.22, bright)));
      vec3 paper = mix(vec3(0.96, 0.98, 1.0) * (1.0 - 0.85 * shine), vec3(0.012, 0.045, 0.1), step(0.5, uInk));
      // A picked cap swaps cap and legend colors outright.
      float picked = key.y * fronts * step(0.5, uInk);
      float pale = step(0.5, uMark.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, uMark, picked);
      totalEmissiveRadiance = mix(totalEmissiveRadiance, uMark * pale * 0.5, picked);
      paper = mix(paper, vec3(1.0 - pale), picked);
      ink = mix(ink, vec3(0.45 * (1.0 - pale)), picked);
      vec3 through = mix(own, vec3(shine), 0.12) * (1.1 + 0.5 * uGain) + uIdle * (1.0 - shine);
      totalEmissiveRadiance += own * halo * uGain * step(uInk, 0.5) * 0.55;
      diffuseColor.rgb = mix(diffuseColor.rgb, paper, print);
      totalEmissiveRadiance = mix(totalEmissiveRadiance, uInk > 0.5 ? ink : through, print);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, uMark, key.y * smoothstep(0.1, 0.6, edge));
    totalEmissiveRadiance += uMark * (key.y * edge * 0.9 + key.x * (0.05 + 0.25 * edge));`,
};

/** The keys stand close together, so little of the room's light gets down between them. */
const SHADE: Partial<Record<Kind, string>> = {
  plate: 'mix(0.2, 1.0, uLid)',
  case: 'mix(1.0, 0.22, well)',
  cap: `mix(0.4, 1.0, smoothstep(${CAP_Y.toFixed(2)}, ${(CAP_Y + 0.34).toFixed(2)}, vAt.y))`,
};

const PAINT: Partial<Record<Kind, string>> = {
  cap: `vec4 key = texelFetch(uKeys, ivec2(int(vInfo.x + 0.5), 0), 0);
    diffuseColor *= legend(uTop0, uTop1, vTop0, vTop1, vec2(1.0));`,
  case: 'if (uMorph >= 0.0) diffuseColor.rgb = vPaint;',
  base: 'if (uMorph >= 0.0) diffuseColor.rgb = vPaint;',
};

/**
 * Three's lighting, with one smoothed look at the shadow map instead of five.
 * On a map half the size, that blurs the edges as much.
 */
const ONE_TAP = THREE.ShaderChunk.lights_fragment_begin.replace(
  /getShadow\( directionalShadowMap[^;]*?vDirectionalShadowCoord\[ i \] \)/,
  `(all(lessThan(abs(vDirectionalShadowCoord[ i ].xy - 0.5), vec2(0.5)))
    ? texture(directionalShadowMap[ i ], vDirectionalShadowCoord[ i ].xyz + vec3(0.0, 0.0, directionalLightShadow.shadowBias)) : 1.0)`,
);

/** Adds LED light to a standard material. */
export function lit(material: THREE.MeshStandardMaterial, kind: Kind, uniforms: object): THREE.MeshStandardMaterial {
  const { declare, normal, place } = VERTEX[kind];
  const shade = SHADE[kind];
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${declare}\nvarying vec3 vAt;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${place}\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uGlow; uniform sampler2D uBounce; uniform sampler2D uEdge; uniform vec4 uGlowAt; uniform vec4 uBounceAt;
        uniform vec2 uHalf; uniform vec2 uCase; uniform vec2 uDesk; uniform float uBars; uniform float uLeak; uniform float uGain; uniform float uLid; uniform float uMorph;
        varying vec3 vAt;
        vec2 onGlow(vec3 at) {
          return (at.xz - uGlowAt.xy) / uGlowAt.zw;
        }
        float alongBar(float z) {
          return (z + uHalf.y - ${BAR.back.toFixed(3)}) / ${(BAR.front - BAR.back).toFixed(3)};
        }
        // The light bars shine inward too, onto the plate at both ends of the board.
        vec3 fromSides(vec3 at) {
          float inward = max(0.0, uHalf.x - abs(at.x));
          // Nothing of it is left further in.
          if (uBars < 0.5 || inward > 6.0) return vec3(0.0);
          float along = alongBar(at.z);
          vec4 bar = textureLod(uEdge, vec2(clamp(along, 0.0, 1.0), 0.5), 0.0);
          float ends = smoothstep(-0.25, 0.08, along) * smoothstep(1.25, 0.92, along);
          return bar.rgb * bar.a * ends * exp(-inward * 1.7);
        }
        ${
          kind === 'cap'
            ? `uniform sampler2D uKeys; uniform sampler2D uLeds; uniform sampler2D uTop0; uniform sampler2D uTop1; uniform sampler2D uFront0; uniform sampler2D uFront1;
        uniform vec2 uPx; uniform vec2 uPrint; uniform vec3 uMark; uniform float uSet; uniform float uTrans; uniform float uTint; uniform float uIdle; uniform float uInk;
        varying vec3 vInfo; varying vec2 vTop0; varying vec2 vTop1; varying vec2 vBack; varying float vFacing;
        // The set of legends in use. Only reads both while one fades into the other.
        vec4 legend(sampler2D a, sampler2D b, vec2 atA, vec2 atB, vec2 share) {
          if (uSet <= 0.0) return texture2D(a, atA) * share.x;
          if (uSet >= 1.0) return texture2D(b, atB) * share.y;
          return mix(texture2D(a, atA) * share.x, texture2D(b, atB) * share.y, uSet);
        }`
            : kind === 'plate'
              ? ''
              : 'varying vec3 vPaint;'
        }`,
      )
      .replace('#include <map_fragment>', PAINT[kind] ?? '')
      .replace('#include <lights_fragment_begin>', ONE_TAP)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LIGHT[kind]}`)
      .replace(
        '#include <aomap_fragment>',
        shade
          ? `#include <aomap_fragment>
          float open = ${shade};
          reflectedLight.directDiffuse *= open; reflectedLight.directSpecular *= open;
          reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;`
          : '#include <aomap_fragment>',
      );
  };
  material.customProgramCacheKey = () => kind;
  return material;
}

/** What the shadow map sees of shapes that a shader puts in place. */
export function shadowOf(kind: 'cap' | 'case', uniforms: object): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${kind === 'cap' ? 'attribute vec3 aInfo; uniform sampler2D uKeys;' : 'attribute vec3 aFrom; attribute vec3 aTo; uniform float uMorph;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${kind === 'cap' ? PLACED : RESHAPED}`);
  };
  material.customProgramCacheKey = () => `shadow-${kind}`;
  return material;
}

const FLAT = (at: string) => `varying vec2 vAt; void main() { vAt = ${at}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** A soft shadow under the case, falling away from the light. */
export function groundShadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0.3 }, uCenter: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(9, 3) } },
    vertexShader: FLAT('position.xy'),
    fragmentShader: `
      varying vec2 vAt;
      uniform float uOpacity; uniform vec2 uCenter; uniform vec2 uSize;
      float box(vec2 p, vec2 half_, float r) {
        vec2 q = abs(p) - half_ + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      void main() {
        float contact = 1.0 - smoothstep(-0.5, 0.45, box(vAt - uCenter - vec2(0.05, -0.06), uSize, 0.6));
        float thrown = 1.0 - smoothstep(-1.6, 1.9, box(vAt - uCenter - vec2(0.55, -0.54), uSize + vec2(0.0, 0.05), 1.4));
        gl_FragColor = vec4(0.0, 0.02, 0.06, uOpacity * max(contact, thrown * 0.75));
      }`,
  });
}

/** The side strip's light on the desk, brightest at the case. */
export function spillMaterial(strip: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uStrip: { value: strip }, uGain: { value: 0 } },
    vertexShader: FLAT('uv'),
    fragmentShader: `
      varying vec2 vAt;
      uniform sampler2D uStrip;
      uniform float uGain;
      void main() {
        vec4 lit = texture2D(uStrip, vec2(1.0 - vAt.y, 0.5));
        float ends = smoothstep(0.0, 0.32, vAt.y) * smoothstep(1.0, 0.68, vAt.y);
        float out_ = pow(1.0 - vAt.x, 2.2);
        // Past the front corner nothing hides the inner edge, so it fades out there.
        float inner = mix(smoothstep(0.0, 0.3, vAt.x), 1.0, smoothstep(0.1, 0.24, vAt.y));
        vec3 light = lit.rgb * lit.a * ends * inner * out_ * uGain;
        // The canvas is see-through, so it must only cover the page as much as it lights it.
        float a = max(max(light.r, light.g), max(light.b, 0.0001));
        gl_FragColor = vec4(light / a, a);
      }`,
  });
}

/** Light from under the board on the desk around it. */
export function poolMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uBounce: { value: null }, uGain: { value: 0 } },
    vertexShader: FLAT('vec2(uv.x, 1.0 - uv.y)'),
    fragmentShader: `
      varying vec2 vAt;
      uniform sampler2D uBounce;
      uniform float uGain;
      void main() {
        vec3 light = texture2D(uBounce, vAt).rgb * uGain;
        float a = max(max(light.r, light.g), max(light.b, 0.0001));
        gl_FragColor = vec4(light / a, a);
      }`,
  });
}
