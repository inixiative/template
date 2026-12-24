import { afterEach, beforeEach, expect, type Mock, mock, spyOn, test } from 'bun:test';
import {
  type UseInfiniteScrollTriggerOptions,
  useInfiniteScrollTrigger,
} from '@template/ui/hooks/useInfiniteScrollTrigger';
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';

const observers: ControlledObserver[] = [];
class ControlledObserver extends IntersectionObserver {
  observe = mock((_target: Element) => {});
  unobserve = mock((_target: Element) => {});
  disconnect = mock(() => {});
  constructor(
    private readonly notify: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    super(notify, options);
    observers.push(this);
  }
  intersect(isIntersecting = true) {
    const target = this.observe.mock.calls.at(-1)?.[0];
    if (!target) throw new Error('No observed sentinel');
    const entry = Object.assign(new IntersectionObserverEntry(), { target, isIntersecting });
    this.notify([entry], this);
  }
}

const makeObserver = (...args: ConstructorParameters<typeof IntersectionObserver>) =>
  new ControlledObserver(...args);
let observerSpy: Mock<typeof makeObserver>;
beforeEach(() => {
  observerSpy = spyOn(globalThis, 'IntersectionObserver');
  observerSpy.mockImplementation(makeObserver);
});
afterEach(() => {
  cleanup();
  observerSpy.mockRestore();
  observers.length = 0;
});

const Sentinel = ({ nodeKey, ...props }: UseInfiniteScrollTriggerOptions & { nodeKey: string }) =>
  createElement('div', { key: nodeKey, ref: useInfiniteScrollTrigger(props) });

const mount = () => {
  const onLoadMore = mock(() => {});
  const sentinel = (changes: Partial<UseInfiniteScrollTriggerOptions> = {}, key = 'first') =>
    createElement(Sentinel, {
      nodeKey: key,
      hasMore: true,
      isLoading: false,
      onLoadMore,
      ...changes,
    });
  const view = render(sentinel());
  expect(observers).toHaveLength(1);
  return { onLoadMore, observer: observers[0], ...view, sentinel };
};

test('the observed sentinel calls the latest loader and disconnects on unmount', () => {
  const { observer, onLoadMore, sentinel, rerender, unmount, container } = mount();
  expect(observer.observe).toHaveBeenCalledWith(container.firstElementChild);
  observer.intersect();
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  const next = mock(() => {});
  rerender(sentinel({ onLoadMore: next }));
  expect(observers).toHaveLength(1);
  observer.intersect();
  expect(next).toHaveBeenCalledTimes(1);
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  unmount();
  expect(observer.disconnect).toHaveBeenCalledTimes(1);
});

test('a non-intersecting sentinel does not load and a replacement is observed', () => {
  const { observer, onLoadMore, sentinel, rerender, container } = mount();
  observer.intersect(false);
  expect(onLoadMore).not.toHaveBeenCalled();
  const before = container.firstElementChild;
  rerender(sentinel({}, 'replacement'));
  expect(observer.unobserve).toHaveBeenCalledWith(before);
  expect(observer.observe).toHaveBeenLastCalledWith(container.firstElementChild);
  expect(container.firstElementChild).not.toBe(before);
  observer.intersect();
  expect(onLoadMore).toHaveBeenCalledTimes(1);
});

for (const [reason, blocked] of [
  ['no more pages', { hasMore: false }],
  ['a pending request', { isLoading: true }],
] as const) {
  test(`${reason} prevents loading until the condition clears`, () => {
    const { observer, onLoadMore, sentinel, rerender } = mount();
    rerender(sentinel(blocked));
    expect(observers).toHaveLength(1);
    observer.intersect();
    expect(onLoadMore).not.toHaveBeenCalled();
    rerender(sentinel());
    observer.intersect();
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
}
