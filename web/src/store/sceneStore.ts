import { create } from 'zustand';

export type LayerType = 'noise' | 'billboard' | 'point';

export interface LayerConfig {
  name: string;
  type: LayerType;
  enabled: boolean;
  seed: number;
  [key: string]: any; // Layer-specific parameters
}

export interface NoiseLayerConfig {
  noiseType?: 'fbm' | 'ridged';
  seed?: number;
  octaves?: number;
  lacunarity?: number;
  gain?: number;
  noiseScale?: number;
  innerColor?: [number, number, number];
  outerColor?: [number, number, number];
  ditherAmt?: number;
  shelfAmt?: number;
  powerAmt?: number;
  offset?: number;
  radius?: number;
}

export interface BillboardLayerConfig {
  numBillboards?: number;
  minSize?: number;
  maxSize?: number;
  seed?: number;
  nearColor?: [number, number, number];
  farColor?: [number, number, number];
  hdrPower?: number;
  hdrMultiplier?: number;
  radius?: number;
}

export interface PointLayerConfig {
  numPoints?: number;
  pointSize?: number;
  seed?: number;
  nearColor?: [number, number, number];
  farColor?: [number, number, number];
  hdrPower?: number;
  hdrMultiplier?: number;
  radius?: number;
}

interface SceneState {
  layers: LayerConfig[];
  selectedLayerIndex: number | null;

  // Actions
  addLayer: (type: LayerType) => void;
  removeLayer: (index: number) => void;
  updateLayer: (index: number, config: Partial<LayerConfig>) => void;
  selectLayer: (index: number | null) => void;
  reorderLayers: (fromIndex: number, toIndex: number) => void;
  saveScene: () => string;
  loadScene: (jsonString: string) => void;
  exportSceneFile: (filename?: string) => void;
  importSceneFile: (file: File) => Promise<void>;
  loadPreset: (layers: LayerConfig[]) => void;
  clearLayers: () => void;
}

export const useSceneStore = create<SceneState>((set) => ({
  layers: [],
  selectedLayerIndex: null,

  addLayer: (type: LayerType) => set((state) => {
    const newLayer: LayerConfig = {
      name: `${type} Layer ${state.layers.length + 1}`,
      type,
      enabled: true,
      seed: Math.floor(Math.random() * 10000),
    };

    // Add type-specific default configuration
    if (type === 'noise') {
      Object.assign(newLayer, {
        noiseType: 'fbm',
        octaves: 4,
        lacunarity: 2.0,
        gain: 0.5,
        noiseScale: 2.0,
        innerColor: [0.3, 0.5, 0.8] as [number, number, number], // Blue nebula
        outerColor: [0.1, 0.0, 0.2] as [number, number, number], // Dark purple
        ditherAmt: 0.01,
        shelfAmt: 0.0,
        powerAmt: 1.0,
        offset: 0.7,
        radius: 50.0,
      } as NoiseLayerConfig);
    } else if (type === 'billboard') {
      Object.assign(newLayer, {
        numBillboards: 1000,
        minSize: 0.2,
        maxSize: 0.5,
        nearColor: [1.0, 1.0, 1.0] as [number, number, number],
        farColor: [1.0, 1.0, 1.0] as [number, number, number],
        hdrPower: 1.0,
        hdrMultiplier: 1.0,
        radius: 100.0,
      } as BillboardLayerConfig);
    } else if (type === 'point') {
      Object.assign(newLayer, {
        numPoints: 5000,
        pointSize: 1.0,
        nearColor: [1.0, 1.0, 1.0] as [number, number, number],
        farColor: [1.0, 1.0, 1.0] as [number, number, number],
        hdrPower: 1.0,
        hdrMultiplier: 1.0,
        radius: 100.0,
      } as PointLayerConfig);
    }

    return {
      layers: [...state.layers, newLayer]
    };
  }),

  removeLayer: (index: number) => set((state) => ({
    layers: state.layers.filter((_, i) => i !== index),
    selectedLayerIndex: state.selectedLayerIndex === index ? null : state.selectedLayerIndex
  })),

  updateLayer: (index: number, config: Partial<LayerConfig>) => set((state) => ({
    layers: state.layers.map((layer, i) =>
      i === index ? { ...layer, ...config } : layer
    )
  })),

  selectLayer: (index: number | null) => set({ selectedLayerIndex: index }),

  reorderLayers: (fromIndex: number, toIndex: number) => set((state) => {
    const newLayers = [...state.layers];
    const [movedLayer] = newLayers.splice(fromIndex, 1);
    newLayers.splice(toIndex, 0, movedLayer);
    return { layers: newLayers };
  }),

  saveScene: (): string => {
    const state = useSceneStore.getState();
    const sceneData: {
      version: string;
      timestamp: string;
      layers: LayerConfig[];
    } = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      layers: state.layers,
    };
    return JSON.stringify(sceneData, null, 2);
  },

  loadScene: (jsonString: string) => {
    try {
      const sceneData = JSON.parse(jsonString);
      if (sceneData.layers && Array.isArray(sceneData.layers)) {
        set({ layers: sceneData.layers, selectedLayerIndex: null });
      } else {
        throw new Error('Invalid scene format');
      }
    } catch (error) {
      console.error('Failed to load scene:', error);
      alert('Failed to load scene file. Please check the file format.');
    }
  },

  exportSceneFile: (filename?: string) => {
    const state = useSceneStore.getState();
    const jsonString = state.saveScene();
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `spacescape-scene-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  importSceneFile: async (file: File) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const jsonString = e.target?.result as string;
          useSceneStore.getState().loadScene(jsonString);
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  },

  loadPreset: (layers: LayerConfig[]) => {
    set({ layers: [...layers], selectedLayerIndex: null });
  },

  clearLayers: () => {
    set({ layers: [], selectedLayerIndex: null });
  },
}));
