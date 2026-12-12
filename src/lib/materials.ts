import * as THREE from "three";

/** Shared uniforms updated once per frame. */
export const sharedUniforms = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0, 0.35) },
  uGust: { value: 0 },
};

/**
 * Adds gentle wind sway to instanced foliage. Displacement grows with the
 * vertex's local height (weight) so roots stay planted and tips move.
 */
export function addWind(
  mat: THREE.Material,
  opts: { amount: number; freq: number; heightWeight?: boolean; translucency?: THREE.Color },
) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = sharedUniforms.uTime;
    s.uniforms.uWind = sharedUniforms.uWind;
    s.uniforms.uGust = sharedUniforms.uGust;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime; uniform vec3 uWind; uniform float uGust;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float w = ${opts.heightWeight ? "clamp(position.y * 2.5, 0.0, 1.5)" : "1.0"};
          float ph = dot(ip, vec3(0.37, 0.11, 0.53));
          float sway = sin(uTime * ${opts.freq.toFixed(2)} + ph) * 0.6 + sin(uTime * ${(opts.freq * 2.3).toFixed(2)} + ph * 1.7) * 0.4;
          float amt = ${opts.amount.toFixed(3)} * (1.0 + uGust * 2.5);
          transformed.x += (uWind.x * 0.6 + sway) * amt * w;
          transformed.z += (uWind.z * 0.6 + sway * 0.5) * amt * w;
          transformed.y += sin(uTime * 1.7 + ph * 3.0) * amt * 0.25 * w;
        }`,
      );
    if (opts.translucency) {
      s.uniforms.uTrans = { value: opts.translucency };
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uTrans;")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += uTrans * diffuseColor.rgb * 1.4;`,
        );
    }
  };
  mat.customProgramCacheKey = () => `wind-${opts.amount}-${opts.freq}-${!!opts.heightWeight}-${!!opts.translucency}`;
  return mat;
}

/** Adds the same warm golden-hour rim light to an existing material (e.g. from a GLB). */
export function addRim(m: THREE.MeshStandardMaterial, rim = "#ffcf8a", strength = 0.55, power = 2.4) {
  if (!m || (m as THREE.Material).userData.rim) return m;
  m.userData.rim = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: new THREE.Color(rim) };
    s.uniforms.uSunW = { value: new THREE.Vector3(-9, 10, -13).normalize() };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform vec3 uSunW;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          float fres = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          vec3 sunV = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz);
          float facing = smoothstep(-0.35, 0.75, dot(normal, sunV));
          totalEmissiveRadiance += uRim * pow(fres, ${power.toFixed(2)}) * ${strength.toFixed(2)} * (0.15 + 0.85 * facing);
        }`,
      );
  };
  m.customProgramCacheKey = () => `addrim-${rim}-${strength}-${power}`;
  m.needsUpdate = true;
  return m;
}

/** Warm rim light so back-lit figures glow at their edges like in golden hour. */
export function rimMaterial(color: string, rim = "#ffc777", strength = 1.1, power = 2.6) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: new THREE.Color(rim) };
    s.uniforms.uRimStrength = { value: strength };
    s.uniforms.uSunW = { value: new THREE.Vector3(-9, 10, -13).normalize() };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform float uRimStrength; uniform vec3 uSunW;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          float fres = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          vec3 sunV = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz);
          float facing = smoothstep(-0.35, 0.75, dot(normal, sunV));
          totalEmissiveRadiance += uRim * pow(fres, ${power.toFixed(2)}) * uRimStrength * (0.12 + 0.88 * facing);
        }`,
      );
  };
  m.customProgramCacheKey = () => `rim-${rim}-${strength}-${power}`;
  return m;
}
