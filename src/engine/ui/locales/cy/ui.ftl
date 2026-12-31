### Draft translation: needs review by a fluent Welsh speaker.

## Browser tab and screen readers
## $input is "mouse" or "touch": how the player last pointed at the screen.

app-title = The Square
canvas-label = { app-title }: bloc dinas liw nos. { $input ->
        [touch] Tapiwch i gerdded, llusgwch i edrych o gwmpas, pinsiwch i chwyddo.
       *[mouse] Cliciwch neu defnyddiwch y saethau i gerdded, llusgwch i edrych o gwmpas, sgroliwch i chwyddo.
    }

## Pause menu

pause-title = Wedi oedi
pause-language = Iaith
resume = Parhau

## Settings

settings = Gosodiadau
setting-text-size = Maint testun: { $size ->
       *[normal] Arferol
        [large] Mawr
        [larger] Mwy
    }
setting-volume = Lefel sain: { $volume ->
        [0] Wedi diffodd
       *[other] { $volume }%
    }
setting-captions = Capsiynau sain: { $state ->
       *[on] Ymlaen
        [off] I ffwrdd
    }

## Watch and reset
## $start is the clock time each loop begins, such as "23:00".

wait-title = Aros tan…
cancel = Canslo
reset-title = Mae'r oriawr yn tician
reset-body = Mae'r noson ar ben. Weindiwch yr oriawr ac mae'n { $start } eto, a chithau'n cofio popeth.
wind-watch = Weindio'r oriawr
won-title = Mae'r noson yn gorffen yn dda
won-body = Fe wnaethoch chi atal y drosedd. Am unwaith, mae hon yn noson werth ei chadw. Weindiwch yr oriawr os ydych am ei byw eto o { $start }.
wind-early-title = Weindio'r oriawr nawr?
wind-early-body = Mae'r cylch hwn yn dod i ben yma a'r noson yn dechrau eto. Mae eich llyfr nodiadau yn cadw'r hyn rydych wedi'i ddysgu.

## Notebook
## $loops lists loop numbers, such as "1, 3", and $count is how many there are.
## $person and $place are names, and $line is what someone said.

notebook = Llyfr nodiadau
by-time = Yn ôl amser
by-person = Yn ôl person
close = Cau
notebook-empty = Dim byd wedi'i nodi eto.
notebook-carrying = Yn eich meddiant
notebook-conclusions = Casgliadau
notebook-pinned = Wedi’u pinio
notebook-clues = Cliwiau
notebook-clue = Cliw
notebook-loops = { $count ->
        [one] Cylch { $loops }
       *[other] Cylchoedd { $loops }
    }
notebook-sighting = { $person } — { $place }
notebook-heard = { $person } ({ $place }): “{ $line }”
notebook-heard-there = { $place }: “{ $line }”

## Saved games
## $slot is 1 to 3, $name is the detective's name, $level is the level's name and $loop its number.

save-game = Cadw'r gêm
load-game = Llwytho gêm
back = Yn ôl
default-name = Ditectif
slot-name = Slot { $slot }
slot-auto = Cadw awtomatig
slot-empty = Gwag
slot-unreadable = Methu darllen
slot-detail = { $name } · { $level } · cylch { $loop }
save-done = Wedi cadw i slot { $slot }.
save-failed = Methwyd cadw. Efallai bod storfa'r porwr yn llawn neu wedi'i rhwystro.
replace-title = Disodli'r gêm hon?
replace-body = Bydd yr hyn sydd wedi'i gadw yn slot { $slot } yn cael ei golli.
replace = Disodli
load-title = Llwytho'r gêm hon?
load-body = Mae heno'n dod i ben yma. Bydd unrhyw beth heb ei gadw yn cael ei golli.
load = Llwytho

## Notices
## $text is a clue or conclusion, and $item is an item's name.

notice-noted = Wedi'i nodi: { $text }
notice-item = Mae gennych chi: { $item }
sound-explosion = [Ffrwydrad yn ysgwyd y bloc]
sound-fire = [Fflamau’n clecian o dan y siop farbwr]
sound-bark = [Ci’n cyfarth yn ffyrnig]
sound-truck = [Lori’n rhuo i stop]
sound-phone = [Deial teliffon yn clicio]

## Talking
## $person is a name, $label is something the detective can say and $minutes is how long saying it takes.

talk-to = Siarad: { $person }
goodbye = Hwyl fawr
option-cost = { $label } · { $minutes } mun

## Title screen

