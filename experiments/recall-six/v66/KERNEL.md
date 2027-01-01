# The Recall 6.6 ZIPP ternary decoder

[How to try the player](PLAYER.md) · [Training and results](README.md) · [Rust source](scale.rs) · [Paired timing script](kernel-bench.mjs)

The direct decoder keeps the model's original 62,546,944 bytes in WebAssembly memory. It uses those bytes to select signed sums of activations during inference. This keeps the SoftN weight format compatible with the 6.5 ternary model. The full 249,073,920-parameter network still runs locally in a single WebAssembly SIMD module. It uses no GPU, remote service or additional model.

## How a byte selects a sum

Each matrix row has groups of 128 weights. The group has one FP32 scale, 25 bytes carrying five base-three digits each, and one byte carrying three digits. Each digit represents −1, 0 or +1. The least significant digit selects the first activation. The two unused most significant digits of the last byte must be zero.

A group of five activations has only 243 possible signed sums. Begin with the table containing zero. For each successive activation `x`, extend the previous table `S` with the three consecutive ranges `S − x`, `S` and `S + x`. The weight byte indexes the completed table directly. For example, base-three digits 2, 0 and 1 in input order produce byte 11, which gives the first activation minus the second, ignoring the third.

The decoder builds 25 full tables and one 27-entry table for a 128-value input group. All output rows use the same tables. One row combines 26 lookups then multiplies the sum by the learned group scale. The table storage is temporary. Each table reserves 256 slots so a byte always stays in bounds. The per-group scratch table uses 26,624 bytes in scalar operation or 106,496 bytes when processing four input positions in SIMD lanes.

The 6.5 decoder converted all ternary weights to nibbles during initialization. It later expanded nibble panels to FP32 while computing. The direct decoder validates the original packed stream and leaves the bytes unchanged. It performs true ternary signed sums for linear projections, including the readout. The int8 embedding, normalizations, group scales, rotary position encoding, attention and residual arithmetic still use ordinary numerical operations. This software kernel does not require a dedicated ternary instruction.

