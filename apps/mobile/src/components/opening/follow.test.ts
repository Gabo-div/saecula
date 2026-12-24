import { useOpeningStore, type LandingPlace } from '@/store/openingStore';

import { follow } from './follow';

jest.mock('react-native', () => ({ findNodeHandle: () => 7 }));

const landing = { node: {}, size: 44, bird: { x: 1, y: 2, size: 76 }, picture: null } as unknown as LandingPlace;

function fakeOpening(playing: boolean) {
  const end: (() => void)[] = [];
  return {
    isPlaying: () => playing,
    land: jest.fn(async () => {}),
    finish: jest.fn(async () => {}),
    addListener: (_event: 'onDone', listener: () => void) => {
      end.push(listener);
      return { remove: () => end.splice(end.indexOf(listener), 1) };
    },
    end: () => end.forEach((listener) => listener()),
    listeners: end,
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  useOpeningStore.setState({ done: false, landing: null });
});

it('tells the opening where to land, whether the picture is there already or comes later', () => {
  const late = fakeOpening(true);
  follow(late);
  expect(late.land).not.toHaveBeenCalled();
  useOpeningStore.setState({ landing });
  expect(late.land).toHaveBeenCalledWith(7, 1, 2, 76);

  const early = fakeOpening(true);
  follow(early);
  expect(early.land).toHaveBeenCalledWith(7, 1, 2, 76);
});

it('opens the app when the opening ends, and stops listening', () => {
  const opening = fakeOpening(true);
  const stop = follow(opening);
  expect(useOpeningStore.getState().done).toBe(false);
  opening.end();
  expect(useOpeningStore.getState().done).toBe(true);
  stop();
  expect(opening.listeners).toHaveLength(0);
});

it('opens the app at once when nothing is playing', () => {
  follow(fakeOpening(false));
  expect(useOpeningStore.getState().done).toBe(true);
});

it('does not keep the app shut for a picture that never comes', () => {
  const opening = fakeOpening(true);
  follow(opening);
  jest.advanceTimersByTime(7000);
  expect(opening.finish).toHaveBeenCalled();
  expect(useOpeningStore.getState().done).toBe(true);
});
