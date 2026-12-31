### Draft translation: needs review by a fluent German speaker.

## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: ein Häuserblock bei Nacht. { $input ->
        [touch] Antippen zum Gehen, Ziehen zum Umsehen, mit zwei Fingern zoomen.
       *[mouse] Klicken oder Pfeiltasten zum Gehen, Ziehen zum Umsehen, Scrollen zum Zoomen.
    }

## Placeholder scene

# The name of this language, in this language.
language-name = Deutsch
controls-hint = { $input ->
        [touch] Antippen zum Gehen · Ziehen zum Umsehen · Mit zwei Fingern zoomen · Titel antippen: { language-name }
       *[mouse] Klicken zum Gehen · WASD oder Pfeiltasten · Ziehen zum Umsehen · Scrollen zum Zoomen · L: { language-name }
    }
