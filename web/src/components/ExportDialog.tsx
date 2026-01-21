import { useState } from 'react';
import type { ExportOrientation } from '../engine/CubicRenderer';

export type ExportFormat = 'zip' | 'cross';

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (options: {
    size: number;
    orientation: ExportOrientation;
    filename: string;
    format: ExportFormat;
  }) => void;
}

const orientationDescriptions: Record<ExportOrientation, string> = {
  ogre: 'Standard OpenGL/DirectX cubemap format. Right-handed coordinate system with +Y pointing up. Face order: +X (right), -X (left), +Y (up), -Y (down), +Z (front), -Z (back). Compatible with Ogre3D, Three.js, WebGL, and most modern engines.',
  unity: 'Unity\'s left-handed coordinate system with +Y up and +Z forward. Faces may need vertical/horizontal flipping depending on import settings. Face order matches Unity\'s Cubemap inspector layout. Use for Unity 3D projects.',
  unreal: 'Unreal Engine uses a left-handed Z-up coordinate system. Faces are oriented to match Unreal\'s world space where +Z is up and +X is forward. Compatible with Unreal Engine 4 and 5 cubemap textures.',
  source: 'Source Engine (Valve) uses a left-handed Y-up coordinate system with specific face rotations. Used in games like Half-Life, Portal, Team Fortress, CS:GO. Faces oriented for Source\'s skybox entity format.',
};

export const ExportDialog = ({ isOpen, onClose, onExport }: ExportDialogProps) => {
  const [size, setSize] = useState(1024);
  const [orientation, setOrientation] = useState<ExportOrientation>('ogre');
  const [filename, setFilename] = useState('skybox');
  const [format, setFormat] = useState<ExportFormat>('zip');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 6, face: '' });

  console.log('ExportDialog render, isOpen:', isOpen);

  if (!isOpen) {
    return null;
  }

  const handleExport = async () => {
    console.log('ExportDialog: handleExport called with:', { size, orientation, filename, format });
    setIsExporting(true);
    try {
      console.log('ExportDialog: Calling onExport callback...');
      await onExport({ size, orientation, filename, format });
      console.log('ExportDialog: onExport callback completed');
    } catch (error) {
      console.error('ExportDialog: Error in onExport callback:', error);
    } finally {
      setIsExporting(false);
      setProgress({ current: 0, total: 6, face: '' });
    }
  };

  return (
    <div className="fixed top-0 left-0 right-0 bottom-0 bg-black/50 flex items-center justify-center z-50 pointer-events-auto">
      <div className="bg-gray-800 rounded-lg p-6 w-96 border border-gray-700 shadow-2xl pointer-events-auto">
        <h2 className="text-xl font-bold text-white mb-4">Export Skybox</h2>

        {!isExporting ? (
          <>
            {/* Export Format */}
            <div className="mb-4">
              <label className="block text-sm text-gray-300 mb-2">
                Export Format
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
              >
                <option value="zip">ZIP (6 separate files)</option>
                <option value="cross">Cross Layout (single image)</option>
              </select>
              <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                {format === 'zip'
                  ? 'Downloads a ZIP file containing 6 PNG images, one for each cube face. Standard format for most engines.'
                  : 'Downloads a single PNG image with all 6 faces arranged in a cross pattern. Ideal for Raylib, Unity (legacy), and other engines that support cross-layout cubemaps.'}
              </p>
            </div>

            {/* Resolution */}
            <div className="mb-4">
              <label className="block text-sm text-gray-300 mb-2">
                Resolution {format === 'cross' ? '(per face)' : '(per face)'}
              </label>
              <select
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
              >
                <option value={512}>512x512{format === 'cross' ? ' (final: 2048x1536)' : ''}</option>
                <option value={1024}>1024x1024{format === 'cross' ? ' (final: 4096x3072)' : ''}</option>
                <option value={2048}>2048x2048{format === 'cross' ? ' (final: 8192x6144)' : ''}</option>
                <option value={4096}>4096x4096{format === 'cross' ? ' (final: 16384x12288)' : ''}</option>
              </select>
            </div>

            {/* Orientation */}
            <div className="mb-4">
              <label className="block text-sm text-gray-300 mb-2">
                Engine Orientation
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as ExportOrientation)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
              >
                <option value="ogre">Ogre / Standard</option>
                <option value="unity">Unity</option>
                <option value="unreal">Unreal Engine</option>
                <option value="source">Source Engine</option>
              </select>
              <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                {orientationDescriptions[orientation]}
              </p>
            </div>

            {/* Filename */}
            <div className="mb-4">
              <label className="block text-sm text-gray-300 mb-2">
                Filename Prefix
              </label>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                placeholder="skybox"
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white"
              />
              <p className="text-xs text-gray-400 mt-1">
                {format === 'zip'
                  ? `ZIP file: ${filename}.zip (contains ${filename}_px.png, ${filename}_nx.png, etc.)`
                  : `PNG file: ${filename}_cross.png (${size * 4}x${size * 3} pixels)`}
              </p>
            </div>

            {/* Format Info */}
            <div className="mb-6 p-3 bg-gray-700 rounded text-xs text-gray-300">
              <p className="font-semibold mb-1">
                {format === 'zip' ? 'ZIP Format:' : 'Cross Layout:'}
              </p>
              <ul className="list-disc list-inside space-y-0.5">
                {format === 'zip' ? (
                  <>
                    <li>Single ZIP file containing 6 PNG images</li>
                    <li>Faces: px (right), nx (left), py (up), ny (down), pz (front), nz (back)</li>
                    <li>Ready to use in game engines and 3D applications</li>
                  </>
                ) : (
                  <>
                    <li>Single PNG image with 4x3 cross layout</li>
                    <li>Layout: horizontal faces in center row, vertical faces in columns</li>
                    <li>Compatible with Raylib, Unity (legacy), and cross-layout loaders</li>
                  </>
                )}
              </ul>
            </div>

            {/* Buttons */}
            <div className="flex gap-2">
              <button
                onClick={handleExport}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium"
              >
                Export PNG
              </button>
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-500"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Progress */}
            <div className="mb-4">
              <div className="flex justify-between text-sm text-gray-300 mb-2">
                <span>Exporting...</span>
                <span>{progress.current} / {progress.total}</span>
              </div>
              <div className="w-full bg-gray-700 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all"
                  style={{ width: `${(progress.current / progress.total) * 100}%` }}
                />
              </div>
              {progress.face && (
                <p className="text-xs text-gray-400 mt-2">
                  Rendering face: {progress.face}
                </p>
              )}
            </div>

            <p className="text-sm text-gray-400 text-center">
              Please wait while we export your skybox...
            </p>
          </>
        )}
      </div>
    </div>
  );
};
