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

## Settings

settings = Settings
setting-text-size = Text size: { $size ->
       *[normal] Normal
        [large] Large
        [larger] Larger
    }
setting-volume = Sound volume: { $volume ->
        [0] Off
       *[other] { $volume }%
    }
setting-captions = Sound captions: { $state ->
       *[on] On
        [off] Off
    }

## Watch and reset
## $start is the clock time each loop begins, such as "23:00".

wait-title = Wait until…
cancel = Cancel
reset-title = The watch ticks
reset-body = The night is over. Wind the watch and it's { $start } again, and you remember everything.
wind-watch = Wind the watch
won-title = The night ends well
won-body = You stopped the crime. For once, this is a night worth keeping. Wind the watch if you want to live it again from { $start }.
wind-early-title = Wind the watch now?
wind-early-body = This loop ends here and the night starts again. Your notebook keeps what you've learned.

## Notebook
## $loops lists loop numbers, such as "1, 3", and $count is how many there are.
## $person and $place are names, and $line is what someone said.

notebook = Notebook
by-time = By time
by-person = By person
close = Close
notebook-empty = Nothing noted yet.
notebook-carrying = Carrying
notebook-conclusions = Conclusions
notebook-pinned = Pinned
notebook-clues = Clues
notebook-clue = Clue
notebook-loops = { $count ->
        [one] Loop { $loops }
       *[other] Loops { $loops }
    }
notebook-sighting = { $person } — { $place }
notebook-heard = { $person } ({ $place }): “{ $line }”
notebook-heard-there = { $place }: “{ $line }”

## Saved games
## $slot is 1 to 3, $name is the detective's name, $level is the level's name and $loop its number.

save-game = Save game
load-game = Load game
back = Back
default-name = Detective
slot-name = Slot { $slot }
slot-auto = Autosave
slot-empty = Empty
slot-unreadable = Can’t be read
slot-detail = { $name } · { $level } · loop { $loop }
save-done = Saved to slot { $slot }.
save-failed = Couldn’t save. The browser’s storage may be full or blocked.
replace-title = Replace this save?
replace-body = What’s saved in slot { $slot } will be lost.
replace = Replace
load-title = Load this game?
load-body = Tonight ends here. Anything not saved is lost.
load = Load

## Notices
## $text is a clue or conclusion, and $item is an item's name.

notice-noted = Noted: { $text }
notice-item = You have { $item }.
sound-explosion = [An explosion shakes the block]
sound-fire = [Flames crackle below the barbershop]
sound-bark = [A dog barks furiously]
sound-truck = [A truck rumbles to a stop]
sound-phone = [A telephone dial clicks round]

## Talking
## $person is a name, $label is something the detective can say and $minutes is how long saying it takes.

talk-to = Talk to { $person }
goodbye = Goodbye
option-cost = { $label } · { $minutes } min

## Title screen

title-continue = Continue
title-new = New game
disclaimer = The Square is a proof of concept created with GitHub Copilot. AI has been used heavily in its development.
new-game-title = Start a new game?
new-game-body = The autosave will be replaced. Games saved in slots are kept.
start = Start

## Character creation
## $form is a pronoun form the player types.

detective = Detective
creation-title = Your detective
creation-name = Name
creation-name-hint = { $input ->
        [touch] Tap to type a name
       *[mouse] Click to type a name
    }
creation-pronouns = Pronouns
pronouns-feminine = She / her
pronouns-masculine = He / him
pronouns-neutral = They / them
pronouns-custom = Custom
custom-hint = Until every form is filled in, they / them is used.
custom-verbs = Verbs
verbs-singular = Singular: “is”
verbs-plural = Plural: “are”
form-they = Subject (she, he, they)
form-them = Object (her, him, them)
form-themDative = Object, after “to” (her, him, them)
form-their = Possessive (her, his, their)
form-theirs = Possessive alone (hers, his, theirs)
form-themself = Reflexive (herself, himself, themself)
creation-appearance = Appearance
part-value = { $part }: { $value }
part-build = Build
part-build-average = Average
part-build-slight = Slight
part-build-broad = Broad
part-skin = Skin
part-skin-fair = Fair
part-skin-olive = Olive
part-skin-brown = Brown
part-skin-deep = Deep
part-hair = Hair
part-hair-short = Short
part-hair-bob = Bob
part-hair-bun = Bun
part-hair-none = None
part-hair-long = Long
part-hair-curls = Curls
part-hair-quiff = Quiff
part-hair-ponytail = Ponytail
part-build-tall = Tall
part-build-short = Short
part-build-stout = Stout
part-build-lanky = Lanky
part-build-hourglass = Hourglass
part-build-curvy = Curvy
part-build-petite = Petite
part-build-willowy = Willowy
part-face = Face
part-face-plain = Plain
part-face-glasses = Glasses
part-face-moustache = Moustache
part-outfit = Outfit
part-outfit-suit = Suit
part-outfit-overcoat = Overcoat
part-outfit-dress = Dress
part-coat = Colour
part-coat-charcoal = Charcoal
part-coat-brown = Brown
part-coat-navy = Navy
part-coat-tan = Tan
part-hat = Hat
part-hat-fedora = Fedora
part-hat-cap = Cap
part-hat-bowler = Bowler
part-hat-cloche = Cloche
part-hat-none = None
part-accent = Accent
part-accent-red = Red
part-accent-amber = Amber
part-accent-teal = Teal
part-accent-white = White
creation-begin = Begin
creation-done = Done

## Pronouns
## $pronouns is "feminine", "masculine" or "neutral".

pronoun-they = { $pronouns ->
        [feminine] she
        [masculine] he
       *[neutral] they
    }
pronoun-them = { $pronouns ->
        [feminine] her
        [masculine] him
       *[neutral] them
    }
pronoun-themDative = { $pronouns ->
        [feminine] her
        [masculine] him
       *[neutral] them
    }
pronoun-their = { $pronouns ->
        [feminine] her
        [masculine] his
       *[neutral] their
    }
pronoun-theirs = { $pronouns ->
        [feminine] hers
        [masculine] his
       *[neutral] theirs
    }
pronoun-themself = { $pronouns ->
        [feminine] herself
        [masculine] himself
       *[neutral] themself
    }

## Controls and language

# The name of this language, in this language.
language-name = English
controls-hint = { $input ->
        [touch] Tap to walk · Tap someone to talk · Drag to look around · Pinch to zoom · Tap the watch to wait · Notebook and pause at the top right
       *[mouse] Click to walk · WASD or arrows · Click someone or E to talk · Drag to look around · Scroll to zoom · T to wait · N for notes · Esc to pause
    }
