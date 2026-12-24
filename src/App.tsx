import type { TrackId } from './audio/tracks';
import { useMusic } from './audio/useMusic';
import { useStore } from './game/store';
import { Stage } from './stage/Stage';
import { EdgeGlow, TopBar } from './ui/Hud';
import { Menu } from './ui/Menu';
import { Newcomer, Panel } from './ui/Panel';
import { Pause, PerkPick, ResultSheet } from './ui/Sheets';

const showFps = typeof location !== 'undefined' && location.hash === '#fps';

export default function App() {
  const screen = useStore((s) => s.screen);
  const b = useStore((s) => s.battle);
  const paused = useStore((s) => s.paused);
  const music = useStore((s) => s.music);
  const toast = useStore((s) => s.toast);
  const mode = useStore((s) => s.mode);
  const track: TrackId = screen === 'menu' ? 'menu' : screen === 'battle' ? (mode === 'level' ? 'build' : 'rush') : 'night';
  useMusic(track, music);

  return (
    <div className={`app s-${screen}`}>
      <Stage />
      {b && screen === 'battle' && (
        <>
          <EdgeGlow b={b} />
          <TopBar b={b} />
          <Panel b={b} />
          <Newcomer b={b} />
          <PerkPick b={b} />
          {paused && <Pause b={b} />}
        </>
      )}
      {b && screen === 'result' && <ResultSheet b={b} />}
      {screen === 'menu' && <Menu />}
      {toast && <div className="toast">{toast}</div>}
      {showFps && <div id="fps" />}
    </div>
  );
}
