//! Recall 6.6, 249M weight-only SIMD decoder. One instance per conversation.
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
// 128 weights use 25 complete five-trit bytes and a final three-trit byte.
const G: usize = 128;
const B: usize = 4;
const EMB: usize = V * (4 + D);
const NORMS: usize = (2 * N + 1) * 4 * D;
const GROUPS: usize = (V * D + N * (4 * D * D + 2 * F * D)) / G;
const SIZE: usize = EMB + NORMS + GROUPS * 30;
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
    ptr::addr_of_mut!(MODEL) as usize
}
#[no_mangle]
pub extern "C" fn weights_len() -> usize {
    SIZE
}
#[no_mangle]
pub extern "C" fn tokens_ptr() -> usize {
    ptr::addr_of_mut!(TOKENS) as usize
}

// The payload is consumed in its on-disk balanced ternary form.
// Check scales, trits and the two unused digits of every final byte.
struct Verify(*const u8);
impl Verify {
    unsafe fn scales(&mut self, n: usize, positive: bool) -> Option<()> {
        for i in 0..n {
            let x = *self.0.cast::<f32>().add(i);
            if !x.is_finite() || (positive && x <= 0.) {
                return None;
            }
        }
        self.0 = self.0.add(n * 4);
        Some(())
    }
    unsafe fn matrix(&mut self, count: usize) -> Option<()> {
        let groups = count / G;
        self.scales(groups, true)?;
        let mut max = u8x16_splat(0);
        let mut last = 0u8;
        for _ in 0..groups {
            max = u8x16_max(max, v128_load(self.0.cast()));
            max = u8x16_max(max, v128_load(self.0.add(10).cast()));
            last = last.max(*self.0.add(25));
            self.0 = self.0.add(26);
        }
        if last >= 27 || v128_any_true(u8x16_gt(max, u8x16_splat(242))) {
            return None;
        }
        Some(())
    }
    unsafe fn all(&mut self) -> Option<()> {
        self.scales(V, true)?;
        self.0 = self.0.add(V * D);
        for _ in 0..N {
            self.scales(D, false)?;
            self.matrix(3 * D * D)?;
            self.matrix(D * D)?;
            self.scales(D, false)?;
            self.matrix(D * F)?;
            self.matrix(D * F)?;
        }
        self.scales(D, false)?;
        self.matrix(D * V)
    }
}
#[no_mangle]
pub unsafe extern "C" fn init() -> i32 {
    if READY {
        return -2;
    }
    let base = ptr::addr_of!(MODEL.0).cast::<u8>();
    let mut check = Verify(base);
    if check.all().is_none() || check.0 != base.add(SIZE) {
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

// Stack independent examples in the SIMD lanes. Each byte selects a sum
// of five signed activations. A single projection needs one scale
// multiplication per 128 weights and no expanded projections in memory.
trait Lanes: Copy {
    const N: usize;
    fn splat(x: f32) -> Self;
    fn add(self, y: Self) -> Self;
    fn sub(self, y: Self) -> Self;
    fn mul(self, y: Self) -> Self;
}
impl Lanes for f32 {
    const N: usize = 1;
    fn splat(x: f32) -> Self {
        x
    }
    fn add(self, y: Self) -> Self {
        self + y
    }
    fn sub(self, y: Self) -> Self {
        self - y
    }
    fn mul(self, y: Self) -> Self {
        self * y
    }
}
impl Lanes for v128 {
    const N: usize = 4;
    fn splat(x: f32) -> Self {
        f32x4_splat(x)
    }
    fn add(self, y: Self) -> Self {
        f32x4_add(self, y)
    }
    fn sub(self, y: Self) -> Self {
        f32x4_sub(self, y)
    }
    fn mul(self, y: Self) -> Self {
        f32x4_mul(self, y)
    }
}
#[inline(always)]
unsafe fn ternary_project<L: Lanes, const K: usize, const R: usize>(
    x: *const f32,
    out: *mut f32,
    scales: *const f32,
    weights: *const u8,
) {
    // A byte can index the table directly. Reserving all 256 slots per
    // group keeps the gather in bounds even if a caller violates the
    // immutable-weight contract after init. A table lives only for one
    // projection call, independent of the number of output rows.
    const P: usize = 256;
    let mut table = [L::splat(0.); 26 * P];
    let mut sums = [L::splat(0.); R];
    for p in 0..K / G {
        // Extend one balanced digit at a time. If S holds all sums for
        // i activations, the next three consecutive ranges contain
        // S - x[i], S and S + x[i]. The least significant trit in a
        // weight byte addresses the first activation.
        for group in 0..26 {
            let start = table.as_mut_ptr().add(P * group);
            let mut n = 1;
            *start = L::splat(0.);
            for i in 0..if group == 25 { 3 } else { 5 } {
                let src = x.add(p * G + group * 5 + i);
                let mut v = L::splat(0.);
                for lane in 0..L::N {
                    *ptr::addr_of_mut!(v).cast::<f32>().add(lane) = *src.add(K * lane);
                }
                for k in 0..n {
                    let a = *start.add(k);
                    *start.add(k) = a.sub(v);
                    *start.add(k + n) = a;
                    *start.add(k + 2 * n) = a.add(v);
                }
                n *= 3;
            }
        }
        // All output rows reuse these activation sums. Interleave four
        // accumulators to keep the table reads independent.
        for row in 0..R {
            let j = row * (K / G) + p;
            let q = weights.add(j * 26);
            let get = |k| *table.as_ptr().add(k * P + *q.add(k) as usize);
            let mut a = get(0);
            let mut b = get(1);
            let mut c = get(2);
            let mut d = get(3);
            for h in 1..6 {
                a = a.add(get(4 * h));
                b = b.add(get(4 * h + 1));
                c = c.add(get(4 * h + 2));
                d = d.add(get(4 * h + 3));
            }
            let partial = a.add(get(24)).add(c).add(b.add(get(25)).add(d));
            sums[row] = sums[row].add(partial.mul(L::splat(*scales.add(j))));
        }
    }
    for lane in 0..L::N {
        for i in 0..R {
            *out.add(R * lane + i) = *sums.as_ptr().cast::<f32>().add(i * L::N + lane);
        }
    }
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

        let gain = *p.cast::<f32>().add(id);
        let v = p.add(4 * V + id * D).cast::<i8>();
        for j in 0..D {
            x[j] = gain * (*v.add(j) as f32);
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

        let data = self.take(K * R / G * 26);
        if M == 4 {
            ternary_project::<v128, K, R>(x.as_ptr().cast(), out.as_mut_ptr().cast(), scales, data);
        } else {
            for i in 0..M {
                ternary_project::<f32, K, R>(x[i].as_ptr(), out[i].as_mut_ptr(), scales, data);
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
