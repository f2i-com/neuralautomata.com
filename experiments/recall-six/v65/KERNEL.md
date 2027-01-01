# The 249,073,920-parameter ZIPP decoder

`scale.rs` targets a 14-block causal transformer with width 1,280, 20 heads of width 64, an expansion width of 4,096 and 4,096 token IDs. It retains the released [ZIPP kernels](../../recall-chat/native/README.md) for attention scores and the exponential. The grouped, quantised projection kernel, bounded prefill and package loaders live in the new source. Weights are trained offline. The player uses CPU WebAssembly SIMD and requires neither WebGPU nor a model service.

## How it fits

| Packed format | Downloaded weight bytes | Total WASM linear memory bytes | WASM SHA-256 |
|---|---:|---:|---|
| Grouped four-bit | 132,449,280 | 170,262,528 | `2a7990fbf20a78d873f7625d68735bebe6f5977916bf81b8317ed60939ae5395` |
| Grouped ternary with int8 embeddings | 62,546,944 | 172,752,896 | `bbc3b58cf506498a79cc51c86d3fc27bd0354d87bc0f8667c46ddd92411b87ae` |

Archive sizes include compression, application code and assets. Both decoders have a 256 MiB linear memory ceiling. Browser memory additionally includes the host, downloaded archive, JavaScript heap and runtime overhead.

Both exports retain float32 normalisation vectors. A matrix begins with all its little-endian float32 scales, one for each consecutive group of 128 weights. Four-bit bytes store the even digit first in the low nibble. Subtract eight to recover the signed integer. Ternary digits use −1, 0 or 1 shifted up by one. Each block packs 128 digits into 26 bytes in base three, least significant digit first. The last byte stores three digits with two zero padding digits. The ternary token table alone keeps signed int8 weights and one scale per row.

Four-bit weights remain packed in memory. On startup the ternary loader expands each base-three group into the identical values in nibble representation. A block is fully decoded before an overlapping destination is written. This step preserves the exact ternary integers. It trades download size for startup time. The runtime does not allocate a 996 MB float32 parameter array. Projections expand just one group at a time into SIMD lanes. Up to eight prompt positions reuse a decoded block. Attention remains causal and positions are appended in order.

## Local API

Use a trusted archive and verify both module and model digests. Copy exactly `weights_len()` bytes to `weights_ptr()` before calling `init()` once. A return value of 1 indicates success. Discard a failed instance. Call `reset()` for a new sequence. `step(id,position,want_logits)` retains the compact decoder ABI. For prompt prefill write unsigned 32-bit IDs to `tokens_ptr()` and call `prefill(count,want_logits)`. Each call appends those IDs at the next position. The entire sequence must fit in 256 positions. Both call types return zero for cache-only work or a pointer to 4,096 float32 scores for the last position. Negative results signal an invalid request. `greedy()` returns the best allowed token when scores exist.

## Rebuild and check

The measured build used Rust 1.92.0, Node 24.19.0 and Python 3.11.6 with PyTorch 2.11.0. Run from the repository root with the `wasm32-unknown-unknown` target and new output directories.

```powershell
Push-Location 'experiments/recall-six'
foreach ($arm in 'large','ternary') {
  rustc --edition=2021 --crate-type=cdylib --target=wasm32-unknown-unknown --cfg $arm -C opt-level=3 -C target-feature=+simd128 -C panic=abort -C link-arg=--max-memory=268435456 -C strip=symbols v65/scale.rs -o "v65/$arm/recall.wasm"
}
Pop-Location
$v = 'experiments/recall-six/v65'
foreach ($arm in 'large','ternary') {
  python -B "$v/scale-check.py" "$v/$arm" "checks/65/parity-$arm"
  node "$v/scale-limits.mjs" "$v/$arm"
}
```

`scale-check.py` independently unpacks the chosen checkpoint with NumPy. It uses the project's float32 PyTorch forward pass to generate a reference for every prefix of one fixed, 31-token probe. `scale-check.mjs` then scores every prefix in Node WASM and compares both single calls and blocked prefill. Mixed prefill and step execution and full blocked prefill each matched all 4,096 final logits of the single-step path bit for bit. Bounds checks covered 256 positions, rejection of overflow and malformed input IDs, cache reset, four invalid scales and two invalid ternary encodings.

| Trained checkpoint | Greedy matches | Scores compared | Largest absolute error |
|---|---:|---:|---:|
| Four-bit | 31/31 | 126,976 | 0.00000954 |
| Ternary post-training control | 31/31 | 126,976 | 0.00001383 |
| Ternary quantisation-aware training | 31/31 | 126,976 | 0.00000954 |

The post-training ternary control uses the same decoder as the quantisation-aware candidate. Run the Python command on its separate model directory to reproduce the middle row. Maximum-length tests ran on the two packaged candidates. These are numerical and interface checks on sampled inputs. The conversational benchmarks assess answer quality separately.

Use the exact relative Rust source path above. A longer source path changes embedded file names and therefore the digest. Both modules reproduced byte for byte from the documented working directory.
