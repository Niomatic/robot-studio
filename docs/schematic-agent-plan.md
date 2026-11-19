# The schematic for agents — plan (brief 193)

The owner's question (2026-11-19): what the Schematic place still lacks so that an agent, through MCP, can design any board —
place, arrange, check, route, and work with what the software works out itself — while the window stays minimal. The agent's
side matters most; the person's side gains almost nothing visible.

Where it stands: an agent can already *edit* everything (48 schematic tools: parts, nets, wires, buses, units, notes, frame,
symbols, design blocks, KiCad parts, KiCad's ERC). What it lacks is to **see and judge** a sheet as a person does, to say a whole
page **in one step**, and to be told what the design **means** electrically. Four steps, in this order.

## The rule every step keeps (the owner, the same day)

Each extra capability is a **set of small modules behind one interface, in one list**: a check of a sheet is one file that
implements `SheetRule` and one line in `SHEET_RULES`; an electrical review rule will be one file and one line in its own list. No
long classes, no switch over kinds in a central function: what reads a rule reads the interface. New rules are added later without
touching the code that runs them, the MCP tools or the window.

## A — the agent's loop: write, look, mend

| | What | State |
|---|---|---|
| A1 | **A page in one call.** `write_schematic_page`: parts (new ones by module, with a key of the agent's own to name their pins in the same call; existing ones placed or moved), connections, no-connect flags and removals, applied as one Undo step — or with `preview` only worked out, never stored: what would change and how the page would read. | Built |
| A2 | **Placed by what it connects to.** A part given no place is put by its connections: a part between two signals lies between their pins, turned to lie along them; a part on one signal stands beside that pin; supplies do not pull. The nearest free grid place where it covers nothing and touches nothing. | Built |
| A3 | **How the page reads, as findings and numbers.** `review_schematic_sheet`: symbols that overlap or crowd, a wire through a symbol, detours and many bends, crossings, pins resting on what they are not joined to, symbols outside the frame — each with where it is and what it names; and the page's numbers (symbols, wires, labels, crossings, bends, wire length). Rules are modules (`core/sheetReview/rules`). Given with every write. | Built |
| A4 | **The page as a picture.** A sheet (or a region of it) rendered to an image through MCP without opening a window, for agents that look. | Not built |

## B — the electrical review (the software works out, the agent decides)

Facts beyond KiCad's ERC, as a second list of rule modules: the voltage of every net followed from its supply; a 3.3 V output into a
5 V input (and back); an I²C bus without its pull-ups; a supply pin without decoupling; a capacitor rated below its net; the current
of each rail against its regulator; required pins left open (EN, BOOT). Needs pin data the modules do not hold yet (the voltage an
input tolerates, a pin's logic level). Shown in the window in the same Check panel as KiCad's ERC — no new control.

## C — the agent proposes, the person decides

An agent's change offered as a suggestion: drawn faint on the sheet, one small badge ("2 suggestions"), accepted or refused whole.
The schematic's list of what agents changed, and an agent's step undone as one.

## D — what any board needs

Standard symbols of semiconductors (diode, LED, Zener, BJT, MOSFET, crystal, fuse, switch, ferrite) and their library packages;
manufacturing data on a part (MPN, maker, alternates, DNP and assembly variants); linked repeated blocks (channels that stay one
design); later, SPICE simulation on ngspice (KiCad's own) for analog circuits.
