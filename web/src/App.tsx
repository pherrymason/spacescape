import { useState } from 'react';
import { MenuBar } from './components/MenuBar';
import { Viewport } from './components/Viewport';
import { PropertyPanel } from './components/PropertyPanel';
import { SceneProvider } from './contexts/SceneContext';
import * as THREE from 'three';

function App() {
  const [scene, setScene] = useState<THREE.Scene | null>(null);

  return (
    <SceneProvider value={{ scene, setScene }}>
      <div className="h-screen flex flex-col bg-gray-900">
        <MenuBar />
        <div className="flex-1 flex overflow-hidden">
          <Viewport />
          <PropertyPanel />
        </div>
      </div>
    </SceneProvider>
  );
}

export default App
