import { useSyncExternalStore } from 'react';
import { getSoundVolume, subscribeSoundVolume } from './appSound';

export function useSoundVolume() {
  return useSyncExternalStore(subscribeSoundVolume, getSoundVolume, getSoundVolume);
}
