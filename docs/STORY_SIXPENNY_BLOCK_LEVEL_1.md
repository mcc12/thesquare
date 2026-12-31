# The Sixpenny Block: Level 1

Status: **first draft, everything here is open to change.** Contains spoilers. Systems are described in [TECHNICAL_SPEC.md](TECHNICAL_SPEC.md).

## Setting

The Sixpenny Block, a single city block in an unnamed American city, a Saturday in October 1932. Prohibition is in its last year and everyone can feel it. Money made from bootlegging is about to dry up, and the people who live on it are getting desperate.

**Tone:** noir, grounded and melancholy, with one impossible thing in it: the loop.

## The detective

**Created by the player**, who chooses name, pronouns and appearance. These notes say "the detective"; game text uses `{detectiveName}` and pronoun placeholders.

The detective is a private investigator, hired by an anonymous note: *"Be at Flynn's Diner at eleven. Somebody's going to die."* A broken pocket watch, once their late partner's, ticks once when the night is over (midnight, unless the criminals are delayed) and puts them back at the diner counter at 11:00, remembering everything. Nobody else does.

**Writing guidance:** English is the source text; every line also needs German and Welsh versions, which may phrase things differently. Never assume the detective's gender or looks. Prefer "Detective" or the name over "sir" or "ma'am", or use an address placeholder. NPCs react to what the detective does, not to who the player made.

**Long-arc mysteries (unresolved in Level 1):** Who sent the note? Why does the watch work now? The handwriting on the note looks uncomfortably like the detective's own.

## Level 1: "Last Call"

**The crime:** at 11:56 PM a bomb hidden in a beer barrel destroys the speakeasy under Moretti's Barbershop.

**Who and why:** rival bootlegger **Dutch Keller** (never appears on the block) wants Moretti's territory before the trade ends. His man **Lou Kessler** plants the bomb. **Officer Doyle** takes money from both sides to look the other way.

**The twist:** Doyle believes Keller only means to smash the stock. He doesn't know there's a bomb. Proving it to him can turn him.

## The block

| Place | Notes |
| --- | --- |
| Flynn's Diner | Corner spot, loop start, window onto the street |
| Moretti's Barbershop | Front business; back stair to the cellar |
| The speakeasy | Cellar beneath the barbershop |
| The alley | Cellar hatch, delivery point |
| Tenement | Mrs. Pruitt's window overlooks the alley; Vivian rents a room |
| Zielinski's Pawn | Sells clocks, tools, secrets |
| Newsstand | Mickey's post |
| Phone booth | Lou's line to Keller |

### Layout

The grey-box map is `src/stories/sixpenny-block/map.ts`, shared by both levels. It is 48 by 34 metres, north at the top. The main street runs along the north and west sides; the alley runs east–west between two rows of buildings.

```
                          north street
     +----------+------------+-----------+-----------+
  w  | Diner    | Barbershop | Pawn      | Shuttered |
  e  | (corner) | (cellar:   |           | store     |
  s  |          | speakeasy) |           |           |
  t  +----------+------------+-----------+-----------+
        the alley                       gate  empty  |
  s  +----------+---------+-------------+     lot    |
  t  | Tenement | Laundry | Boarding    |            |
     |          |         | house       |            |
     +----------+---------+-------------+------------+
```

| Building | Storeys | Inside |
| --- | --- | --- |
| Flynn's Diner | 1 | Dining room with the counter (the loop start) and a window booth; kitchen with a back door to the alley. A ladder in the alley climbs to the flat roof, where Joe works on the sign. |
| Moretti's Barbershop | 2 | Shop; back room with a back door to the alley and the stair down to the speakeasy. |
| The speakeasy | Cellar | Bar and stage; a store room with the barrels, the foot of the back stair and the hatch up to the alley. |
| Zielinski's Pawn | 2 | Shop with a counter; back room with a back door to the alley. |
| Tenement | 4 | Ground floor: hall with front and back doors and the stair, and a flat. First floor: a landing, Mrs. Pruitt's room (its window overlooks the alley) and Vivian's room. Higher floors are closed. |
| Shuttered store, laundry, boarding house | 3, 2, 3 | Closed: no way in. |
| Newsstand kiosk, phone booth | 1 | The kiosk stands on the north pavement in front of the barbershop, with Mickey beside it. The booth is on the west street by the tenement and fits one caller. |

The alley opens onto the west street and has a gate east into the empty lot. Named spots: the fire box on the north pavement, the alley mouth, where the truck parks, and the cellar hatch behind the barbershop.

## Cast

| Name | Role | Wants | Secret |
| --- | --- | --- | --- |
| Sal Moretti | Barber, speakeasy owner | One last good winter | Plans to sell out to Keller and is stalling |
| Vivian Cole | Singer | Train fare out of town | Has been skimming from Sal's till |
| Eddie Marsh | Delivery driver | Finish and get to Rosie | Doesn't know what's on his truck |
| Rosie Flynn | Runs the diner | Keep Eddie out of trouble | Sees everyone, says little |
| Officer Doyle | Beat cop | Money for his daughter's doctor | On two payrolls |
| Lou Kessler | Poses as a telephone repairman | Get paid and get gone | The bomber |
| Agnes Pruitt | Widow at the window | Someone to believe her | Keeps a diary of the alley |
| Mickey | Newsboy, lookout for Sal | Coins | Will sell information to anyone |

