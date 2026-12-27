import { Component, Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, MeshDistortMaterial, Sparkles } from '@react-three/drei';

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function QuantumCore() {
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);

  useFrame((state, delta) => {
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * 0.35;
      ring1Ref.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5) * 0.3 + 0.9;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y -= delta * 0.45;
      ring2Ref.current.rotation.x = Math.cos(state.clock.elapsedTime * 0.4) * 0.4 - 0.6;
    }
  });

  return (
    <group>
      <Float speed={2} rotationIntensity={0.4} floatIntensity={0.8}>
        {/* Obsidian metallic core */}
        <mesh>
          <icosahedronGeometry args={[1.35, 3]} />
          <MeshDistortMaterial
            color="#11111B"
            emissive="#4C1D95"
            emissiveIntensity={0.55}
            metalness={0.92}
            roughness={0.18}
            distort={0.18}
            speed={1.8}
          />
        </mesh>

        {/* Silver-purple precision orbit rings */}
        <mesh ref={ring1Ref}>
          <torusGeometry args={[2.05, 0.03, 16, 100]} />
          <meshStandardMaterial color="#C084FC" emissive="#8B5CF6" emissiveIntensity={1.2} metalness={0.85} roughness={0.2} />
        </mesh>

        <mesh ref={ring2Ref}>
          <torusGeometry args={[2.4, 0.02, 16, 100]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.95} roughness={0.15} />
        </mesh>
      </Float>

      <Sparkles count={45} scale={5.5} size={2.2} speed={0.4} color="#A855F7" />
    </group>
  );
}

const StaticFallback = (
  <div className="w-full h-full flex items-center justify-center">
    <div className="w-56 h-56 rounded-full bg-gradient-to-br from-purple-electric/30 via-obsidian-800 to-silver-400/20 border border-purple-electric/40 shadow-purple-glow animate-pulse" />
  </div>
);

export function HeroScene3D() {
  return (
    <WebGLErrorBoundary fallback={StaticFallback}>
      <div className="w-full h-[340px] sm:h-[420px] lg:h-[480px] relative">
        <Canvas camera={{ position: [0, 0, 6.2], fov: 42 }} dpr={[1, 1.5]}>
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 5, 5]} intensity={1.8} color="#F8FAFC" />
          <pointLight position={[-4, -3, 3]} intensity={2.5} color="#8B5CF6" />
          <pointLight position={[3, 4, -2]} intensity={1.5} color="#C084FC" />
          <Suspense fallback={null}>
            <QuantumCore />
          </Suspense>
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
