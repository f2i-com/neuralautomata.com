//! Recall 6.5, 249M weight-only SIMD decoder. One instance per conversation.
//! Includes the ZIPP attention kernels used by the released compact decoder.
#![no_std]
#[path = "../../recall-chat/native/zipp.rs"]
mod zipp;
use core::{arch::wasm32::*, ptr};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo<'_>) -> ! {
    unreachable()
}

const D: usize = 1280;
const H: usize = 20;
const W: usize = D / H;
const F: usize = 4096;
const V: usize = 4096;
const N: usize = 14;
const T: usize = 256;
const G: usize = 128;
const B: usize = 8;
const EMB: usize = if cfg!(ternary) {
    4 * V + V * D
} else {
    V * D / G * 68
};
const NORMS: usize = (2 * N + 1) * 4 * D;
const GROUPS: usize = (V * D + N * (4 * D * D + 2 * F * D)) / G;
const PACKED: usize = EMB + NORMS + GROUPS * (if cfg!(ternary) { 30 } else { 68 });
const SIZE: usize = EMB + NORMS + GROUPS * 68;
const START: usize = SIZE - PACKED;
#[repr(align(16))]
struct Blob([u8; SIZE]);
static mut MODEL: Blob = Blob([0; SIZE]);
static mut KEYS: [[f32; T * D]; N] = [[0.; T * D]; N];
static mut VALUES: [[f32; T * D]; N] = [[0.; T * D]; N];
static mut LOGITS: [f32; V] = [0.; V];
static mut TOKENS: [u32; T] = [0; T];
static mut READY: bool = false;
static mut HAVE_LOGITS: bool = false;
static mut NEXT: usize = 0;
#[no_mangle]
pub extern "C" fn weights_ptr() -> usize {
    ptr::addr_of_mut!(MODEL) as usize + START
}
#[no_mangle]
pub extern "C" fn weights_len() -> usize {
    PACKED
}
#[no_mangle]
pub extern "C" fn tokens_ptr() -> usize {
    ptr::addr_of_mut!(TOKENS) as usize
}

// The two package formats use the same internal nibble kernel. Expand trits
// from the tail of the allocation. A whole block is copied to registers or
// stack before writing it, including the final overlapping source block.
struct Unpack {
    src: *const u8,
    dst: *mut u8,
}
impl Unpack {
    unsafe fn raw(&mut self, n: usize) {
        ptr::copy(self.src, self.dst, n);
        self.src = self.src.add(n);
        self.dst = self.dst.add(n);
    }
    unsafe fn scales(&mut self, count: usize, positive: bool) -> Option<()> {
        for i in 0..count {
            let x = self.src.add(i * 4).cast::<f32>().read_unaligned();
            if !x.is_finite() || (positive && x <= 0.) {
                return None;
            }
        }
        self.raw(count * 4);
        Some(())
    }
    unsafe fn matrix(&mut self, count: usize) -> Option<()> {
        let groups = count / G;
        self.scales(groups, true)?;
        if cfg!(ternary) {
            for _ in 0..groups {
                let mut trits = [0u8; 130];
                for j in 0..26 {
                    let mut packed = *self.src.add(j);
                    if packed >= 243 || (j == 25 && packed >= 27) {
                        return None;
                    }
                    for k in 0..5 {
                        trits[j * 5 + k] = 7 + packed % 3;
                        packed /= 3;
                    }
                }
                self.src = self.src.add(26);
                for j in 0..64 {
                    self.dst
                        .add(j)
                        .write(trits[2 * j] | (trits[2 * j + 1] << 4));
                }
                self.dst = self.dst.add(64);
            }
        } else {
            // The released q4 representation is already in compute order.
            self.src = self.src.add(count / 2);
            self.dst = self.dst.add(count / 2);
        }
        Some(())
    }
    unsafe fn all(&mut self) -> Option<()> {
        if cfg!(ternary) {
            self.scales(V, true)?;
            self.raw(V * D);
        } else {
            self.matrix(V * D)?;
        }
        for _ in 0..N {
            self.scales(D, false)?;
            self.matrix(3 * D * D)?;
            self.matrix(D * D)?;
            self.scales(D, false)?;
            self.matrix(F * D)?;
            self.matrix(D * F)?;
        }
        self.scales(D, false)?;
        self.matrix(V * D)
    }
}
#[no_mangle]
pub unsafe extern "C" fn init() -> i32 {
    if READY {
        return -2;
    }
    let base = ptr::addr_of_mut!(MODEL.0).cast::<u8>();
    let mut decoder = Unpack {
        src: base.add(START),
        dst: base,
    };
    if decoder.all().is_none() || decoder.src != base.add(SIZE) || decoder.dst != base.add(SIZE) {
        return -1;
    }
    READY = true;
    1
}
#[no_mangle]
pub unsafe extern "C" fn reset() {
    ptr::write_bytes(ptr::addr_of_mut!(KEYS), 0, 1);
    ptr::write_bytes(ptr::addr_of_mut!(VALUES), 0, 1);
    ptr::write_bytes(ptr::addr_of_mut!(LOGITS), 0, 1);
    NEXT = 0;
    HAVE_LOGITS = false;
}

