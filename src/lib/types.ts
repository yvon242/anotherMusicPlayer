export interface Track {
  path: string;
  title: string;
  artist: string;
  album: string;
  /** Secondes ; 0 si inconnue. */
  duration: number;
}

export type Repeat = 'off' | 'all' | 'one';

export type BackgroundMode = 'waves' | 'aurora' | 'particles' | 'spectrum' | 'static';

export const BACKGROUNDS: BackgroundMode[] = ['waves', 'aurora', 'particles', 'spectrum', 'static'];