## Background residents

People with lives of their own and no part in the plot. Some carry useful things or saw something; some only look suspicious. The game never says which is which.

| Name | Their own business | Hour (undisturbed) | Useful to the detective | Noise |
| --- | --- | --- | --- | --- |
| Joe Lucca | Electrician fixing the diner's sign | 11:00 diner roof; 11:30 coffee; 11:45 goes home | **Wire cutters**; knows real repairmen don't work this late without tools | Climbs about with a bag near the wires |
| Emil Weiss | Watch repairer delivering a mantel clock | 11:10 leaves shop bench; 11:25 waits at newsstand; 11:50 gives up | Can tell what kind of clock Lou bought | Carries a ticking parcel |
| Walt Henderson | Amateur photographer | 11:05 to 11:40 shoots the street from several corners | **Flash camera** for photo proof | Lurks and hides from Doyle |
| Nora Quinn | Switchboard operator coming off shift | 11:20 arrives; 11:30 diner; 11:50 bed | How to place a call that sounds long-distance | Whispers about "the boss" (hers) |
| "Professor" Amos Bell | Drinker hunting for the speakeasy | Wanders all hour; 11:35 at the alley | **Hip flask** to trade; now and then saw something real | Confident, mostly false stories |
| Ruth Abernathy | Walking her dog, Biscuit | Circuits the block every 15 minutes, waiting at the newsstand in between | Biscuit barks at Lou; **dog treats** | Gossips about everyone |
| Otto Brandt | Night janitor | 11:00 pawn shop; 11:15 tenement; 11:40 newsstand | **Ring of keys** | Lets himself into back doors |
| Hattie Greene | Seamstress delivering a dress | 11:10 tenement; 11:30 waits for Vivian; 11:45 leaves | Knows Vivian's travel plans | Asks after a man who owes her money |

These are draft names and timings.

## Undisturbed timeline

This is what happens if the detective does nothing. It is the baseline the simulation must reproduce. The hour plays in 10 real minutes (1 game minute = 10 seconds).

**Delays:** Lou's steps follow from one another, and the bomb's timer is set for 42 game minutes when he plants it. Delaying him *before* the swap pushes back the explosion and the reset; delaying him afterwards does not stop the timer.
| Time | Event |
| --- | --- |
| 11:00 | The detective at the diner. Sal closes the barbershop. |
| 11:05 | Lou buys an alarm clock at the pawn shop. |
| 11:08 | Vivian leaves her room and heads to the speakeasy. |
| 11:10 | Eddie's truck drives in from the west and parks in the alley. |
| 11:12 | Eddie goes to the diner for coffee with Rosie. |
| 11:13 | Doyle takes up position at the mouth of the alley. |
| 11:14 | Lou swaps one barrel on the truck for the bomb. It has a chalk X. |
| 11:18 | Eddie returns to the truck. |
| 11:20 | Eddie rolls the barrels down the hatch. |
| 11:25 | Eddie returns to the diner. Lou goes to the phone booth. |
| 11:30 | The speakeasy opens. Vivian sings until 11:45. |
| 11:38 | Doyle collects Sal's envelope at the back stair. |
| 11:45 | Doyle walks off the block early. |
| 11:47 | Vivian takes the till money and argues with Sal. |
| 11:52 | Mrs. Pruitt comes down to complain about the noise and is ignored. |
| 11:56 | **Explosion.** |
| 11:56–12:00 | Aftermath: Lou is seen at the phone booth, survivors talk, late clues surface. |
| 12:00 | The watch ticks, 4 minutes after the blast. Reset. |

## Clues

| Fact to learn | Ways to learn it |
| --- | --- |
| It's a bomb in a barrel | Witness the blast from the cellar stair; examine the debris; ticking near the barrels |
| Which barrel | Watch the swap; spot the chalk X; Mrs. Pruitt's diary |
| When the swap happens | Watch the alley; Mrs. Pruitt; Mickey, for a price |
| Lou is the bomber | Pawn receipt for the clock; no tools in his "repair" bag; overhear his call |
| Doyle is paid twice | Follow him; Vivian; match the two envelopes |
| Doyle doesn't know about the bomb | Overhear him asking Lou "Just the stock, right?" |

## Ways to stop it

Winning needs **both**: the speakeasy crowd is saved, **and** Lou is caught with evidence. Saving lives alone still resets.

The player mixes **any one way of stopping the bomb** with **any one way of catching Lou**.

### Stop the bomb

