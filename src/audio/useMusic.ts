import { useEffect, useState } from 'react';
import { useStore } from '../game/store';
import { engine } from './engine';
import { pickTrack } from './pick';
import { TRACKS, type TrackId } from './tracks';

function trackNow(): TrackId {
  const { screen, mode, battle: b, result } = useStore.getState();
  return pickTrack({
    screen,
    mode,
    wave: b?.wave ?? 0,
    waves: b?.def.waves ?? 1,
    hearts: b?.hearts ?? 1,
    heartsMax: b?.heartsMax ?? 1,
    boss: !!b?.guests.some((g) => g.kind === 'boss'),
    won: screen === 'result' ? !!result?.won : b?.phase === 'won' ? true : b?.phase === 'lost' ? false : null,
  });
}

/** 该放哪首：换画面马上看，营业中每半秒看一眼 */
export function useTrack(): TrackId {
  const [track, setTrack] = useState(trackNow);
  useEffect(() => {
    const look = () => setTrack(trackNow());
    const timer = setInterval(look, 500);
    const unsub = useStore.subscribe((s, p) => {
      if (s.screen !== p.screen || s.battle !== p.battle) look();
    });
    return () => {
      clearInterval(timer);
      unsub();
    };
  }, []);
  return track;
}

/** 放音乐，顺便管着整套声音什么时候醒、什么时候停 */
export function useMusic(track: TrackId, enabled: boolean) {
  useEffect(() => {
    engine.setMuted(!enabled);
  }, [enabled]);

  useEffect(() => {
    engine.music(TRACKS[track]);
  }, [track]);

  useEffect(() => {
    // 按下去就叫一次；有的手机要等手指抬起才算数，所以抬起也叫
    const wake = () => engine.touch();
    const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
    for (const e of events) window.addEventListener(e, wake, { capture: true, passive: true });
    const look = () => engine.setHidden(document.hidden);
    const hide = () => engine.setHidden(true);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', look);
    return () => {
      for (const e of events) window.removeEventListener(e, wake, { capture: true });
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', look);
    };
  }, []);
}
