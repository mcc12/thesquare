### Draft translation: needs review by a fluent German speaker.

## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: ein sich drehender Würfel. { $input ->
        [touch] Ziehen zum Drehen, mit zwei Fingern zoomen.
       *[mouse] Ziehen zum Drehen, Scrollen zum Zoomen.
    }

## Placeholder scene

# The name of this language, in this language.
language-name = Deutsch
controls-hint = { $input ->
        [touch] Ziehen zum Drehen · Mit zwei Fingern zoomen · Titel antippen: { language-name }
       *[mouse] Ziehen zum Drehen · Scrollen zum Zoomen · L: { language-name }
    }
