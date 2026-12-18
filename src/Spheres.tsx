import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

function glassStudio() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, 256);
  ["#ffffee", "#e5f4e7", "#9abda6", "#f8f2dd", "#fff8f1"].forEach((color, i) =>
    sky.addColorStop(i / 4, color),
  );
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = "#fff";
    g.fillRect(i * 128 + 9, 36, 42, 50);
    g.fillRect(i * 128 + 55, 36, 9, 50);
    g.fillStyle = "#799280";
    g.fillRect(i * 128 + 95, 88, 19, 80);
  }
  const env = new THREE.CanvasTexture(c);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.SRGBColorSpace;
  return env;
}
function Glass({ active }: { active: boolean }) {
  const { gl, invalidate, size } = useThree();
  const group = useRef<THREE.Group>(null);
  const studio = useMemo(glassStudio, []);
  useEffect(() => () => studio.dispose(), [studio]);
  useEffect(() => {
    const parent = gl.domElement.closest(".welcome")!;
    const targets = Array.from(parent.querySelectorAll(".orb"));
    function update() {
      const viewport = gl.domElement.getBoundingClientRect();
      group.current?.children.forEach((m, i) => {
        const r = targets[i].getBoundingClientRect();
        m.position.set(
          r.x + r.width / 2 - viewport.x - viewport.width / 2,
          viewport.height / 2 - r.y - r.height / 2 + viewport.y,
          0,
        );
        m.scale.setScalar(r.width * 0.5);
      });
      invalidate();
    }
    update();
    if (!active) return;
    const id = window.setInterval(() => {
      if (!document.hidden) update();
    }, 66);
    return () => clearInterval(id);
  }, [active, gl, size, invalidate]);
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[-3, 5, 4]} intensity={2.8} />
      <group ref={group}>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[1, 52, 36]} />
            <meshPhysicalMaterial
              color={i === 2 ? "#77b689" : "#ff995a"}
              envMap={studio}
              envMapIntensity={1.3}
              roughness={0.09}
              clearcoat={1}
              transmission={0.68}
              thickness={1.4}
              ior={1.38}
              transparent
              opacity={0.38}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}
export default function Spheres({ active }: { active: boolean }) {
  return (
    <div className="webgl" aria-hidden="true">
      <Canvas
        orthographic
        frameloop="demand"
        dpr={[1, 1.25]}
        gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
        camera={{ zoom: 1, position: [0, 0, 500], near: 1, far: 1000 }}
      >
        <Glass active={active} />
      </Canvas>
    </div>
  );
}
