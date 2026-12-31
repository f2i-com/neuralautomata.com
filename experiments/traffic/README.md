# Two pulses on a shared circuit

When does a second route help? Send A and B through a narrow shared trunk, give one an independent outer route, or send copies on both paths. This is a synchronous cellular automaton with explicit directed links, fixed routes and a recovery timer. It has no learned weights.

## Try these timings

1. Send both pulses on Direct at the same time. They reach the first common relay at step 6. With two simultaneous requests and no priority, neither gets through.
2. Set recovery to three steps. Delay B by three steps. A reaches its motor on step 24. B encounters the relay while it is still recovering and is lost.
3. Delay B by four steps. Both can now use the shared trunk, giving arrivals at 24 and 28.
4. Set the delay back to zero. Choose Direct for A and Outer for B. Their first arrivals are 24 and 32. This uses 58 firings.
5. Send both on Both. The direct copies collide and both outer copies arrive on step 32. That costs 70 firings. In this case a carefully chosen pair of separate paths is faster and cheaper than duplicating both signals.

## How the circuit works

The 25 × 15 drawing contains 87 addressable sites. An edge is one step, including a diagonal. Direct uses 24 edges per pulse. Both direct paths share 13 consecutive sites. Each independent outer path has 32 edges. They share no sites with the other signal's routes. A pulse sent on both of its routes makes one copy at the branch. The paths reconnect three edges before its motor.

Each step reads the entire previous frontier before committing new firings. A site can accept at most one distinct signal. Two simultaneous requests from A and B are both dropped. A request during recovery is also dropped. Failed attempts do not extend recovery. A relay that fires on step t is unavailable on the next R steps, so its first free step is t + R + 1. With the recovery set to zero it is available on the next step.

A motor records the first arrival of its own signal. Later copies still consume work, even when they cannot increase the delivered count. With recovery eight, the outer copy reaches the rejoin exactly eight steps behind a successful direct copy and is rejected. That is a dropped copy and a successful delivery. A single rejected pulse with no surviving copies counts as a failed delivery.

ZIPP GPU Lab evaluates both proposal fields using the selected incoming addresses, tests collisions and refractory state, and computes the next two frontiers, relay timers and drop masks. The portable implementation uses the same local decision in JavaScript. The nine-way comparison uses the portable implementation so it can be displayed before the live simulation finishes.

## Comparing the policies

We swept every delay from 0 through 12 and every recovery from 0 through 8 for every route pair. Each setting starts from an idle network. There are 117 timing settings and 234 individual signals per row.

| A | B | Both delivered out of 117 | Individual deliveries out of 234 | Mean steps to delivery | Mean firings per trial |
| --- | --- | ---: | ---: | ---: | ---: |
| Direct | Direct | 72 | 180 | 24.00 | 41.23 |
| Direct | Outer | 117 | 234 | 28.00 | 58.00 |
| Direct | Both | 108 | 225 | 25.60 | 70.09 |
| Outer | Direct | 117 | 234 | 28.00 | 58.00 |
| Outer | Outer | 117 | 234 | 32.00 | 66.00 |
| Outer | Both | 117 | 234 | 28.00 | 86.56 |
| Both | Direct | 72 | 189 | 24.38 | 69.82 |
| Both | Outer | 117 | 234 | 28.00 | 86.56 |
| Both | Both | 117 | 234 | 25.85 | 98.68 |

Delivery latency is measured from each signal's own dispatch time and averaged over successes only. The two direct routes appear fast partly because lost signals are excluded. The route pairs that always deliver both are the clearest comparison. Duplicating both pulses saves 2.15 steps on average compared with splitting them across separate routes, at the cost of about 70% more firings. A firing is a unit of simulated work. We do not measure electrical energy.

These are exhaustive results for one circuit with a symmetric collision rule and no retry queue. A design that grants priority, buffers one pulse, shifts the launch order or changes the wiring may give different answers. Only B is delayed here, which is why exchanging A and B can change delivery counts.

## Measurements

[Download the CSV](measurements.csv). Each row is one timing and route combination.

* `first_a` and `first_b` are absolute step numbers. A launches at step 0 and B at `delay_b`. A value of −1 indicates no arrival.
* `delivered` counts distinct signals received and `failed` counts undelivered signals. Their sum is two.
* `deliveries_per_step` divides successful deliveries by 44, a common observation window ending at the final possible arrival. This fixed denominator avoids rewarding a trial for ending early because both signals were lost. It describes one isolated pair per window. It does not measure steady-state capacity.
* `firings` includes sensor and motor activity and work done by copies. `collisions` counts shared sites where two incoming requests lose together. `cooldown_drops` counts individual requests rejected during recovery.
* `last_step` is when the final active copy reaches its motor or is dropped. A redundant copy may still be travelling after both first arrivals have been recorded.

## Reproduce

From this folder, run `node test.mjs` using Node.js 22 or newer. The test compares every step of 1,053 trials with the portable implementation on both ZIPP WebAssembly and JavaScript. It separately predicts arrival, failure, collision, work and termination from the path lengths and the relative start times. It also checks the shared segment, the isolation of the outer paths and a reset during an asynchronous step.

Run `node test.mjs --record` to replace the CSV with the checked WebAssembly measurements after an intentional rule change.
