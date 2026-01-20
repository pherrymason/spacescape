import { useEffect, useRef, useCallback } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useSceneStore } from '../store/sceneStore';
import { useScene } from '../contexts/SceneContext';
import NoiseLayer from '../engine/layers/NoiseLayer';
import BillboardLayer from '../engine/layers/BillboardLayer';
import PointLayer from '../engine/layers/PointLayer';
import * as THREE from 'three';

interface LayerInstance {
  id: string; // Unique ID based on layer config
  type: string;
  layer: NoiseLayer | BillboardLayer | PointLayer;
  mesh: THREE.Mesh | THREE.Points | THREE.Object3D;
}

const ViewportContent = () => {
  const { scene } = useThree();
  const { setScene } = useScene();
  const { layers } = useSceneStore();
  const layerInstancesRef = useRef<Map<number, LayerInstance>>(new Map());
  const updateCounterRef = useRef(0);

  // Set scene in context when component mounts
  useEffect(() => {
    setScene(scene);
    return () => setScene(null);
  }, [scene, setScene]);

  useEffect(() => {
    // Increment counter to track this update cycle
    const currentUpdateId = ++updateCounterRef.current;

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

      // Process each layer
      for (let index = 0; index < layers.length; index++) {
        // Check if this update cycle is still current
        if (updateCounterRef.current !== currentUpdateId) {
          console.log(`[Viewport] Update ${currentUpdateId} aborted - newer update exists`);
          return; // Abort if a newer update has started
        }

        const layerConfig = layers[index];
        const existing = layerInstancesRef.current.get(index);

        console.log(`[Viewport] Processing layer ${index}: type=${layerConfig.type}, existing=${existing?.type || 'none'}, enabled=${layerConfig.enabled}`);

        // Check if the existing layer type matches the config type
        if (existing && existing.type !== layerConfig.type) {
          // Type changed - remove old layer and create new one
          scene.remove(existing.mesh);
          existing.layer.dispose();
          layerInstancesRef.current.delete(index);
        }

        const current = layerInstancesRef.current.get(index);

        if (!current) {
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

            // Check again after async operation
            if (updateCounterRef.current !== currentUpdateId) {
              layer.dispose();
              return;
            }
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
            continue;
          }

          scene.add(mesh);
          mesh.visible = layerConfig.enabled;

          layerInstancesRef.current.set(index, {
            id: `${layerConfig.type}-${index}`,
            type: layerConfig.type,
            layer,
            mesh,
          });
        } else {
          // Update existing layer - only if types match
          const layerInstance = current.layer;

          if (layerConfig.type === 'noise' && layerInstance instanceof NoiseLayer) {
            const oldMesh = current.mesh;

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

            const newMesh = layerInstance.getMesh();
            if (newMesh !== oldMesh) {
              scene.remove(oldMesh);
              scene.add(newMesh);
              current.mesh = newMesh;
            }
            current.mesh.visible = layerConfig.enabled;

          } else if (layerConfig.type === 'billboard' && layerInstance instanceof BillboardLayer) {
            console.log(`[Viewport] Updating billboard layer ${index}`);
            const oldMesh = current.mesh;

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

            // Check again after async operation
            if (updateCounterRef.current !== currentUpdateId) {
              return;
            }

            const newMesh = await layerInstance.getMesh();

            if (updateCounterRef.current !== currentUpdateId) {
              return;
            }

            if (newMesh !== oldMesh) {
              scene.remove(oldMesh);
              scene.add(newMesh);
              current.mesh = newMesh;
            }
            current.mesh.visible = layerConfig.enabled;

          } else if (layerConfig.type === 'point' && layerInstance instanceof PointLayer) {
            console.log(`[Viewport] Updating point layer ${index}`);
            const oldMesh = current.mesh;

            layerInstance.update({
              numPoints: layerConfig.numPoints,
              pointSize: layerConfig.pointSize,
              nearColor: layerConfig.nearColor,
              farColor: layerConfig.farColor,
              hdrPower: layerConfig.hdrPower,
              hdrMultiplier: layerConfig.hdrMultiplier,
              radius: layerConfig.radius,
            });

            const newMesh = layerInstance.getMesh();
            if (newMesh !== oldMesh) {
              scene.remove(oldMesh);
              scene.add(newMesh);
              current.mesh = newMesh;
            }
            current.mesh.visible = layerConfig.enabled;
          }
        }
      }
    };

    updateLayers();
  }, [layers, scene]);

  return (
    <>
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
          position: [0, 0, 0.1],
          fov: 75,
          near: 0.01,
          far: 1000
        }}
        gl={{
          alpha: false,
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 1);
        }}
      >
        <ViewportContent />
      </Canvas>
    </div>
  );
};
