import { findNodeHandle } from 'react-native';

import { useOpeningStore } from '@/store/openingStore';

import { PATIENCE_MS } from './motion';

// What modules/opening offers.
export interface NativeOpening {
  isPlaying(): boolean;
  // Where to land: the tag of the view with the picture, and the square of his whole
  // drawing seen from its corner.
  land(picture: number, x: number, y: number, size: number): Promise<void>;
  finish(): Promise<void>;
  addListener(event: 'onDone', listener: () => void): { remove(): void };
}

// Keeps up with an opening that started before JavaScript did, until it ends.
export function follow(opening: NativeOpening): () => void {
  const open = () => useOpeningStore.setState({ done: true });
  const land = ({ landing } = useOpeningStore.getState()) => {
    const picture = landing && findNodeHandle(landing.node);
    if (picture) void opening.land(picture, landing.bird.x, landing.bird.y, landing.bird.size);
  };

  const ending = opening.addListener('onDone', open);
  const stopLanding = useOpeningStore.subscribe((state, before) => {
    if (state.landing !== before.landing) land(state);
  });
  const timer = setTimeout(() => {
    void opening.finish();
    open();
  }, PATIENCE_MS);

  if (opening.isPlaying()) land();
  else open();

  return () => {
    ending.remove();
    stopLanding();
    clearTimeout(timer);
  };
}
