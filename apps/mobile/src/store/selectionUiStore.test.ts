import { useSelectionStore } from './selectionUiStore';

const ctx = { headerPrefix: 'Juan 3:', share: null };
const verse = { entityId: 'JHN.3.16', reference: 'Juan 3:16', text: 'x', number: 16 };

it('wakes nobody when there is nothing to clear', () => {
  const heard = jest.fn();
  const stop = useSelectionStore.subscribe(heard);

  useSelectionStore.getState().clear();
  expect(heard).not.toHaveBeenCalled();

  useSelectionStore.getState().toggle(verse, ctx);
  useSelectionStore.getState().clear();
  expect(heard).toHaveBeenCalledTimes(2);
  expect(useSelectionStore.getState().items).toEqual([]);
  stop();
});
