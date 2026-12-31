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

## Settings

settings = Einstellungen
setting-text-size = Textgröße: { $size ->
       *[normal] Normal
        [large] Groß
        [larger] Sehr groß
    }
setting-volume = Lautstärke: { $volume ->
        [0] Aus
       *[other] { $volume } %
    }
setting-captions = Geräuschuntertitel: { $state ->
       *[on] An
        [off] Aus
    }

## Watch and reset
## $start is the clock time each loop begins, such as "23:00".

wait-title = Warten bis …
cancel = Abbrechen
reset-title = Die Uhr tickt
reset-body = Die Nacht ist vorbei. Zieh die Uhr auf, und es ist wieder { $start } Uhr. Du erinnerst dich an alles.
wind-watch = Uhr aufziehen
won-title = Die Nacht geht gut aus
won-body = Du hast das Verbrechen verhindert. Diesmal ist es eine Nacht, die man behalten möchte. Zieh die Uhr auf, wenn du sie ab { $start } Uhr noch einmal erleben willst.
wind-early-title = Die Uhr jetzt aufziehen?
wind-early-body = Diese Schleife endet hier und die Nacht beginnt von vorn. Dein Notizbuch behält, was du erfahren hast.

## Notebook
## $loops lists loop numbers, such as "1, 3", and $count is how many there are.
## $person and $place are names, and $line is what someone said.

notebook = Notizbuch
by-time = Nach Zeit
by-person = Nach Person
close = Schließen
notebook-empty = Noch nichts notiert.
notebook-carrying = Dabei
notebook-conclusions = Schlussfolgerungen
notebook-pinned = Angeheftet
notebook-clues = Hinweise
notebook-clue = Hinweis
notebook-loops = { $count ->
        [one] Schleife { $loops }
       *[other] Schleifen { $loops }
    }
notebook-sighting = { $person } — { $place }
notebook-heard = { $person } ({ $place }): „{ $line }“
notebook-heard-there = { $place }: „{ $line }“

## Saved games
## $slot is 1 to 3, $name is the detective's name, $level is the level's name and $loop its number.

save-game = Speichern
load-game = Laden
back = Zurück
default-name = Spürnase
slot-name = Platz { $slot }
slot-auto = Automatisch
slot-empty = Leer
slot-unreadable = Nicht lesbar
slot-detail = { $name } · { $level } · Schleife { $loop }
save-done = Auf Platz { $slot } gespeichert.
save-failed = Speichern fehlgeschlagen. Der Browserspeicher ist vielleicht voll oder gesperrt.
replace-title = Diesen Spielstand ersetzen?
replace-body = Der Spielstand auf Platz { $slot } geht verloren.
replace = Ersetzen
load-title = Diesen Spielstand laden?
load-body = Diese Nacht endet hier. Nicht Gespeichertes geht verloren.
load = Laden

## Notices
## $text is a clue or conclusion, and $item is an item's name.

notice-noted = Notiert: { $text }
notice-item = Neu dabei: { $item }
sound-explosion = [Eine Explosion erschüttert den Block]
sound-fire = [Flammen knistern unter dem Friseurladen]
sound-bark = [Ein Hund bellt wütend]
sound-truck = [Ein Lastwagen hält rumpelnd an]
sound-phone = [Eine Wählscheibe rattert]

## Talking
## $person is a name, $label is something the detective can say and $minutes is how long saying it takes.

talk-to = Mit { $person } reden
goodbye = Auf Wiedersehen
option-cost = { $label } · { $minutes } Min.

## Title screen

title-continue = Fortsetzen
title-new = Neues Spiel
disclaimer = The Square ist ein Machbarkeitsnachweis, erstellt mit GitHub Copilot. Bei der Entwicklung wurde in großem Umfang KI eingesetzt.
new-game-title = Neues Spiel beginnen?
new-game-body = Der automatische Spielstand wird ersetzt. Gespeicherte Plätze bleiben erhalten.
start = Beginnen

## Character creation
## $form is a pronoun form the player types.

