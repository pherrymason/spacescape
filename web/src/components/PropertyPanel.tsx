import { useState, useRef } from 'react';
import { useSceneStore } from '../store/sceneStore';
import type { LayerConfig } from '../store/sceneStore';
import { useScene } from '../contexts/SceneContext';
import { ExportDialog } from './ExportDialog';
import type { ExportFormat } from './ExportDialog';
import { PresetDialog } from './PresetDialog';
import type { ScenePreset } from '../presets/scenePresets';
import { CubicRenderer } from '../engine/CubicRenderer';
import type { ExportOrientation } from '../engine/CubicRenderer';

// Helper to convert [r,g,b] (0-1) to hex color
const rgbToHex = (rgb: [number, number, number]): string => {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
};

// Helper to convert hex color to [r,g,b] (0-1)
const hexToRgb = (hex: string): [number, number, number] => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [0, 0, 0];
  return [
    parseInt(result[1], 16) / 255,
    parseInt(result[2], 16) / 255,
    parseInt(result[3], 16) / 255,
  ];
};

// Control Components
const Slider = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
  tooltip
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  tooltip?: string;
}) => (
  <div className="mb-3">
    <div className="flex justify-between text-xs text-gray-300 mb-1">
      <label title={tooltip}>{label}</label>
      <span className="text-gray-400">{value.toFixed(step < 1 ? 2 : 0)}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
      title={tooltip}
    />
  </div>
);

const ColorPicker = ({
  label,
  value,
  onChange,
  tooltip
}: {
  label: string;
  value: [number, number, number];
  onChange: (value: [number, number, number]) => void;
  tooltip?: string;
}) => (
  <div className="mb-3">
    <label className="block text-xs text-gray-300 mb-1" title={tooltip}>{label}</label>
    <div className="flex gap-2 items-center">
      <input
        type="color"
        value={rgbToHex(value)}
        onChange={(e) => onChange(hexToRgb(e.target.value))}
        className="w-12 h-8 rounded cursor-pointer bg-gray-700 border border-gray-600"
        title={tooltip}
      />
      <span className="text-xs text-gray-400 font-mono">
        RGB({Math.round(value[0] * 255)}, {Math.round(value[1] * 255)}, {Math.round(value[2] * 255)})
      </span>
    </div>
  </div>
);

const NumberInput = ({
  label,
  value,
  onChange,
  tooltip
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  tooltip?: string;
}) => (
  <div className="mb-3">
    <label className="block text-xs text-gray-300 mb-1" title={tooltip}>{label}</label>
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      className="w-full px-2 py-1 text-sm bg-gray-700 border border-gray-600 rounded text-white"
      title={tooltip}
    />
  </div>
);