// 1000^(-2i/W), rounded to the training model's f32 frequencies.
const FREQ: [f32; W / 2] = [
    1.,
    0.8058421612,
    0.6493816376,
    0.5232990980,
    0.4216965139,
    0.3398208320,
    0.2738419771,
    0.2206734121,
    0.1778279394,
    0.1433012635,
    0.1154781953,
    0.0930572003,
    0.0749894232,
    0.0604296401,
    0.0486967526,
    0.0392418988,
    0.0316227749,
    0.0254829675,
    0.0205352511,
    0.0165481716,
    0.0133352140,
    0.0107460786,
    0.0086596431,
    0.0069783060,
    0.0056234132,
    0.0045315837,
    0.0036517412,
    0.0029427272,
    0.0023713736,
    0.0019109530,
    0.0015399265,
    0.0012409377,
];

// No host math imports. Reduce to +/- pi/4 before the sine/cosine series.
fn rope(position: usize) -> [(f32, f32); W / 2] {
    FREQ.map(|f| {
        let a = (position as f32 * f) as f64;
        let quadrant = (a * core::f64::consts::FRAC_2_PI + 0.5) as usize;
        let x = a - quadrant as f64 * core::f64::consts::FRAC_PI_2;
        let z = -x * x;
        let (mut c, mut s, mut ct, mut st) = (1., x, 1., x);
        for n in 1..=7 {
            let i = (2 * n) as f64;
            ct *= z / (i * (i - 1.));
            st *= z / (i * (i + 1.));
            c += ct;
            s += st;
        }
        let (c, s) = (c as f32, s as f32);
        match quadrant % 4 {
            0 => (c, s),
            1 => (-s, c),
            2 => (-c, -s),
            _ => (s, -c),
        }
    })
}

