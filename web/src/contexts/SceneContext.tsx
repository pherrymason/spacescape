import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';

interface SceneContextType {
  scene: THREE.Scene | null;
  setScene: (scene: THREE.Scene | null) => void;
}

const SceneContext = createContext<SceneContextType | undefined>(undefined);

export const useScene = () => {
  const context = useContext(SceneContext);
  if (!context) {
    throw new Error('useScene must be used within a SceneProvider');
  }
  return context;
};

export const SceneProvider = ({ children, value }: {
  children: ReactNode;
  value: SceneContextType;
}) => {
  return (
    <SceneContext.Provider value={value}>
      {children}
    </SceneContext.Provider>
  );
};
