// Apache-2.0. Extracted and adapted from Zipp's zipp-kernels, revision
// f229409374e4beab961f139ebf79d2262b1ae05c, crates/zipp-wasm/rust/zipp-kernels.
// Changes: kept only exp and the transposed SIMD matmul panel, made the latter
// accessible to the local decoder. See README.md for source and license.
use core::arch::wasm32::*;

/// `C[m,n] = A[m,k] @ B[n,k]^T`: one contiguous row of B per output column,
/// which is how a checkpoint stores a linear layer. Four columns at a time,
/// four independent sums, each still in ascending k.
pub unsafe fn matmul_t_panel(a: *const f32, b: *const f32, c: *mut f32, m: isize, k: isize, n: isize) {
    let mut col = 0isize;
    while col + 4 <= n {
        let (b0, b1) = (b.offset(col*k), b.offset((col + 1)*k));
        let (b2, b3) = (b.offset((col + 2)*k), b.offset((col + 3)*k));
        for r in 0..m {
            let ar = a.offset(r*k);
            let mut acc = f32x4_splat(0.0);
            for j in 0..k {
                let w = f32x4(*b0.offset(j), *b1.offset(j), *b2.offset(j), *b3.offset(j));
                acc = f32x4_add(acc, f32x4_mul(f32x4_splat(*ar.offset(j)), w));
            }
            v128_store(c.offset(r*n + col) as *mut v128, acc);
        }
        col += 4;
    }
    while col < n {
        let bc = b.offset(col*k);
        for r in 0..m {
            let ar = a.offset(r*k);
            let mut sum = 0.0f32;
            for j in 0..k { sum += *ar.offset(j) * *bc.offset(j); }
            *c.offset(r*n + col) = sum;
        }
        col += 1;
    }
}

const LN2_HI: f64 = 6.93147180369123816490e-01;
const LN2_LO: f64 = 1.90821492927058770002e-10;
const LOG2E: f64 = 1.44269504088896338700e+00;

/// Round to nearest, ties to even -- what `f64.nearest` does on wasm.
///
/// The add-and-subtract trick is exact for the magnitudes reached here (the
/// exponent of a finite `exp` argument, so |x| < 2^11) and avoids needing an
/// intrinsic that `core` does not expose.
#[inline]
fn rint(x: f64) -> f64 {
    const MAGIC: f64 = 6755399441055744.0; // 2^52 + 2^51
    if x >= 0.0 { (x + MAGIC) - MAGIC } else { (x - MAGIC) + MAGIC }
}

/// `x * 2^k`, stepping through the exponent range so `k` past a single
/// exponent field still scales correctly.
fn scale2(mut x: f64, mut k: i32) -> f64 {
    while k > 1023 { x *= 8.98846567431157953865e+307; k -= 1023; }
    while k < -1022 { x *= 2.22507385850720138309e-308; k += 1022; }
    x * f64::from_bits(((k + 1023) as u64) << 52)
}

pub fn exp(x: f64) -> f64 {
    if x != x { return x; }
    if x > 710.0 { return f64::INFINITY; }
    if x < -746.0 { return 0.0; }
    let kd = rint(x * LOG2E);
    let r = (x - kd * LN2_HI) - kd * LN2_LO;
    let p = 1.0 + r*(1.0 + r*(1.0/2.0 + r*(1.0/6.0 + r*(1.0/24.0 + r*(1.0/120.0 + r*(1.0/720.0
        + r*(1.0/5040.0 + r*(1.0/40320.0 + r*(1.0/362880.0 + r*(1.0/3628800.0 + r*(1.0/39916800.0
        + r*(1.0/479001600.0 + r*(1.0/6227020800.0)))))))))))));
    scale2(p, kd as i32)
}