detective = Spürnase
creation-title = Deine Spürnase
creation-name = Name
creation-name-hint = { $input ->
        [touch] Antippen, um einen Namen einzugeben
       *[mouse] Anklicken, um einen Namen einzugeben
    }
creation-pronouns = Pronomen
pronouns-feminine = sie / ihr
pronouns-masculine = er / ihm
pronouns-neutral = Ohne Pronomen
pronouns-custom = Eigene
custom-hint = Solange nicht alle Formen ausgefüllt sind, kommt der Text ohne Pronomen aus.
custom-verbs = Verben
verbs-singular = Einzahl: „ist“
verbs-plural = Mehrzahl: „sind“
form-they = Wer? (sie, er)
form-them = Wen? (sie, ihn)
form-themDative = Wem? (ihr, ihm)
form-their = Wessen? (ihr, sein)
form-theirs = Allein stehend (ihres, seines)
form-themself = Rückbezüglich (sich)
creation-appearance = Aussehen
part-value = { $part }: { $value }
part-build = Statur
part-build-average = Durchschnittlich
part-build-slight = Schmal
part-build-broad = Kräftig
part-skin = Haut
part-skin-fair = Hell
part-skin-olive = Oliv
part-skin-brown = Braun
part-skin-deep = Dunkel
part-hair = Haare
part-hair-short = Kurz
part-hair-bob = Bob
part-hair-bun = Knoten
part-hair-none = Ohne
part-hair-long = Lang
part-hair-curls = Locken
part-hair-quiff = Tolle
part-hair-ponytail = Pferdeschwanz
part-build-tall = Groß
part-build-short = Klein
part-build-stout = Füllig
part-build-lanky = Schlaksig
part-build-hourglass = Sanduhr
part-build-curvy = Kurvig
part-build-petite = Zierlich
part-build-willowy = Gertenschlank
part-face = Gesicht
part-face-plain = Schlicht
part-face-glasses = Brille
part-face-moustache = Schnurrbart
part-outfit = Kleidung
part-outfit-suit = Anzug
part-outfit-overcoat = Mantel
part-outfit-dress = Kleid
part-coat = Farbe
part-coat-charcoal = Anthrazit
part-coat-brown = Braun
part-coat-navy = Marineblau
part-coat-tan = Hellbraun
part-hat = Hut
part-hat-fedora = Fedora
part-hat-cap = Schiebermütze
part-hat-bowler = Melone
part-hat-cloche = Glockenhut
part-hat-none = Ohne
part-accent = Akzent
part-accent-red = Rot
part-accent-amber = Bernstein
part-accent-teal = Petrol
part-accent-white = Weiß
creation-begin = Los geht’s
creation-done = Fertig

## Pronouns
## $pronouns is "feminine", "masculine" or "neutral". Neutral German lines avoid pronouns.

pronoun-they = { $pronouns ->
        [feminine] sie
        [masculine] er
       *[neutral] { "" }
    }
pronoun-them = { $pronouns ->
        [feminine] sie
        [masculine] ihn
       *[neutral] { "" }
    }
pronoun-themDative = { $pronouns ->
        [feminine] ihr
        [masculine] ihm
       *[neutral] { "" }
    }
pronoun-their = { $pronouns ->
        [feminine] ihr
        [masculine] sein
       *[neutral] { "" }
    }
pronoun-theirs = { $pronouns ->
        [feminine] ihres
        [masculine] seines
       *[neutral] { "" }
    }
pronoun-themself = { $pronouns ->
        [feminine] sich
        [masculine] sich
       *[neutral] sich
    }

## Controls and language

# The name of this language, in this language.
language-name = Deutsch
controls-hint = { $input ->
        [touch] Antippen zum Gehen · Jemanden antippen zum Reden · Ziehen zum Umsehen · Mit zwei Fingern zoomen · Uhr antippen zum Warten · Notizbuch und Pause oben rechts
       *[mouse] Klicken zum Gehen · WASD oder Pfeiltasten · Jemanden anklicken oder E: Reden · Ziehen zum Umsehen · Scrollen zum Zoomen · T: Warten · N: Notizen · Esc: Pause
    }