| Method | How | Catch |
| --- | --- | --- |
| Stop the swap | Before 11:14, keep Eddie with his truck | Doyle must be moved off the alley |
| Switch it back | Pull the chalked barrel before 11:20, dump it safely and chalk a full one as a decoy | Without a decoy, Lou notices and sets a fire |
| Defuse it | Wire cutters from the pawn shop or Joe Lucca, then into the cellar | Get in using Otto's keys, Vivian's help or Sal's trust |
| Carry it out | Persuade Eddie to help haul it to the empty lot | Needs proof for Eddie |
| Empty the room | Convince Sal with proof, have Vivian warn the crowd, or get Amos to shout "Raid!" in return for filling his hip flask | Sal may go back for his cashbox |

### Catch Lou

| Method | How | Evidence |
| --- | --- | --- |
| Turn Doyle | Show him proof before 11:45 | Pawn receipt or Mrs. Pruitt's diary |
| Picture it | Photograph the swap with Walt's camera, then call the precinct with Nora's help | The photograph |
| Fake call | Pose as Keller, lure Lou to the cellar and lock him in with Otto's keys | His tool bag and the receipt |
| Box him in | Jam the phone booth door while he calls, and summon the precinct | Overheard call, confirmed by a witness |
| Public accusation | Name him in front of Sal and the crowd, with Ruth's dog barking at him | Receipt and a witness to the swap |

### Examples

- **The quiet way:** switch the barrel back, photograph Lou, and never speak to Sal.
- **The honest way:** convince Doyle and let him handle Lou while you clear the room.
- **The con:** defuse the bomb, then fake Keller's call.

These are the designed methods. The game checks what is true at the end, not which route was taken, so other combinations that work also count.

Built so far, every method in both tables, in these forms. Each needs the matching clues in the notebook first.

| Method | As built |
| --- | --- |
| Stop the swap | Warn Eddie. Doyle moves him along unless Mickey has drawn Doyle off or Doyle has been turned. |
| Switch it back | Before the barrels go down, tell Eddie, with the diary's account. Choose whether he marks a decoy or just dumps the barrel. |
| Defuse it | Borrow Joe's cutters, open the padlocked cage (Otto's keys, Vivian or Sal) and stand by the barrels for a game minute. |
| Carry it out | Show Eddie you hold the diary page or receipt, once the barrel is in the cellar. |
| Empty the room | Sal (with proof), Vivian (with proof, while she sings) or Amos (once the speakeasy is open). |
| Turn Doyle | Show him the diary page or Lou's pawn receipt, or tell him what Vivian knows about his two envelopes. |
| Picture it | Borrow Walt's camera, watch the swap, then ask Nora to call the precinct. |
| Fake call | With Otto's keys, the receipt and the overheard call, ask Nora to ring the booth. |
| Box him in | With the diary page, ask Nora while Lou is on the telephone. |
| Public accusation | With the receipt and Ruth's dog treats, tell Sal. Biscuit follows Ruth and barks at Lou. |

Removing the barrel with no decoy (dumping or carrying it out) makes Lou notice and set a fire in the cellar. Stand by it to smother it within six game minutes, or clear the room.

Not built: the pistol in Lou's bag, which belongs to the Level 2 perils.

## Who can die in a winning night

Three people can be lost while the level is still won. These shape [Level 2](STORY_SIXPENNY_BLOCK_LEVEL_2.md).

| Person | Dies if... | Saved by... |
| --- | --- | --- |
| Sal | The room is cleared but the bomb is still there at 11:56: he goes back for his cashbox | Defusing or removing the bomb, or holding Sal outside |
| Vivian | Lou is still free at 11:50, when she leaves through the alley with the till money and sees him | Catching Lou first, or keeping her out of the alley |
| Eddie | He is nearby when the armed Lou is cornered, and tackles him | Keeping Eddie away, or taking the pistol from Lou's bag |

When the level is won, the player chooses to **let the night end**, making the outcome permanent, or **wind the watch** and try again.

## When the criminals push back

| If the detective... | Then... |
| --- | --- |
| Loiters in the alley at 11:14 | Doyle moves them along; a detective who resists is cuffed until the loop ends |
| Warns Sal without proof | Sal has them thrown out and barred |
| Is spotted watching Lou | Lou delays, then carries the bomb down the back stair himself at 11:35 |
| Removes the barrel | Lou notices on his phone call and sets a fire instead |

## Character threads (optional)

- **Vivian:** help her get her fare and she leaves before the blast, and gives up what she knows about Doyle.
- **Eddie and Rosie:** keeping Eddie at the diner changes the delivery, with mixed results.
- **Mrs. Pruitt:** be the first person to listen to her and she hands over the diary's secrets.

## Ideas parking lot

- One NPC who seems to remember a previous loop.
- The note's sender appears briefly in the background, only at 11:59.
- The second level on this block is drafted in [STORY_SIXPENNY_BLOCK_LEVEL_2.md](STORY_SIXPENNY_BLOCK_LEVEL_2.md).

## Open story questions

- Is the detective's backstory right?
- Should Keller appear before Level 2?
- Is a bombing the right scale, or would a single targeted murder be more intimate?
- How much should Level 1 reveal about the watch?