[ZIPP's SIMD matrix panel and exponential](../../recall-chat/native/README.md) still score and normalize attention. The new code processes up to four consecutive prompt positions together with strictly causal attention and a 256-position key/value cache. One-token decoding uses scalar lookup tables. Both paths preserve the same reduction order. The different accumulation order relative to 6.5 or FP32 PyTorch can produce small score differences.

## Memory

| Metric | 6.5 expanded | 6.6 direct |
|---|---:|---:|
| Packed checkpoint | 62,546,944 B | 62,546,944 B |
| Linear memory per decoder | 172,752,896 B | 100,335,616 B |
| Linear memory in MiB | 164.75 | 95.69 |

The saving is **72,417,280 bytes, or 41.9%**, for one decoder. This measures the initialized WebAssembly memory buffer. The browser also uses memory for the container, font, scripts, archive, transfers and runtime. A lower linear memory figure alone does not establish a matching reduction in the browser's resident memory.

## Paired measurements

The Node benchmark runs one decoder at a time. It loads one unchanged file into each engine, warms both with 16- and 32-token inputs, then alternates decoder order over four rounds at each input length. Each prompt is followed by eight fixed next-token IDs, with logits requested at every step. This prevents a shorter generated answer from receiving credit for a faster kernel. Each prefill median covers four calls per engine. Each decode median covers 96 single-token calls per engine. The initialization figure is one observation after upload. It excludes module compilation and the model copy. Four additional real greedy generations provide a separate agreement check.

Windows x64, AMD Ryzen 9 9950X3D, Node 24.19.0, V8 13.6.233.17. CPU workload varied because other local experiments were running. These are descriptive timings on this host. They exclude the reader, memory, interface, network and application overhead. Browser measurements appear separately in the [player guide](PLAYER.md).

| Weights | Operation | 6.5 expanded, ms | 6.6 direct, ms | Speed ratio |
|---|---|---:|---:|---:|
| 6.5 ternary | Initialize | 451.22 | 7.38 | 61.1× |
| 6.5 ternary | Prefill 16 | 467.06 | 101.01 | 4.62× |
| 6.5 ternary | Prefill 64 | 1,893.89 | 384.62 | 4.92× |
| 6.5 ternary | Prefill 160 | 4,698.76 | 1,081.85 | 4.34× |
| 6.5 ternary | Next token | 63.20 | 16.80 | 3.76× |
| 6.6 learned | Initialize | 482.95 | 9.35 | 51.66× |
| 6.6 learned | Prefill 16 | 504.34 | 125.56 | 4.02× |
| 6.6 learned | Prefill 64 | 1,965.38 | 480.55 | 4.09× |
| 6.6 learned | Prefill 160 | 5,268.79 | 1,462.90 | 3.60× |
| 6.6 learned | Next token | 61.85 | 24.06 | 2.57× |

For each checkpoint, both kernels agreed on all 108 greedy choices along the fixed streams and all four separately generated conversations. The 108 observations include repeated timing runs. They measure parity on three distinct input lengths.

## Numerical and boundary checks

The independent CPU check explicitly unpacks each base-three coefficient into a dense FP32 PyTorch model. It scores one 256-token sequence with all 4,096 logits at every position. This is 1,048,576 scores for each checkpoint. The test compares the permitted greedy token at every prefix and verifies that single-step, full prefill, partial prefill plus one step, and nine uneven chunks give identical WebAssembly logits at matched endpoints. It hashes the packed model before and after initialization.

| Checkpoint | Matched greedy decisions | Maximum absolute logit error |
|---|---:|---:|
| 6.5 ternary | 256/256 | 0.00002098 |
| 6.6 learned | 256/256 | 0.00001287 |

The separate limits check covers unsupported lengths, the final legal index, invalid token IDs, four malformed scales, four malformed trit bytes, reset and an unchanged model after all 256 positions. A synthetic operator test runs on the actual compiled module, with a controlled identity path and explicit signed sums in JavaScript. Every full byte code and every three-trit tail code occurs in every corresponding byte position of each of the ten input groups. It checks 16,384 scalar and 16,384 SIMD logits exactly. These checks sample a finite set of inputs. They cannot guarantee that every possible near-tie will produce identical text.

## Rebuild and verify

Use Rust 1.92.0 with the `wasm32-unknown-unknown` target. The source path embedded by the compiler matters for byte-identical builds. From the website repository root, run these commands with a new output directory.

```powershell
Push-Location experiments/recall-six
rustc --edition=2021 --crate-type=cdylib --target=wasm32-unknown-unknown -C opt-level=3 -C target-feature=+simd128 -C panic=abort -C link-arg=--max-memory=268435456 -C strip=symbols v66/scale.rs -o v66/recall.wasm
Pop-Location
$v='experiments/recall-six/v66'
$d='checks/66/kernel'
New-Item -ItemType Directory -Path $d -ErrorAction Stop
node "$v/trit-test.mjs"
foreach ($arm in 'old','final') {
    $model = if ($arm -eq 'old') { 'experiments/recall-six/v65/ternary' } else { $v }
    python -B "$v/scale-check.py" $model "$d/$arm-cpu"
    node "$v/scale-limits.mjs" $model
    node "$v/kernel-bench.mjs" $model "$d/$arm-paired" 4
}
```

| Asset | SHA-256 |
|---|---|
| Direct module, rebuilt twice | `0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097` |
| Prior ternary module | `bbc3b58cf506498a79cc51c86d3fc27bd0354d87bc0f8667c46ddd92411b87ae` |
| Prior checkpoint | `f1cab0ce47653d33dd2e62a3f17c68024d4cba714e076b60c4b7ce5085ee3572` |
| 6.6 checkpoint | `22e3b50e9102d4e8b58751a43c892015244287de66e7167799f15507d430522b` |