title-continue = Parhau â'r gêm
title-new = Gêm newydd
disclaimer = Prawf cysyniad a grëwyd gyda GitHub Copilot yw The Square. Defnyddiwyd deallusrwydd artiffisial yn helaeth wrth ei ddatblygu.
new-game-title = Dechrau gêm newydd?
new-game-body = Bydd y cadw awtomatig yn cael ei ddisodli. Mae gemau a gadwyd mewn slotiau yn aros.
start = Dechrau

## Character creation
## $form is a pronoun form the player types.

detective = Ditectif
creation-title = Eich ditectif
creation-name = Enw
creation-name-hint = { $input ->
        [touch] Tapiwch i deipio enw
       *[mouse] Cliciwch i deipio enw
    }
creation-pronouns = Rhagenwau
pronouns-feminine = Hi
pronouns-masculine = Fe / fo
pronouns-neutral = Nhw
pronouns-custom = Personol
custom-hint = Nes bod pob ffurf wedi'i llenwi, defnyddir “nhw”.
custom-verbs = Berfau
verbs-singular = Unigol: “mae”
verbs-plural = Lluosog: “maen”
form-they = Rhagenw (hi, fe, nhw)
form-them = Gwrthrych (hi, fo, nhw)
form-themDative = Ar ôl “i” (hi, fo, nhw)
form-their = Meddiannol (ei, eu)
form-theirs = Meddiannol ar ei ben ei hun
form-themself = Atblygol (ei hun, eu hunain)
creation-appearance = Golwg
part-value = { $part }: { $value }
part-build = Corffolaeth
part-build-average = Cyffredin
part-build-slight = Main
part-build-broad = Llydan
part-skin = Croen
part-skin-fair = Golau
part-skin-olive = Olewydd
part-skin-brown = Brown
part-skin-deep = Tywyll
part-hair = Gwallt
part-hair-short = Byr
part-hair-bob = Bob
part-hair-bun = Bynsen
part-hair-none = Dim
part-hair-long = Hir
part-hair-curls = Cyrliog
part-hair-quiff = Cwiff
part-hair-ponytail = Cynffon ferlen
part-build-tall = Tal
part-build-short = Byr
part-build-stout = Boliog
part-build-lanky = Main a thal
part-build-hourglass = Siâp awrwydr
part-build-curvy = Siapus
part-build-petite = Bychan
part-build-willowy = Main a gosgeiddig
part-face = Wyneb
part-face-plain = Plaen
part-face-glasses = Sbectol
part-face-moustache = Mwstás
part-outfit = Dillad
part-outfit-suit = Siwt
part-outfit-overcoat = Côt fawr
part-outfit-dress = Ffrog
part-coat = Lliw
part-coat-charcoal = Siarcol
part-coat-brown = Brown
part-coat-navy = Glas tywyll
part-coat-tan = Lliw haul
part-hat = Het
part-hat-fedora = Ffedora
part-hat-cap = Cap
part-hat-bowler = Het fowler
part-hat-cloche = Het gloch
part-hat-none = Dim
part-accent = Acen
part-accent-red = Coch
part-accent-amber = Ambr
part-accent-teal = Gwyrddlas
part-accent-white = Gwyn
creation-begin = Dechrau arni
creation-done = Wedi gorffen

## Pronouns
## $pronouns is "feminine", "masculine" or "neutral".

pronoun-they = { $pronouns ->
        [feminine] hi
        [masculine] fe
       *[neutral] nhw
    }
pronoun-them = { $pronouns ->
        [feminine] hi
        [masculine] fo
       *[neutral] nhw
    }
pronoun-themDative = { $pronouns ->
        [feminine] hi
        [masculine] fo
       *[neutral] nhw
    }
pronoun-their = { $pronouns ->
        [feminine] ei
        [masculine] ei
       *[neutral] eu
    }
pronoun-theirs = { $pronouns ->
        [feminine] ei heiddo hi
        [masculine] ei eiddo fo
       *[neutral] eu heiddo nhw
    }
pronoun-themself = { $pronouns ->
        [feminine] ei hun
        [masculine] ei hun
       *[neutral] eu hunain
    }

## Controls and language

# The name of this language, in this language.
language-name = Cymraeg
controls-hint = { $input ->
        [touch] Tapiwch i gerdded · Tapiwch rywun i siarad · Llusgwch i edrych o gwmpas · Pinsiwch i chwyddo · Tapiwch yr oriawr i aros · Llyfr nodiadau ac oedi ar y dde uchaf
       *[mouse] Cliciwch i gerdded · WASD neu'r saethau · Cliciwch rywun neu E i siarad · Llusgwch i edrych o gwmpas · Sgroliwch i chwyddo · T i aros · N am nodiadau · Esc i oedi
    }
