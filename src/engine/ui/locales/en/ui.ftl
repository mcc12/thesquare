## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: a city block at night. { $input ->
        [touch] Tap to walk, drag to look around, pinch to zoom.
       *[mouse] Click or use the arrow keys to walk, drag to look around, scroll to zoom.
    }

## Placeholder scene

# The name of this language, in this language.
language-name = English
controls-hint = { $input ->
        [touch] Tap to walk · Drag to look around · Pinch to zoom · Tap the title: { language-name }
       *[mouse] Click to walk · WASD or arrows · Drag to look around · Scroll to zoom · L: { language-name }
    }
