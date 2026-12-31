# Relay brain

Send one signal into a three-layer circuit. Switch off a bridge or cut a relay to see whether the signal takes a longer route or stops short of the motor. The names sensor and motor mark the two endpoints. The circuit uses fixed local rules and has no trained weights.

Open `index.html` directly or load `relay.softn` in a SoftN v2 host. Both use the same self-contained script. The SoftN app uses its host's ZIPP sandbox, requests no permissions and fetches no external resources.

## Try it

1. **Step through the first bridge.** Choose Reset and advance to step 9. Bridge A is holding a buffered input. One more step lets its receiving relay fire.
2. **Watch the full route.** Press Play. The motor first responds at step 34. The bright trace connects the relays that delivered the first arriving signal.
3. **Disconnect A.** The signal goes by B and arrives at step 56. Switch off B as well and even a perfectly timed signal cannot cross the gap.
4. **Test the clock.** Restore A, turn off Take turns lighting up and compare the new reading with 34.
5. **Test a relay.** Tap a dot to cut or restore that site. On a keyboard, focus the drawing, use the arrow keys to cycle through the wired sites, and press Enter or Space to toggle a relay. The two endpoints are fixed.

A change to the circuit starts a fresh trial. Reset restores the original wiring and pauses at step zero. With reduced motion enabled the first completed trace is shown immediately. The Step and Play controls remain available.

## Rule and measurement

The lattice measures 11 × 7 × 3. Exactly 102 of its sites are wired by 103 bidirectional nearest-neighbour links. Signal travel uses only the explicit links. Overlapping projections in the drawing have no effect on connectivity.

Each cell can fire once per trial. The sensor fires at step zero. During a step, a cell that just fired offers a write to each unvisited neighbour. A recipient keeps its first sender in a buffer. Only after all offers have been collected can any recipient fire. This prevents a signal from moving two hops in a single step. The first sender also supplies a pointer for tracing the route. When several offers tie, the wiring order breaks the tie.

With alternating phases enabled, only sites whose x + y parity matches the step parity can fire. A planar hop changes parity and takes one step. A vertical hop preserves parity, so its destination must wait one more step. With the gate disabled every hop takes one step. Each trial stops when the motor fires or the circuit has no new activity and no pending writes.

| Direct A | Outer B | Alternating | All phases | Single cuts disabling the motor |
| --- | --- | ---: | ---: | ---: |
| On | On | 34 | 32 | 19 / 100 |
| On | Off | 34 | 32 | 29 / 100 |
| Off | On | 56 | 54 | 51 / 100 |
| Off | Off | No route | No route | Already disconnected |

For the last column we cut each of the 100 non-endpoint relays once, resetting the circuit between trials. Both schedules give identical disconnection counts. In the last row disconnection persists for all cuts. These values describe this particular wiring. The model makes no biological or intelligence claims.

The [measurements](measurements.csv) include the arrival time for intact cells at each bridge and clock setting, with −1 indicating no arrival. The remaining columns show the stopping step, how many cells fired, the number of hops in the traced route, and the separate count of unsuccessful single cuts.

## Build and verify

From this directory, use Node.js 22 or newer and Python 3.

```sh
node test.mjs
python pack.py
python verify.py /path/to/softn.com/packages/@softn/container/dist/runtime --screenshots checks
```

The Node test compares the simulation with an independently computed weighted shortest path for all 808 configurations and checks the recorded CSV. Run `node test.mjs --record` to regenerate it after an intentional change.

The packer bundles `network.mjs` and `ui.js` into `relay.js`, then creates a deterministic SoftN archive containing the HTML, CSS, script, icon and licensed Geist font. The last command needs Python Playwright, Chrome and the local SoftN container runtime. It checks both the standalone page and a mounted SoftN app, including mouse, touch, keyboard editing and the buffered handoff on step 9. The screenshot argument is optional.
