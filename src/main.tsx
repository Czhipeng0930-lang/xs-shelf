import { createRoot } from 'react-dom/client';
import type { WebGLRenderer } from 'three';
import App from './App';
import * as engine from './game/engine';
import { useStore } from './game/store';
import { setFlatRenderer } from './stage/Stage';
import './style.css';

const flat = location.hash === '#flat';

if (import.meta.env.DEV || flat) {
  // 开发调试：控制台可直接操作 store / 引擎
  Object.assign(window, { __store: useStore, __engine: engine });
}

async function boot() {
  if (flat) {
    const { FlatRenderer } = await import('./three/flat');
    setFlatRenderer((c) => new FlatRenderer(c) as unknown as WebGLRenderer);
  }
  createRoot(document.getElementById('root')!).render(<App />);
}

void boot();
