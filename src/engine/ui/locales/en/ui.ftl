## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: a city block at night. { $input ->
        [touch] Drag to orbit, pinch to zoom.
       *[mouse] Drag to orbit, scroll to zoom.
    }

## Placeholder scene

# The name of this language, in this language.
language-name = English
controls-hint = { $input ->
        [touch] Drag to orbit · Pinch to zoom · Tap the title: { language-name }
       *[mouse] Drag to orbit · Scroll to zoom · L: { language-name }
    }
