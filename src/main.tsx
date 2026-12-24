import { createRoot } from 'react-dom/client';
import type { WebGLRenderer } from 'three';
import App from './App';
import { useStore } from './game/store';
import { setFlatRenderer } from './stage/Stage';
import './style.css';

const flat = location.hash.startsWith('#flat');

async function boot() {
  if (import.meta.env.DEV || flat) {
    // 开发调试：控制台可直接操作局面
    const bots = await import('./game/bots');
    const bridge = await import('./stage/bridge');
    Object.assign(window, { __store: useStore, __bots: bots, __view: bridge.getView });
  }
  if (flat) {
    const { FlatRenderer } = await import('./three/flat');
    setFlatRenderer((c) => new FlatRenderer(c) as unknown as WebGLRenderer);
  }
  createRoot(document.getElementById('root')!).render(<App />);
}

void boot();
