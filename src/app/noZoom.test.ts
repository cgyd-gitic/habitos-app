import { installNoZoom } from './noZoom';

test('bloquea el gesto de pellizco de iOS (gesturestart)', () => {
  const off = installNoZoom(document);
  const ev = new Event('gesturestart', { cancelable: true });
  document.dispatchEvent(ev);
  expect(ev.defaultPrevented).toBe(true);
  off();
  const ev2 = new Event('gesturestart', { cancelable: true });
  document.dispatchEvent(ev2);
  expect(ev2.defaultPrevented).toBe(false);
});

test('bloquea el pellizco con dos dedos (touchmove multitáctil) pero no el desplazamiento con uno', () => {
  const off = installNoZoom(document);
  const two = new Event('touchmove', { cancelable: true }) as Event & { touches: unknown[] };
  Object.defineProperty(two, 'touches', { value: [{}, {}] });
  document.dispatchEvent(two);
  expect(two.defaultPrevented).toBe(true);
  const one = new Event('touchmove', { cancelable: true });
  Object.defineProperty(one, 'touches', { value: [{}] });
  document.dispatchEvent(one);
  expect(one.defaultPrevented).toBe(false);
  off();
});