const Select = ({
  label,
  value,
  options,
  onChange,
  tooltip
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  tooltip?: string;
}) => (
  <div className="mb-3">
    <label className="block text-xs text-gray-300 mb-1" title={tooltip}>{label}</label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-2 py-1 text-sm bg-gray-700 border border-gray-600 rounded text-white"
      title={tooltip}
    >
      {options.map(opt => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  </div>
);

// Layer-specific controls
const NoiseLayerControls = ({ layer, index, updateLayer }: {
  layer: LayerConfig;
  index: number;
  updateLayer: (index: number, config: Partial<LayerConfig>) => void;
}) => (
  <>
    <Select
      label="Noise Type"
      value={layer.noiseType || 'fbm'}
      options={[
        { label: 'FBM (Fractal Brownian Motion)', value: 'fbm' },
        { label: 'Ridged', value: 'ridged' }
      ]}
      tooltip="Noise algorithm: FBM creates smooth flowing clouds, Ridged creates sharp mountain-like features"
      onChange={(value) => updateLayer(index, { noiseType: value as 'fbm' | 'ridged' })}
    />

    <Slider
      label="Octaves"
      value={layer.octaves || 4}
      min={1}
      max={8}
      step={1}
      tooltip="Number of noise layers (iterations). Higher values add more detail but reduce performance"
      onChange={(value) => updateLayer(index, { octaves: value })}
    />

    <Slider
      label="Lacunarity"
      value={layer.lacunarity || 2.0}
      min={1.0}
      max={4.0}
      step={0.1}
      tooltip="Frequency multiplier between octaves. Higher values create more varied detail"
      onChange={(value) => updateLayer(index, { lacunarity: value })}
    />

    <Slider
      label="Gain"
      value={layer.gain || 0.5}
      min={0.0}
      max={1.0}
      step={0.01}
      tooltip="Amplitude persistence between octaves. Controls how much each layer contributes"
      onChange={(value) => updateLayer(index, { gain: value })}
    />

    <Slider
      label="Noise Scale"
      value={layer.noiseScale || 2.0}
      min={0.1}
      max={10.0}
      step={0.1}
      tooltip="Initial noise frequency/scale. Higher values create smaller, more frequent features"
      onChange={(value) => updateLayer(index, { noiseScale: value })}
    />

    <ColorPicker
      label="Inner Color"
      value={layer.innerColor || [0.3, 0.5, 0.8]}
      tooltip="Color for bright/high noise areas"
      onChange={(value) => updateLayer(index, { innerColor: value })}
    />

    <ColorPicker
      label="Outer Color"
      value={layer.outerColor || [0.1, 0.0, 0.2]}
      tooltip="Color for dark/low noise areas"
      onChange={(value) => updateLayer(index, { outerColor: value })}
    />

    <Slider
      label="Dither Amount"
      value={layer.ditherAmt || 0.01}
      min={0.0}
      max={0.1}
      step={0.001}
      tooltip="Random noise to reduce banding artifacts (visible color bands)"
      onChange={(value) => updateLayer(index, { ditherAmt: value })}
    />

    <Slider
      label="Shelf Amount"
      value={layer.shelfAmt || 0.0}
      min={0.0}
      max={1.0}
      step={0.01}
      tooltip="Threshold that removes details below a cutoff point"
      onChange={(value) => updateLayer(index, { shelfAmt: value })}
    />

    <Slider
      label="Power"
      value={layer.powerAmt || 1.0}
      min={0.1}
      max={5.0}
      step={0.1}
      tooltip="Contrast adjustment. Higher values increase contrast between light and dark areas"
      onChange={(value) => updateLayer(index, { powerAmt: value })}
    />

    {layer.noiseType === 'ridged' && (
      <Slider
        label="Offset"
        value={layer.offset || 0.7}
        min={0.0}
        max={2.0}
        step={0.1}
        tooltip="Controls the ridge pattern in ridged noise. Affects where peaks are created"
        onChange={(value) => updateLayer(index, { offset: value })}
      />
    )}

    <Slider
      label="Radius"
      value={layer.radius || 50.0}
      min={10.0}
      max={200.0}
      step={1.0}
      tooltip="Sphere radius. Affects the scale of the geometry"
      onChange={(value) => updateLayer(index, { radius: value })}
    />
  </>
);

const BillboardLayerControls = ({ layer, index, updateLayer }: {
  layer: LayerConfig;
  index: number;
  updateLayer: (index: number, config: Partial<LayerConfig>) => void;
}) => (
  <>
    <NumberInput
      label="Number of Billboards"
      value={layer.numBillboards || 1000}
      tooltip="Number of billboard sprites to generate. More billboards = more detail but slower performance"
      onChange={(value) => updateLayer(index, { numBillboards: value })}
    />

    <Slider
      label="Min Size"
      value={layer.minSize || 0.2}
      min={0.1}
      max={2.0}
      step={0.1}
      tooltip="Minimum size of billboards in the layer"
      onChange={(value) => updateLayer(index, { minSize: value })}
    />

    <Slider
      label="Max Size"
      value={layer.maxSize || 0.5}
      min={0.1}
      max={2.0}
      step={0.1}
      tooltip="Maximum size of billboards. Larger values create bigger visual elements"
      onChange={(value) => updateLayer(index, { maxSize: value })}
    />

    <ColorPicker
      label="Near Color"
      value={layer.nearColor || [1.0, 1.0, 1.0]}
      tooltip="Color of billboards closer to the camera"
      onChange={(value) => updateLayer(index, { nearColor: value })}
    />

    <ColorPicker
      label="Far Color"
      value={layer.farColor || [1.0, 1.0, 1.0]}
      tooltip="Color of billboards farther from the camera"
      onChange={(value) => updateLayer(index, { farColor: value })}
    />

    <Slider
      label="HDR Power"
      value={layer.hdrPower || 1.0}
      min={0.1}
      max={5.0}
      step={0.1}
      tooltip="Exponent for color distribution. Higher values concentrate colors more"
      onChange={(value) => updateLayer(index, { hdrPower: value })}
    />

    <Slider
      label="HDR Multiplier"
      value={layer.hdrMultiplier || 1.0}
      min={0.1}
      max={5.0}
      step={0.1}
      tooltip="Brightness multiplier. Higher values make billboards brighter and more visible"
      onChange={(value) => updateLayer(index, { hdrMultiplier: value })}
    />

    <Slider
      label="Radius"
      value={layer.radius || 100.0}
      min={10.0}
      max={200.0}
      step={1.0}
      tooltip="Sphere radius. Affects the scale of the geometry"
      onChange={(value) => updateLayer(index, { radius: value })}
    />
  </>
);

const PointLayerControls = ({ layer, index, updateLayer }: {
  layer: LayerConfig;
  index: number;
  updateLayer: (index: number, config: Partial<LayerConfig>) => void;
}) => (
  <>
    <NumberInput
      label="Number of Points"
      value={layer.numPoints || 5000}
      tooltip="Number of point particles. More points = denser distribution but slower performance"
      onChange={(value) => updateLayer(index, { numPoints: value })}
    />

    <Slider
      label="Point Size"
      value={layer.pointSize || 1.0}
      min={0.5}
      max={5.0}
      step={0.1}
      tooltip="Size of each point in pixels. Larger values create bigger, more visible points"
      onChange={(value) => updateLayer(index, { pointSize: value })}
    />

    <ColorPicker
      label="Near Color"
      value={layer.nearColor || [1.0, 1.0, 1.0]}
      tooltip="Color of points closer to the camera"
      onChange={(value) => updateLayer(index, { nearColor: value })}
    />

    <ColorPicker
      label="Far Color"
      value={layer.farColor || [1.0, 1.0, 1.0]}
      tooltip="Color of points farther from the camera"
      onChange={(value) => updateLayer(index, { farColor: value })}
    />

    <Slider
      label="HDR Power"
      value={layer.hdrPower || 1.0}
      min={0.1}
      max={5.0}
      step={0.1}
      tooltip="Exponent for color distribution. Higher values concentrate colors more"
      onChange={(value) => updateLayer(index, { hdrPower: value })}
    />

    <Slider
      label="HDR Multiplier"
      value={layer.hdrMultiplier || 1.0}
      min={0.1}
      max={5.0}
      step={0.1}
      tooltip="Brightness multiplier. Higher values make points brighter and more visible"
      onChange={(value) => updateLayer(index, { hdrMultiplier: value })}
    />

    <Slider
      label="Radius"
      value={layer.radius || 100.0}
      min={10.0}
      max={200.0}
      step={1.0}
      tooltip="Sphere radius. Affects the scale of the geometry"
      onChange={(value) => updateLayer(index, { radius: value })}
    />
  </>
);

// Main component
export const PropertyPanel = () => {
  const { scene } = useScene();
  const {
    layers,
    addLayer,
    removeLayer,
    updateLayer,
    reorderLayers,
    exportSceneFile,
    importSceneFile,
    loadPreset,
    clearLayers
  } = useSceneStore();
  const [expandedLayers, setExpandedLayers] = useState<Set<number>>(new Set([0]));
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isPresetDialogOpen, setIsPresetDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleExpanded = (index: number) => {
    const newExpanded = new Set(expandedLayers);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedLayers(newExpanded);
  };

  const moveLayer = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index > 0) {
      reorderLayers(index, index - 1);
    } else if (direction === 'down' && index < layers.length - 1) {
      reorderLayers(index, index + 1);
    }
  };

  const handleSave = () => {
    exportSceneFile();
  };

  const handleLoad = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        await importSceneFile(file);
      } catch (error) {
        console.error('Failed to import scene:', error);
      }
    }
    // Reset input so the same file can be loaded again
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleExport = async (options: {
    size: number;
    orientation: ExportOrientation;
    filename: string;
    format: ExportFormat;
  }) => {
    console.log('Export started with options:', options);

    if (!scene) {
      console.error('Export failed: Scene is null');
      alert('Scene not available for export');
      return;
    }

    console.log('Scene available, creating renderer...');
    const renderer = new CubicRenderer();

    try {
      console.log('Starting export process...');

      if (options.format === 'zip') {
        await renderer.exportAsZip(scene, {
          size: options.size,
          orientation: options.orientation,
          onProgress: (face, faceName) => {
            console.log(`Rendering face ${face}/6: ${faceName}`);
          },
        }, options.filename);
        console.log('Export completed successfully');
        alert('Skybox exported successfully! A ZIP file with 6 images has been downloaded.');
      } else {
        await renderer.exportAsCross(scene, {
          size: options.size,
          orientation: options.orientation,
          onProgress: (face, faceName) => {
            console.log(`Rendering face ${face}/6: ${faceName}`);
          },
        }, options.filename);
        console.log('Export completed successfully');
        alert('Skybox exported successfully! A cross-layout PNG has been downloaded.');
      }
    } catch (error) {
      console.error('Export failed:', error);
      alert(`Failed to export skybox: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      console.log('Cleaning up renderer...');
      renderer.dispose();
      setIsExportDialogOpen(false);
    }
  };

  const handleSelectPreset = (preset: ScenePreset) => {
    if (layers.length > 0) {
      if (!confirm('This will replace all current layers. Continue?')) {
        return;
      }
    }
    loadPreset(preset.layers);
  };

  const handleClearAll = () => {
    if (layers.length === 0) return;
    if (confirm('Are you sure you want to remove all layers?')) {
      clearLayers();
    }
  };

  return (
    <>
      <div className="w-80 h-full bg-gray-900 border-l border-gray-700 overflow-y-auto">
        <div className="p-4">
          <h2 className="text-lg font-bold mb-4 text-white">Layers</h2>

        {/* File Operations */}
        <div className="mb-3 flex gap-2">
          <button
            onClick={handleSave}
            className="flex-1 px-3 py-1.5 bg-gray-700 text-white rounded hover:bg-gray-600 text-xs"
            title="Save scene as JSON"
          >
            💾 Save
          </button>
          <button
            onClick={handleLoad}
            className="flex-1 px-3 py-1.5 bg-gray-700 text-white rounded hover:bg-gray-600 text-xs"
            title="Load scene from JSON"
          >
            📂 Load
          </button>
          <button
            onClick={() => {
              console.log('Export button clicked');
              setIsExportDialogOpen(true);
            }}
            className="flex-1 px-3 py-1.5 bg-green-700 text-white rounded hover:bg-green-600 text-xs"
            title="Export skybox as PNG"
          >
            📤 Export
          </button>
        </div>

        {/* Preset & Clear */}
        <div className="mb-3 flex gap-2">
          <button
            onClick={() => setIsPresetDialogOpen(true)}
            className="flex-1 px-3 py-1.5 bg-purple-700 text-white rounded hover:bg-purple-600 text-xs"
            title="Load preset scene"
          >
            🎨 Presets
          </button>
          <button
            onClick={handleClearAll}
            className="flex-1 px-3 py-1.5 bg-red-700 text-white rounded hover:bg-red-600 text-xs"
            title="Remove all layers"
            disabled={layers.length === 0}
          >
            🗑️ Clear All
          </button>
        </div>

        {/* Hidden file input for loading */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Add Layer Buttons */}
        <div className="mb-4 flex gap-2">
          <button
            onClick={() => addLayer('noise')}
            className="px-3 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
          >
            + Noise
          </button>
          <button
            onClick={() => addLayer('billboard')}
            className="px-3 py-1.5 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
          >
            + Billboard
          </button>
          <button
            onClick={() => addLayer('point')}
            className="px-3 py-1.5 bg-purple-600 text-white rounded hover:bg-purple-700 text-sm"
          >
            + Point
          </button>
        </div>

        {layers.length === 0 && (
          <p className="text-gray-400 text-sm">No layers yet. Add a layer to get started.</p>
        )}

        {layers.map((layer: LayerConfig, index: number) => (
          <div key={index} className="mb-3 bg-gray-800 rounded border border-gray-700">
            {/* Layer Header */}
            <div className="p-3">
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2 flex-1">
                  <button
                    onClick={() => toggleExpanded(index)}
                    className="text-gray-400 hover:text-white transition-colors"
                  >
                    {expandedLayers.has(index) ? '▼' : '▶'}
                  </button>
                  <input
                    type="text"
                    value={layer.name}
                    onChange={(e) => updateLayer(index, { name: e.target.value })}
                    className="flex-1 bg-transparent text-white font-medium text-sm border-none outline-none"
                  />
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => moveLayer(index, 'up')}
                    disabled={index === 0}
                    className="px-2 py-0.5 text-xs text-gray-400 hover:text-white disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => moveLayer(index, 'down')}
                    disabled={index === layers.length - 1}
                    className="px-2 py-0.5 text-xs text-gray-400 hover:text-white disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => removeLayer(index)}
                    className="px-2 py-0.5 text-xs text-red-400 hover:text-red-300"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400">
                  {layer.type.charAt(0).toUpperCase() + layer.type.slice(1)} • Seed: {layer.seed}
                </span>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={layer.enabled}
                    onChange={(e) => updateLayer(index, { enabled: e.target.checked })}
                    className="mr-1.5"
                  />
                  <span className="text-xs text-gray-300">Visible</span>
                </label>
              </div>
            </div>

            {/* Layer Controls (collapsible) */}
            {expandedLayers.has(index) && (
              <div className="px-3 pb-3 border-t border-gray-700 pt-3">
                {layer.type === 'noise' && (
                  <NoiseLayerControls layer={layer} index={index} updateLayer={updateLayer} />
                )}
                {layer.type === 'billboard' && (
                  <BillboardLayerControls layer={layer} index={index} updateLayer={updateLayer} />
                )}
                {layer.type === 'point' && (
                  <PointLayerControls layer={layer} index={index} updateLayer={updateLayer} />
                )}
              </div>
            )}
          </div>
        ))}
        </div>
      </div>

      {/* Export Dialog */}
      <ExportDialog
        isOpen={isExportDialogOpen}
        onClose={() => setIsExportDialogOpen(false)}
        onExport={handleExport}
      />

      {/* Preset Dialog */}
      <PresetDialog
        isOpen={isPresetDialogOpen}
        onClose={() => setIsPresetDialogOpen(false)}
        onSelectPreset={handleSelectPreset}
      />
    </>
  );
};
