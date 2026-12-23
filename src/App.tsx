import { useMusic } from './audio/useMusic';
import type { TrackId } from './audio/tracks';
import { useStore } from './game/store';
import { Stage } from './stage/Stage';
import { Album, DecorNews } from './ui/Album';
import { SideTools, TopBar } from './ui/Hud';
import { Menu, Visit } from './ui/Menu';
import { Finish, Help, PromoPick, Report } from './ui/Modals';
import { Photo } from './ui/Photo';
import { Prep } from './ui/Prep';
import { EdgeGlow, OrderCard, RushPanel, useRushTick } from './ui/RushPanel';

const showFps = typeof location !== 'undefined' && location.hash === '#fps';

export default function App() {
  const screen = useStore((s) => s.screen);
  const rush = useStore((s) => s.rush);
  const musicOn = useStore((s) => s.musicOn);
  const toast = useStore((s) => s.toast);
  useRushTick(screen === 'rush' ? rush : null);
  const track: TrackId = screen === 'menu' || screen === 'visit' ? 'menu' : screen === 'rush' ? 'rush' : screen === 'prep' ? 'build' : 'night';
  useMusic(track, musicOn);
  const playing = screen !== 'menu';

  return (
    <div className={`app s-${screen}`}>
      <Stage />
      {screen === 'rush' && rush && <EdgeGlow r={rush} />}
      {playing && <TopBar live={screen === 'rush' && rush ? Math.round(rush.earned) : 0} />}
      {screen === 'rush' && rush && <OrderCard r={rush} />}
      {(screen === 'prep' || screen === 'rush' || screen === 'visit') && <SideTools />}
      {screen === 'visit' && <Visit />}
      {screen === 'prep' && <Prep />}
      {screen === 'prep' && <PromoPick />}
      {screen === 'rush' && rush && <RushPanel r={rush} />}
      {screen === 'report' && <Report />}
      {screen === 'finish' && <Finish />}
      {screen === 'menu' && <Menu />}
      <DecorNews />
      <Album />
      <Help />
      <Photo />
      {toast && <div className="toast">{toast}</div>}
      {showFps && <div id="fps" />}
    </div>
  );
}
