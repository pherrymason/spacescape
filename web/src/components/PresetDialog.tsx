import { scenePresets } from '../presets/scenePresets';
import type { ScenePreset } from '../presets/scenePresets';

interface PresetDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPreset: (preset: ScenePreset) => void;
}

export const PresetDialog = ({ isOpen, onClose, onSelectPreset }: PresetDialogProps) => {
  if (!isOpen) return null;

  const handleSelectPreset = (preset: ScenePreset) => {
    onSelectPreset(preset);
    onClose();
  };

  return (
    <div className="fixed top-0 left-0 right-0 bottom-0 bg-black/50 flex items-center justify-center z-50 pointer-events-auto">
      <div className="bg-gray-800 rounded-lg p-6 w-[600px] max-h-[80vh] overflow-y-auto border border-gray-700 shadow-2xl pointer-events-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-white">Load Preset</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl"
          >
            ×
          </button>
        </div>

        <p className="text-sm text-gray-400 mb-4">
          Choose a preset to quickly start with a predefined skybox configuration
        </p>

        <div className="grid grid-cols-2 gap-3">
          {scenePresets.map((preset) => (
            <button
              key={preset.id}
              onClick={() => handleSelectPreset(preset)}
              className="bg-gray-700 hover:bg-gray-600 rounded-lg p-4 text-left transition-colors border border-gray-600 hover:border-blue-500"
            >
              <h3 className="text-white font-semibold mb-1">{preset.name}</h3>
              <p className="text-xs text-gray-400 mb-2">{preset.description}</p>
              <div className="flex items-center gap-1 text-xs text-gray-500">
                <span>{preset.layers.length} layers</span>
                <span>•</span>
                <span>
                  {preset.layers.map(l => l.type).filter((v, i, a) => a.indexOf(v) === i).join(', ')}
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-gray-700">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-500"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
