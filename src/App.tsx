import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { simEngine } from './store/simulationStore';
import { useSimStore } from './store/simulationStore';
import { initAudio } from './utils/audio';
import type { ToolType } from './types';
import { Scene } from './components/three/Scene';
import { TopBar } from './components/HUD/TopBar';
import { ToolPalette } from './components/HUD/ToolPalette';
import { TimeControls } from './components/HUD/TimeControls';
import { InfoSidebar } from './components/HUD/InfoSidebar';
import { Notifications } from './components/HUD/Notifications';
import { MissionPanel } from './components/HUD/MissionPanel';
import { HelpModal } from './components/HelpModal';
import { VirtualJoystick } from './components/VirtualJoystick';

function isUnlocked(type: ToolType): boolean {
  return simEngine.tools.find((x) => x.type === type)?.unlocked ?? false;
}

function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useSimStore.getState();
      const missionOver = simEngine.mission.status !== 'ACTIVE';

      if (st.helpOpen) {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'h') {
          st.setHelpOpen(false);
        }
        return;
      }

      if (missionOver) {
        if (e.key.toLowerCase() === 'r' || e.key === 'Enter') {
          st.reset();
        }
        return;
      }

      switch (e.key) {
        case '1':
          st.setActiveTool('FRAGMENT_COLLECTOR');
          break;
        case '2':
          if (isUnlocked('ROBOTIC_ARM')) st.setActiveTool('ROBOTIC_ARM');
          break;
        case '3':
          if (isUnlocked('MAGNETIC_SWEEP')) st.setActiveTool('MAGNETIC_SWEEP');
          break;
        case '4':
          if (isUnlocked('NET')) st.setActiveTool('NET');
          break;
        case '5':
          if (isUnlocked('HARPOON')) st.setActiveTool('HARPOON');
          break;
        case '6':
          if (isUnlocked('CLEANUP_DRONE')) st.setActiveTool('CLEANUP_DRONE');
          break;
        case ' ':
          e.preventDefault();
          st.togglePause();
          break;
        case 'Escape':
          st.select(null);
          break;
        case 'h':
        case 'H':
          st.setHelpOpen(true);
          break;
        case 'm':
        case 'M':
          st.toggleMuted();
          break;
        case 'r':
        case 'R':
          st.reset();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function useAudioInit() {
  useEffect(() => {
    const onGesture = () => initAudio();
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);
}

function KesslerFlash() {
  const shakeKey = useSimStore((s) => s.shakeKey);
  if (shakeKey === 0) return null;
  return (
    <div
      key={shakeKey}
      className="pointer-events-none absolute inset-0 z-20 animate-flash"
      style={{
        background:
          'radial-gradient(ellipse at center, rgba(255,60,80,0) 40%, rgba(255,60,80,0.35) 100%)',
      }}
      aria-hidden
    />
  );
}

export default function App() {
  useKeyboard();
  useAudioInit();

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-orbit-bg text-white">
      <div className="canvas-host">
        <Canvas
          camera={{ position: [0, 1.9, 4.8], fov: 50, near: 0.01, far: 200 }}
          dpr={[1, 2]}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <Scene />
        </Canvas>
      </div>

      <KesslerFlash />
      <VirtualJoystick />

      <div className="pointer-events-none absolute inset-0 z-10 p-3">
        <div className="absolute left-3 right-3 top-3">
          <TopBar />
        </div>
        <div className="absolute left-3 top-[74px] max-h-[calc(100vh-160px)] overflow-y-auto">
          <ToolPalette />
        </div>
        <div className="absolute right-3 top-[74px] max-h-[calc(100vh-160px)] overflow-y-auto">
          <InfoSidebar />
        </div>
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
          <TimeControls />
        </div>
      </div>

      <Notifications />
      <MissionPanel />
      <HelpModal />
    </div>
  );
}
