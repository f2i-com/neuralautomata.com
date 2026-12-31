# Recall for SoftN

The standalone WebAssembly module uses Zipp's SIMD matrix multiplication and exponential function with the Recall 6 int8 export. It has no imports or allocator. Each instance holds one sequence of up to 256 tokens. The checked build uses 214,499,328 bytes of linear memory, including the key/value cache, and requires SIMD support.

## Interface

1. Instantiate `recall.wasm`. Write all 50,050,848 bytes of `../recall.bin` into exported memory starting at `weights_ptr()`. Use the trusted checkpoint from the same release. The upload area is part of the expanded model. Writing it after initialization corrupts the model.
2. Call `init()` once. Success returns 1. A negative result indicates invalid scales or a duplicate call. Initialization expands per-row weights in place. Input scales are little-endian float32, followed by signed int8 matrix values. Normalization vectors stay float32.
3. Call `reset()` before each new prompt. This clears the cache and current logits, preserving the loaded parameters.
4. Call `step(token, position, need_logits)` in order from position 0 to 255. Token IDs run from 0 to 4095. With the last argument zero the step returns zero and fills the cache. A nonzero flag also computes the readout and returns a byte address for 4096 float32 logits. Read this array before the next step. Negative return values signal errors.
5. For greedy generation, `greedy()` returns the highest scoring allowed token. IDs 0, 1, 2 and 4 are excluded. ID 3 ends a reply. Ties favour the smaller ID. With no current logits it returns −1.

## Rebuild and check

The checked build used Rust 1.92.0 with the `wasm32-unknown-unknown` target. Run these commands in this directory with the model and Python parity vectors from `../export.py --reference` in the parent directory.

```powershell
rustc --edition=2021 --crate-type=cdylib --target=wasm32-unknown-unknown -C opt-level=3 -C target-feature=+simd128 -C panic=abort -C link-arg=--max-memory=268435456 -C strip=symbols recall.rs -o recall.wasm
node check.mjs
```

The check covers all 65,536 reference logits and 16 greedy choices, maximum length, invalid inputs, reset, tie handling and memory use. Its timing measures execution in Node. The host's data transfer and UI overhead are separate.

## Source

[Zipp kernels at f229409](https://github.com/f2i-com/zipp.org/tree/f229409374e4beab961f139ebf79d2262b1ae05c/crates/zipp-wasm/rust/zipp-kernels/src) are licensed under [Apache 2.0](LICENSE). The local `zipp.rs` extracts the SIMD transposed matrix panel from `lib.rs` (Git blob `ac620c7a1d43d89a5b9470ff2f1c03d0d0d5b454`) and the exponential and its dependencies from `math.rs` (blob `7634591886b16eee973690ed7bad93c94364e619`). Only the panel's visibility and module structure changed. This avoids linking unrelated quantization formats. The remaining decoder, rotary angles, in-place loader, cache and SoftN entry points are in `recall.rs`.