// Decode 16 bytes of q4 to eight adjacent f32 vectors. The bit pattern
// 0x4b000000 plus a four-bit nibble is exactly 8388608.0 + the nibble.
#[inline(always)]
unsafe fn block(input: *const u8, scale: f32) -> [v128; G / 4] {
    let mut w = [f32x4_splat(0.); G / 4];
    let gain = f32x4_splat(scale);
    for panel in 0..4 {
        let q = v128_load(input.add(16 * panel).cast());
        let lo = v128_and(q, u8x16_splat(15));
        let hi = u8x16_shr(q, 4);
        let a = i8x16_shuffle::<0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23>(lo, hi);
        let b =
            i8x16_shuffle::<8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31>(lo, hi);
        for (i, pairs) in [
            u16x8_extend_low_u8x16(a),
            u16x8_extend_high_u8x16(a),
            u16x8_extend_low_u8x16(b),
            u16x8_extend_high_u8x16(b),
        ]
        .into_iter()
        .enumerate()
        {
            let decode = |v| {
                f32x4_mul(
                    gain,
                    f32x4_sub(v128_or(v, u32x4_splat(0x4b000000)), f32x4_splat(8388616.)),
                )
            };
            w[8 * panel + 2 * i] = decode(u32x4_extend_low_u16x8(pairs));
            w[8 * panel + 2 * i + 1] = decode(u32x4_extend_high_u16x8(pairs));
        }
    }
    w
}
struct Reader(*const u8);
impl Reader {
    unsafe fn take(&mut self, n: usize) -> *const u8 {
        let p = self.0;
        self.0 = p.add(n);
        p
    }
    unsafe fn embed(&mut self, id: usize, x: &mut [f32; D]) {
        let p = self.take(EMB);
        if cfg!(ternary) {
            let gain = *p.cast::<f32>().add(id);
            let v = p.add(4 * V + id * D).cast::<i8>();
            for j in 0..D {
                x[j] = gain * (*v.add(j) as f32);
            }
        } else {
            for j in 0..D / G {
                let index = id * (D / G) + j;
                let w = block(
                    p.add(V * D / G * 4 + index * 64),
                    *p.cast::<f32>().add(index),
                );
                ptr::copy_nonoverlapping(w.as_ptr().cast::<f32>(), x.as_mut_ptr().add(j * G), G);
            }
        }
    }
    unsafe fn norm(&mut self, x: &[[f32; D]], out: &mut [[f32; D]]) {
        let scale = self.take(D * 4).cast::<f32>();
        for (src, dst) in x.iter().zip(out.iter_mut()) {
            let sum: f64 = src.iter().map(|&v| (v as f64) * (v as f64)).sum();
            let mean = (sum / D as f64 + 1e-5) as f32;
            let gain = 1. / f32x4_extract_lane::<0>(f32x4_sqrt(f32x4_splat(mean)));
            for i in 0..D {
                dst[i] = src[i] * (*scale.add(i)) * gain;
            }
        }
    }
    unsafe fn project<const K: usize, const R: usize, const M: usize>(
        &mut self,
        x: &[[f32; K]; M],
        out: &mut [[f32; R]; M],
    ) {
        let scales = self.take(4 * K * R / G).cast::<f32>();
        let data = self.take(K * R / 2);
        let mut j = 0;
        for row in 0..R {
            let mut acc = [[f32x4_splat(0.); 4]; M];
            for p in 0..(K / G) {
                let w = block(data.add(j * 64), *scales.add(j));
                j += 1;
                for r in 0..M {
                    let base = x[r].as_ptr().add(p * G);
                    let mut a = acc[r];
                    for b in 0..8 {
                        for i in 0..4 {
                            let z = v128_load(base.add((4 * b + i) * 4).cast());
                            a[i] = f32x4_add(a[i], f32x4_mul(w[4 * b + i], z));
                        }
                    }
                    acc[r] = a;
                }
            }
            for r in 0..M {
                let [a, b, c, d] = acc[r];
                let v = f32x4_add(f32x4_add(a, b), f32x4_add(c, d));
                out[r][row] = (f32x4_extract_lane::<0>(v) + f32x4_extract_lane::<1>(v))
                    + (f32x4_extract_lane::<2>(v) + f32x4_extract_lane::<3>(v));
            }
        }
    }
}
fn attend(
    z: &mut [f32; 3 * D],
    out: &mut [f32; D],
    rot: &[(f32, f32); W / 2],
    pos: usize,
    keys: &mut [f32; T * D],
    values: &mut [f32; T * D],
) {
    let mut scores = [0f32; T];
    for head in 0..H {
        let i = head * W;
        let base = head * T * W;
        let row = base + pos * W;
        for j in 0..W / 2 {
            let (c, s) = rot[j];
            let k = i + 2 * j;
            let (a, b) = (z[k], z[k + 1]);
            z[k] = a * c - b * s;
            z[k + 1] = a * s + b * c;
            let (a, b) = (z[D + k], z[D + k + 1]);
            keys[row + 2 * j] = a * c - b * s;
            keys[row + 2 * j + 1] = a * s + b * c;
        }
        values[row..row + W].copy_from_slice(&z[2 * D + i..2 * D + i + W]);
        // One query reads only the prefix of this head's populated keys.
        unsafe {
            zipp::matmul_t_panel(
                z[i..].as_ptr(),
                keys[base..].as_ptr(),
                scores.as_mut_ptr(),
                1,
                W as isize,
                (pos + 1) as isize,
            );
        }
        let prefix = &mut scores[..=pos];
        let mut peak = f32::NEG_INFINITY;
        for x in &mut *prefix {
            *x *= 0.125;
            peak = peak.max(*x);
        }
        let mut total = 0.;
        for x in &mut *prefix {
            *x = zipp::exp((*x - peak) as f64) as f32;
            total += *x;
        }
        let y = &mut out[i..i + W];
        y.fill(0.);
        for (r, &v) in prefix.iter().enumerate() {
            let p = v / total;
            let src = &values[base + r * W..base + (r + 1) * W];
            for j in 0..W {
                y[j] += p * src[j];
            }
        }
    }
}

