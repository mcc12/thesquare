## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: a city block at night. { $input ->
        [touch] Tap to walk, drag to look around, pinch to zoom.
       *[mouse] Click or use the arrow keys to walk, drag to look around, scroll to zoom.
    }

## Pause menu

pause-title = Paused
pause-language = Language
resume = Resume

## Watch and reset
## $start is the clock time each loop begins, such as "23:00".

wait-title = Wait until…
cancel = Cancel
reset-title = The watch ticks
reset-body = The night is over. Wind the watch and it's { $start } again, and you remember everything.
wind-watch = Wind the watch
wind-early-title = Wind the watch now?
wind-early-body = This loop ends here and the night starts again. Your notebook keeps what you've learned.

## Placeholder scene

# The name of this language, in this language.
language-name = English
controls-hint = { $input ->
        [touch] Tap to walk · Drag to look around · Pinch to zoom · Tap the watch to wait · Pause at the top right
       *[mouse] Click to walk · WASD or arrows · Drag to look around · Scroll to zoom · T to wait · Esc to pause
    }
