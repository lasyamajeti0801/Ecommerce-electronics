import { Component, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import { Rotate3d } from 'lucide-react';

class ViewerErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function HardwareModel({ categorySlug, accentColor = '#8B5CF6' }) {
  const isPhone = categorySlug === 'smartphones';
  const isWatch = categorySlug === 'smartwatches';
  const isHeadphone = categorySlug === 'headphones';

  if (isPhone) {
    return (
      <group>
        <RoundedBox args={[1.55, 3.1, 0.22]} radius={0.14} smoothness={4}>
          <meshStandardMaterial color="#181826" metalness={0.9} roughness={0.22} />
        </RoundedBox>
        <RoundedBox args={[1.42, 2.94, 0.23]} radius={0.1} smoothness={4} position={[0, 0, 0.01]}>
          <meshStandardMaterial color="#090910" emissive={accentColor} emissiveIntensity={0.25} metalness={0.4} roughness={0.15} />
        </RoundedBox>
        <mesh position={[-0.36, 1.0, -0.14]}>
          <cylinderGeometry args={[0.16, 0.16, 0.08, 24]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.95} roughness={0.15} />
        </mesh>
      </group>
    );
  }

  if (isWatch) {
    return (
      <group>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.15, 1.15, 0.42, 48]} />
          <meshStandardMaterial color="#1F2233" metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.22]}>
          <cylinderGeometry args={[0.96, 0.96, 0.04, 48]} />
          <meshStandardMaterial color="#0A0B14" emissive={accentColor} emissiveIntensity={0.4} />
        </mesh>
        <RoundedBox args={[0.85, 3.3, 0.18]} radius={0.08} smoothness={4} position={[0, 0, -0.04]}>
          <meshStandardMaterial color="#272A3D" metalness={0.3} roughness={0.65} />
        </RoundedBox>
      </group>
    );
  }

  if (isHeadphone) {
    return (
      <group>
        <mesh position={[0, 0.35, 0]}>
          <torusGeometry args={[1.25, 0.12, 18, 64, Math.PI]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.2} />
        </mesh>
        {[-1.25, 1.25].map((x) => (
          <mesh key={x} position={[x, -0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.55, 0.55, 0.42, 32]} />
            <meshStandardMaterial color="#181826" emissive={accentColor} emissiveIntensity={0.22} metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group>
      <RoundedBox args={[3.1, 0.14, 2.1]} radius={0.05} smoothness={4} position={[0, -0.65, 0.2]}>
        <meshStandardMaterial color="#94A3B8" metalness={0.92} roughness={0.2} />
      </RoundedBox>
      <RoundedBox args={[3.05, 1.95, 0.08]} radius={0.04} smoothness={4} position={[0, 0.32, -0.82]} rotation={[-0.18, 0, 0]}>
        <meshStandardMaterial color="#141422" emissive={accentColor} emissiveIntensity={0.35} metalness={0.85} roughness={0.2} />
      </RoundedBox>
    </group>
  );
}

export function ProductViewer360({ categorySlug, accentColor = '#8B5CF6', fallbackImage, productName }) {
  const fallback = (
    <div className="w-full h-full flex items-center justify-center bg-obsidian-950">
      {fallbackImage ? (
        <img src={fallbackImage} alt={productName} className="w-full h-full object-cover" />
      ) : (
        <span className="text-xs text-silver-400">360° preview unavailable</span>
      )}
    </div>
  );

  return (
    <ViewerErrorBoundary fallback={fallback}>
      <div className="w-full h-full relative bg-obsidian-950">
        <Canvas camera={{ position: [0, 0.6, 4.8], fov: 42 }} dpr={[1, 1.5]}>
          <ambientLight intensity={0.65} />
          <directionalLight position={[5, 6, 5]} intensity={1.8} color="#F8FAFC" />
          <pointLight position={[-4, -2, 3]} intensity={2.2} color={accentColor} />
          <Suspense fallback={null}>
            <HardwareModel categorySlug={categorySlug} accentColor={accentColor} />
          </Suspense>
          <OrbitControls enableZoom={true} autoRotate autoRotateSpeed={1.8} />
        </Canvas>
        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-obsidian-900/85 border border-white/10 text-[11px] text-silver-300 flex items-center gap-1.5 pointer-events-none">
          <Rotate3d className="w-3.5 h-3.5 text-purple-glow" /> Drag to rotate 360° • Scroll to zoom
        </div>
      </div>
    </ViewerErrorBoundary>
  );
}