// Reuse decoded blocks across up to B input tokens. RoPE and cache writes
// still run from oldest to newest, with strictly causal attention.
unsafe fn run<const M: usize>(ids: *const u32, need_logits: bool) -> i32 {
    let base = ptr::addr_of!(MODEL.0).cast::<u8>();
    let mut x = [[0f32; D]; M];
    for i in 0..M {
        Reader(base).embed(*ids.add(i) as usize, &mut x[i]);
    }
    let mut r = Reader(base.add(EMB));
    let mut a = [[0f32; D]; M];
    let mut z = [[0f32; 3 * D]; M];
    let mut y = [[0f32; D]; M];
    let mut hidden = [[0f32; F]; M];
    let rotations: [_; M] = core::array::from_fn(|i| rope(NEXT + i));
    for layer in 0..N {
        r.norm(&x, &mut a);
        r.project(&a, &mut z);
        for i in 0..M {
            attend(
                &mut z[i],
                &mut a[i],
                &rotations[i],
                NEXT + i,
                &mut KEYS[layer],
                &mut VALUES[layer],
            );
        }
        r.project(&a, &mut y);
        for i in 0..M {
            for j in 0..D {
                x[i][j] += y[i][j];
            }
        }
        r.norm(&x, &mut a);
        r.project(&a, &mut hidden);
        for row in &mut hidden {
            for v in row {
                *v = v.max(0.);
            }
        }
        r.project(&hidden, &mut y);
        for i in 0..M {
            for j in 0..D {
                x[i][j] += y[i][j];
            }
        }
    }
    NEXT += M;
    HAVE_LOGITS = need_logits;
    if !need_logits {
        return 0;
    }
    r.norm(&x[M - 1..], &mut a[M - 1..]);
    r.project(
        core::array::from_ref(&a[M - 1]),
        &mut *ptr::addr_of_mut!(LOGITS).cast::<[[f32; V]; 1]>(),
    );
    ptr::addr_of!(LOGITS) as i32
}

#[no_mangle]
pub unsafe extern "C" fn step(token: usize, position: usize, need_logits: i32) -> i32 {
    if !READY {
        return -1;
    }
    if token >= V || position >= T || position != NEXT {
        return -2;
    }
    run::<1>(&(token as u32), need_logits != 0)
}

#[no_mangle]
pub unsafe extern "C" fn prefill(count: usize, need_logits: i32) -> i32 {
    if !READY {
        return -1;
    }
    if count == 0 || count > T - NEXT {
        return -2;
    }
    let ids = ptr::addr_of!(TOKENS).cast::<u32>();
    for i in 0..count {
        if *ids.add(i) as usize >= V {
            return -2;
        }
    }
    let mut i = 0;
    loop {
        let remaining = count - i;
        let (ret, n) = if remaining >= B {
            (run::<B>(ids.add(i), need_logits != 0 && remaining == B), B)
        } else if remaining >= 4 {
            (run::<4>(ids.add(i), need_logits != 0 && remaining == 4), 4)
        } else if remaining >= 2 {
            (run::<2>(ids.add(i), need_logits != 0 && remaining == 2), 2)
        } else {
            (run::<1>(ids.add(i), need_logits != 0), 1)
        };
        i += n;
        if i == count {
            return ret;
        }
    }
}
#[no_mangle]
pub unsafe extern "C" fn greedy() -> i32 {
    if !HAVE_LOGITS {
        return -1;
    }
    let mut best = 3;
    for i in 5..V {
        if LOGITS[i] > LOGITS[best] {
            best = i;
        }
    }
    best as i32
}
