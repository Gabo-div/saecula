import { readingMode } from '@/lib/readingMode';

const LONG = 5000;

function setup() {
  const onChange = jest.fn();
  return { mode: readingMode(onChange), onChange };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('hides after a sustained scroll down and shows after one up', () => {
  const { mode, onChange } = setup();
  mode.scroll(60, LONG);
  mode.scroll(120, LONG);
  expect(onChange.mock.calls).toEqual([[true]]);

  jest.advanceTimersByTime(500);
  mode.scroll(400, LONG);
  mode.scroll(300, LONG);
  expect(onChange.mock.calls).toEqual([[true], [false]]);
});

test('ignores small nudges in either direction', () => {
  const { mode, onChange } = setup();
  for (const y of [60, 30, 70, 35, 65, 30]) mode.scroll(y, LONG);
  expect(onChange).not.toHaveBeenCalled();
});

test('ignores the scroll its own change of layout causes', () => {
  const { mode, onChange } = setup();
  mode.scroll(300, LONG);
  mode.scroll(150, LONG);
  expect(onChange.mock.calls).toEqual([[true]]);
});

test('waits for the finger to lift, so the text does not move under it', () => {
  const { mode, onChange } = setup();
  mode.beginDrag();
  mode.scroll(100, LONG);
  mode.scroll(300, LONG);
  expect(onChange).not.toHaveBeenCalled();
  mode.endDrag(310, LONG);
  expect(onChange.mock.calls).toEqual([[true]]);

  jest.advanceTimersByTime(500);
  mode.beginDrag();
  mode.scroll(5, LONG);
  expect(onChange).toHaveBeenCalledTimes(1);
  mode.endDrag(0, LONG);
  expect(onChange.mock.calls).toEqual([[true], [false]]);
});

test('stays when hiding would leave too little to scroll back', () => {
  const { mode, onChange } = setup();
  mode.scroll(40, 150);
  mode.scroll(150, 150);
  expect(onChange).not.toHaveBeenCalled();
});

test('shows at the top even right after hiding', () => {
  const { mode, onChange } = setup();
  mode.scroll(120, LONG);
  mode.scroll(0, LONG);
  expect(onChange.mock.calls).toEqual([[true], [false]]);
});

test('starts over on another page', () => {
  const { mode, onChange } = setup();
  mode.beginDrag();
  mode.scroll(300, LONG);
  mode.reset();
  mode.scroll(60, LONG);
  expect(onChange).not.toHaveBeenCalled();
  mode.scroll(120, LONG);
  expect(onChange.mock.calls).toEqual([[true]]);
});

test('keeps its place when the reader is left and opened again', () => {
  const { mode, onChange } = setup();
  mode.scroll(1000, LONG);
  mode.show();
  jest.advanceTimersByTime(500);
  mode.scroll(1010, LONG);
  expect(onChange.mock.calls).toEqual([[true]]);
  mode.scroll(1090, LONG);
  expect(onChange.mock.calls).toEqual([[true], [true]]);
});

test('stays as it is while the app itself jumps to a verse', () => {
  const { mode, onChange } = setup();
  mode.jump();
  mode.scroll(60, LONG);
  mode.scroll(900, LONG);
  expect(onChange).not.toHaveBeenCalled();

  mode.beginDrag();
  mode.scroll(1000, LONG);
  mode.endDrag(1000, LONG);
  expect(onChange.mock.calls).toEqual([[true]]);

  jest.advanceTimersByTime(500);
  mode.jump();
  mode.scroll(300, LONG);
  expect(onChange).toHaveBeenCalledTimes(1);
  mode.scroll(0, LONG);
  expect(onChange.mock.calls).toEqual([[true], [false]]);
});

test('tells the text above growing from a scroll down', () => {
  const { mode, onChange } = setup();
  mode.beginDrag();
  mode.scroll(500, LONG);
  mode.endDrag(490, LONG);
  // A page of 3000 is added above while the text still glides up.
  mode.scroll(3480, LONG + 3000);
  expect(onChange).not.toHaveBeenCalled();
});

test('tells the text below growing from a scroll up', () => {
  const { mode, onChange } = setup();
  mode.scroll(120, LONG);
  jest.advanceTimersByTime(500);
  mode.scroll(200, LONG);
  mode.scroll(210, LONG + 3000);
  expect(onChange.mock.calls).toEqual([[true]]);
});
