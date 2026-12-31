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

## Watch and reset
## $start is the clock time each loop begins, such as "23:00".

wait-title = Aros tan…
cancel = Canslo
reset-title = Mae'r oriawr yn tician
reset-body = Mae'r noson ar ben. Weindiwch yr oriawr ac mae'n { $start } eto, a chithau'n cofio popeth.
wind-watch = Weindio'r oriawr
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
notebook-conclusions = Casgliadau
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

## Talking
## $person is a name, $label is something the detective can say and $minutes is how long saying it takes.

talk-to = Siarad: { $person }
goodbye = Hwyl fawr
option-cost = { $label } · { $minutes } mun

## Placeholder scene

# The name of this language, in this language.
language-name = Cymraeg
controls-hint = { $input ->
        [touch] Tapiwch i gerdded · Tapiwch rywun i siarad · Llusgwch i edrych o gwmpas · Pinsiwch i chwyddo · Tapiwch yr oriawr i aros · Llyfr nodiadau ac oedi ar y dde uchaf
       *[mouse] Cliciwch i gerdded · WASD neu'r saethau · Cliciwch rywun neu E i siarad · Llusgwch i edrych o gwmpas · Sgroliwch i chwyddo · T i aros · N am nodiadau · Esc i oedi
    }
