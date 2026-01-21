import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useSceneStore } from '../store/sceneStore';
import { useScene } from '../contexts/SceneContext';
import NoiseLayer from '../engine/layers/NoiseLayer';
import BillboardLayer from '../engine/layers/BillboardLayer';
import PointLayer from '../engine/layers/PointLayer';
import * as THREE from 'three';

interface LayerInstance {
  index: number;
  layer: NoiseLayer | BillboardLayer | PointLayer;
  mesh: THREE.Mesh | THREE.Points | THREE.Object3D;
}

const ViewportContent = () => {
  const { scene } = useThree();
  const { setScene } = useScene();
  const { layers } = useSceneStore();
  const layerInstancesRef = useRef<Map<number, LayerInstance>>(new Map());

  // Set scene in context when component mounts
  useEffect(() => {
    setScene(scene);
    return () => setScene(null);
  }, [scene, setScene]);

  useEffect(() => {
    // Async function to handle layer creation/updates
    const updateLayers = async () => {
      // Create a set of current layer indices from store
      const currentIndices = new Set(layers.map((_layer, index: number) => index));

      // Remove layers that are no longer in the store
      const layersToRemove: number[] = [];
      layerInstancesRef.current.forEach((_, index) => {
        if (!currentIndices.has(index)) {
          layersToRemove.push(index);
        }
      });

      layersToRemove.forEach((index) => {
        const instance = layerInstancesRef.current.get(index);
        if (instance) {
          scene.remove(instance.mesh);
          instance.layer.dispose();
          layerInstancesRef.current.delete(index);
        }
      });

      // Create or update layers
      for (let index = 0; index < layers.length; index++) {
        const layerConfig = layers[index];
        const existing = layerInstancesRef.current.get(index);

        if (!existing) {
          // Create new layer based on type
          let layer: NoiseLayer | BillboardLayer | PointLayer;
          let mesh: THREE.Mesh | THREE.Points | THREE.Object3D;

          if (layerConfig.type === 'noise') {
            layer = new NoiseLayer({
              noiseType: layerConfig.noiseType,
              seed: layerConfig.seed,
              octaves: layerConfig.octaves,
              lacunarity: layerConfig.lacunarity,
              gain: layerConfig.gain,
              noiseScale: layerConfig.noiseScale,
              innerColor: layerConfig.innerColor,
              outerColor: layerConfig.outerColor,
              ditherAmt: layerConfig.ditherAmt,
              shelfAmt: layerConfig.shelfAmt,
              powerAmt: layerConfig.powerAmt,
              offset: layerConfig.offset,
              radius: layerConfig.radius,
            });
            mesh = layer.build();
          } else if (layerConfig.type === 'billboard') {
            layer = new BillboardLayer({
              numBillboards: layerConfig.numBillboards,
              minSize: layerConfig.minSize,
              maxSize: layerConfig.maxSize,
              seed: layerConfig.seed,
              nearColor: layerConfig.nearColor,
              farColor: layerConfig.farColor,
              hdrPower: layerConfig.hdrPower,
              hdrMultiplier: layerConfig.hdrMultiplier,
              radius: layerConfig.radius,
            });
            mesh = await layer.build();
          } else if (layerConfig.type === 'point') {
            layer = new PointLayer({
              numPoints: layerConfig.numPoints,
              pointSize: layerConfig.pointSize,
              seed: layerConfig.seed,
              nearColor: layerConfig.nearColor,
              farColor: layerConfig.farColor,
              hdrPower: layerConfig.hdrPower,
              hdrMultiplier: layerConfig.hdrMultiplier,
              radius: layerConfig.radius,
            });
            mesh = layer.build();
          } else {
            continue; // Unknown layer type
          }

          scene.add(mesh);
          mesh.visible = layerConfig.enabled;

          layerInstancesRef.current.set(index, {
            index,
            layer,
            mesh,
          });
        } else {
          // Update existing layer
          const layerInstance = existing.layer;

          if (layerConfig.type === 'noise' && layerInstance instanceof NoiseLayer) {
            layerInstance.update({
              noiseType: layerConfig.noiseType,
              octaves: layerConfig.octaves,
              lacunarity: layerConfig.lacunarity,
              gain: layerConfig.gain,
              noiseScale: layerConfig.noiseScale,
              innerColor: layerConfig.innerColor,
              outerColor: layerConfig.outerColor,
              ditherAmt: layerConfig.ditherAmt,
              shelfAmt: layerConfig.shelfAmt,
              powerAmt: layerConfig.powerAmt,
              offset: layerConfig.offset,
              radius: layerConfig.radius,
            });
          } else if (layerConfig.type === 'billboard' && layerInstance instanceof BillboardLayer) {
            await layerInstance.update({
              numBillboards: layerConfig.numBillboards,
              minSize: layerConfig.minSize,
              maxSize: layerConfig.maxSize,
              nearColor: layerConfig.nearColor,
              farColor: layerConfig.farColor,
              hdrPower: layerConfig.hdrPower,
              hdrMultiplier: layerConfig.hdrMultiplier,
              radius: layerConfig.radius,
            });
          } else if (layerConfig.type === 'point' && layerInstance instanceof PointLayer) {
            layerInstance.update({
              numPoints: layerConfig.numPoints,
              pointSize: layerConfig.pointSize,
              nearColor: layerConfig.nearColor,
              farColor: layerConfig.farColor,
              hdrPower: layerConfig.hdrPower,
              hdrMultiplier: layerConfig.hdrMultiplier,
              radius: layerConfig.radius,
            });
          }

          // Update visibility
          existing.mesh.visible = layerConfig.enabled;
        }
      }
    };

    updateLayers();

    // Cleanup function
    return () => {
      // Resources will be cleaned up when the component unmounts
    };
  }, [layers, scene]);

  return (
    <>
      {/* No lighting needed - we're inside a skybox viewing emissive materials */}
      <OrbitControls
        enableDamping={true}
        dampingFactor={0.05}
        rotateSpeed={0.5}
        enableZoom={true}
        enablePan={false}
        target={[0, 0, 0]}
      />
    </>
  );
};

export const Viewport = () => {
  return (
    <div className="flex-1 bg-black">
      <Canvas
        camera={{
          position: [0, 0, 0.1], // Camera very close to origin, inside the skybox
          fov: 75,
          near: 0.01,  // Very close near plane to avoid clipping
          far: 1000
        }}
        gl={{
          alpha: false,
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 1); // Black background like space
        }}
      >
        <ViewportContent />
      </Canvas>
    </div>
  );
};
