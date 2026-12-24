import { afterOpening, useOpeningStore } from './openingStore';

beforeEach(() => useOpeningStore.setState({ done: false, landing: null }));

it('waits for the opening, and does it once', () => {
  const work = jest.fn();
  afterOpening(work);
  useOpeningStore.setState({ landing: null });
  expect(work).not.toHaveBeenCalled();
  useOpeningStore.setState({ done: true });
  useOpeningStore.setState({ done: true });
  expect(work).toHaveBeenCalledTimes(1);
});

it('does not wait once the app is open', () => {
  useOpeningStore.setState({ done: true });
  const work = jest.fn();
  afterOpening(work);
  expect(work).toHaveBeenCalledTimes(1);
});
