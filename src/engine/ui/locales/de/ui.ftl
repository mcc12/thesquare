### Draft translation: needs review by a fluent German speaker.

## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: ein Häuserblock bei Nacht. { $input ->
        [touch] Antippen zum Gehen, Ziehen zum Umsehen, mit zwei Fingern zoomen.
       *[mouse] Klicken oder Pfeiltasten zum Gehen, Ziehen zum Umsehen, Scrollen zum Zoomen.
    }

## Pause menu

pause-title = Pause
pause-language = Sprache
resume = Weiter

## Watch and reset
## $start is the clock time each loop begins, such as "23:00".

wait-title = Warten bis …
cancel = Abbrechen
reset-title = Die Uhr tickt
reset-body = Die Nacht ist vorbei. Zieh die Uhr auf, und es ist wieder { $start } Uhr. Du erinnerst dich an alles.
wind-watch = Uhr aufziehen
wind-early-title = Die Uhr jetzt aufziehen?
wind-early-body = Diese Schleife endet hier und die Nacht beginnt von vorn. Dein Notizbuch behält, was du erfahren hast.

## Placeholder scene

# The name of this language, in this language.
language-name = Deutsch
controls-hint = { $input ->
        [touch] Antippen zum Gehen · Ziehen zum Umsehen · Mit zwei Fingern zoomen · Uhr antippen zum Warten · Pause oben rechts
       *[mouse] Klicken zum Gehen · WASD oder Pfeiltasten · Ziehen zum Umsehen · Scrollen zum Zoomen · T: Warten · Esc: Pause
    }
