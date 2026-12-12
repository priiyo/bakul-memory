"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { xp } from "@/lib/store";
import { sampleTrack, VOID_TRACK, WORLD_TRACK, lerp, clamp01 } from "@/lib/animationConfig";
import { T, VOID_Y } from "@/lib/constants";
import { useUI } from "@/hooks/useMemoryTimeline";

const pos = new THREE.Vector3();
const look = new THREE.Vector3();
const tmp = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const ray = new THREE.Raycaster();

/**
 * Drives the cinematic camera from the story clock, adds soft cursor parallax,
 * adapts framing for portrait phones, and hands control to OrbitControls in Memory Mode.
 */
export function CameraRig() {
  const { camera, size } = useThree();
  const ui = useUI();
  const controls = useRef<OrbitImpl>(null);
  const parallax = useRef(new THREE.Vector2());
  const blendBack = useRef(1);
  const lookCur = useRef(new THREE.Vector3(0, VOID_Y, -10));

  useEffect(() => {
    if (ui.memoryMode && controls.current) {
      controls.current.target.copy(lookCur.current);
      controls.current.update();
    }
    if (!ui.memoryMode) blendBack.current = 0;
  }, [ui.memoryMode]);

  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    xp.aspect = aspect;
    const narrow = aspect < 0.8;
    const targetFov = aspect < 1 ? lerp(58, 50, clamp01((aspect - 0.5) / 0.5)) : 42;
    if (Math.abs(cam.fov - targetFov) > 0.01) {
      cam.fov = targetFov;
      cam.updateProjectionMatrix();
    }

    // pointer ray (for particle interaction)
    ray.setFromCamera(xp.pointer, cam);
    xp.rayOrigin.copy(ray.ray.origin);
    xp.rayDir.copy(ray.ray.direction);

    if (xp.ui.memoryMode) {
      controls.current?.update();
      return;
    }

    const phase = xp.ui.phase;
    const t = phase === "story" ? xp.t : -1;
    const inWorld = phase === "story" && t >= T.flashPeak;
    if (inWorld) sampleTrack(WORLD_TRACK, t, pos, look);
    else {
      sampleTrack(VOID_TRACK, t, pos, look);
      // intro breathing drift
      pos.x += Math.sin(xp.wall * 0.2) * 0.3;
      pos.y += Math.sin(xp.wall * 0.27) * 0.15;
    }

    if (xp.debugCam) {
      pos.set(...xp.debugCam.pos);
      look.set(...xp.debugCam.look);
    }

    if (inWorld && narrow && !xp.debugCam) {
      // pull back a little so both people fit on a tall phone screen
      const k = lerp(1.28, 1.0, clamp01((t - 46) / 6));
      tmp.copy(pos).sub(look).multiplyScalar(k);
      pos.copy(look).add(tmp);
      pos.y += 0.25 * k;
    }

    // soft parallax from cursor / device tilt
    parallax.current.lerp(xp.pointer, 1 - Math.exp(-dt * 2.2));
    right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const amp = inWorld ? 0.32 : 0.6;
    pos.addScaledVector(right, parallax.current.x * amp).addScaledVector(up, parallax.current.y * amp * 0.5);

    // after Memory Mode, glide back to the story path
    if (blendBack.current < 1) {
      blendBack.current = Math.min(1, blendBack.current + dt * 0.7);
      const k = blendBack.current * blendBack.current * (3 - 2 * blendBack.current);
      cam.position.lerp(pos, k);
      lookCur.current.lerp(look, k);
    } else {
      cam.position.copy(pos);
      lookCur.current.copy(look);
    }
    cam.lookAt(lookCur.current);
  });

  return (
    <OrbitControls
      ref={controls}
      enabled={ui.memoryMode}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={2.5}
      maxDistance={22}
      maxPolarAngle={Math.PI * 0.49}
      rotateSpeed={0.6}
      zoomSpeed={0.6}
      makeDefault={false}
    />
  );
}
