# Gestures

<!-- example: run, shows "Tap or swipe me" -->
```javascript
import { createGestureManager } from 'material-addons/gestures';

const card = document.createElement('div');
card.textContent = 'Tap or swipe me';
document.body.append(card);

const gestures = createGestureManager(card);

gestures.on('tap', ({ x, y }) => { card.textContent = `Tapped at ${x}, ${y}`; });
gestures.on('swipe', ({ direction }) => { card.textContent = `Swiped ${direction}`; });
gestures.on('longpress', () => { card.textContent = 'Long press'; });
```

When the element goes away, release the listeners:

<!-- example: continues -->
```javascript
gestures.destroy();
```

The gestures:

| Event | Fires on |
|-------|----------|
| `tap` | A press and release in place |
| `swipe`, and `swipeleft`, `swiperight`, `swipeup`, `swipedown` | A quick move in one direction |
| `longpress` | A press held, 500 ms by default |
| `pan` | A drag |
| `pinch` | Two fingers moving together or apart |
| `rotate` | Two fingers turning |
