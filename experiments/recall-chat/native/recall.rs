//! A single-session, allocation-free Recall decoder for SoftN.
#![no_std]

mod zipp;
use core::{arch::wasm32::*, ptr};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo<'_>) -> ! { unreachable() }

const D: usize = 640;
const H: usize = 10;
const W: usize = D / H;
const F: usize = 1880;
const V: usize = 4096;
const N: usize = 11;
const T: usize = 256;
const PARAMS: usize = 2 * V * D + D + N * (2 * D + 4 * D * D + 2 * F * D);
const BYTES: usize = 50_050_848;
const START: usize = 4 * PARAMS - BYTES;

// Linear memory is private to a module instance. The module has no imports,
// threads or reentrant calls. The host is responsible for writing exactly one
// exported checkpoint to weights_ptr() before init() and then only reading.
static mut MODEL: [f32; PARAMS] = [0.; PARAMS];
static mut KEYS: [[f32; T * D]; N] = [[0.; T * D]; N];
static mut VALUES: [[f32; T * D]; N] = [[0.; T * D]; N];
static mut LOGITS: [f32; V] = [0.; V];
static mut READY: bool = false;
static mut HAVE_LOGITS: bool = false;
static mut NEXT: usize = 0;

#[no_mangle]
pub extern "C" fn weights_ptr() -> usize {
    ptr::addr_of_mut!(MODEL) as usize + START
}

// Read packed data from the tail of the model area while writing f32 weights
// from its beginning. The destination never overtakes unread i8 values.
// Preserve each scale vector first as its space is reused by the final rows.
struct Unpack { src: *const u8, dst: *mut f32 }
impl Unpack {
    unsafe fn read(&mut self) -> f32 {
        let x = self.src.cast::<f32>().read_unaligned();
        self.src = self.src.add(4);
        x
    }
    unsafe fn norm(&mut self) -> Option<()> {
        for _ in 0..D {
            let x = self.read();
            if !x.is_finite() { return None; }
            self.dst.write(x);
            self.dst = self.dst.add(1);
        }
        Some(())
    }
    unsafe fn matrix(&mut self, rows: usize, cols: usize) -> Option<()> {
        let mut scales = [0f32; V];
        for s in &mut scales[..rows] {
            *s = self.read();
            if !s.is_finite() || *s <= 0. { return None; }
        }
        for &s in &scales[..rows] {
            for _ in 0..cols {
                let q = self.src.read() as i8;
                self.src = self.src.add(1);
                self.dst.write(q as f32 * s);
                self.dst = self.dst.add(1);
            }
        }
        Some(())
    }
    unsafe fn all(&mut self) -> Option<()> {
        self.matrix(V,D)?;
        for _ in 0..N {
            self.norm()?;
            self.matrix(3*D,D)?;
            self.matrix(D,D)?;
            self.norm()?;
            self.matrix(F,D)?;
            self.matrix(D,F)?;
        }
        self.norm()?;
        self.matrix(V,D)
    }
}

#[no_mangle]
pub unsafe extern "C" fn init() -> i32 {
    if READY { return -2; }
    let dst = ptr::addr_of_mut!(MODEL).cast::<f32>();
    let mut decoder = Unpack { src: dst.cast::<u8>().add(START), dst };
    if decoder.all().is_none() || decoder.dst != dst.add(PARAMS)
        || decoder.src != dst.add(PARAMS).cast::<u8>() { return -1; }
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
const FREQ: [f32; W/2] = [
    1.,0.8058421612,0.6493816376,0.5232990980,0.4216965139,0.3398208320,
    0.2738419771,0.2206734121,0.1778279394,0.1433012635,0.1154781953,
    0.0930572003,0.0749894232,0.0604296401,0.0486967526,0.0392418988,
    0.0316227749,0.0254829675,0.0205352511,0.0165481716,0.0133352140,
    0.0107460786,0.0086596431,0.0069783060,0.0056234132,0.0045315837,
    0.0036517412,0.0029427272,0.0023713736,0.0019109530,0.0015399265,0.0012409377
];

// No host math imports. Reduce to +/- pi/4 before the sine/cosine series.
fn rope(position: usize) -> [(f32,f32); W/2] {
    FREQ.map(|f| {
        let a = (position as f32 * f) as f64;
        let quadrant = (a * core::f64::consts::FRAC_2_PI + 0.5) as usize;
        let x = a - quadrant as f64 * core::f64::consts::FRAC_PI_2;
        let z = -x * x;
        let (mut c,mut s,mut ct,mut st) = (1.,x,1.,x);
        for n in 1..=7 {
            let i = (2*n) as f64;
            ct *= z / (i * (i-1.));
            st *= z / (i * (i+1.));
            c += ct;
            s += st;
        }
        let (c,s) = (c as f32,s as f32);
        match quadrant % 4 { 0 => (c,s), 1 => (-s,c), 2 => (-c,-s), _ => (s,-c) }
    })
}

struct Reader<'a>(&'a [f32]);
impl<'a> Reader<'a> {
    fn take(&mut self, count: usize) -> &'a [f32] {
        let (part, rest) = self.0.split_at(count);
        self.0 = rest;
        part
    }
    fn norm(&mut self, x: &[f32; D], out: &mut [f32; D]) {
        let scale = self.take(D);
        let sum: f64 = x.iter().map(|&v| (v as f64)*(v as f64)).sum();
        let mean = (sum/D as f64 + 1e-5) as f32;
        let gain = 1. / f32x4_extract_lane::<0>(f32x4_sqrt(f32x4_splat(mean)));
        for i in 0..D { out[i] = x[i] * scale[i] * gain; }
    }
    fn project(&mut self, x: &[f32], y: &mut [f32]) {
        let w = self.take(x.len()*y.len());
        // All three slices are disjoint. Each panel has one row of activations.
        unsafe { zipp::matmul_t_panel(x.as_ptr(),w.as_ptr(),y.as_mut_ptr(),
                                      1,x.len() as isize,y.len() as isize); }
    }
}

fn attend(z: &mut [f32; 3*D], out: &mut [f32; D], rot: &[(f32,f32); W/2],
          pos: usize, keys: &mut [f32; T*D], values: &mut [f32; T*D]) {
    let mut scores = [0f32; T];
    for head in 0..H {
        let i = head * W;
        let base = head * T * W;
        let row = base + pos * W;
        for j in 0..W/2 {
            let (c,s) = rot[j];
            let k = i + 2*j;
            let (a,b) = (z[k],z[k+1]);
            z[k] = a*c - b*s;
            z[k+1] = a*s + b*c;
            let (a,b) = (z[D+k],z[D+k+1]);
            keys[row+2*j] = a*c - b*s;
            keys[row+2*j+1] = a*s + b*c;
        }
        values[row..row+W].copy_from_slice(&z[2*D+i..2*D+i+W]);
        // One query reads only the prefix of this head's populated keys.
        unsafe { zipp::matmul_t_panel(z[i..].as_ptr(),keys[base..].as_ptr(),scores.as_mut_ptr(),
                                      1,W as isize,(pos+1) as isize); }
        let prefix = &mut scores[..=pos];
        let mut peak = f32::NEG_INFINITY;
        for x in &mut *prefix { *x *= 0.125; peak = peak.max(*x); }
        let mut total = 0.;
        for x in &mut *prefix {
            *x = zipp::exp((*x-peak) as f64) as f32;
            total += *x;
        }
        let y = &mut out[i..i+W];
        y.fill(0.);
        for (r, &v) in prefix.iter().enumerate() {
            let p = v / total;
            let src = &values[base+r*W..base+(r+1)*W];
            for j in 0..W { y[j] += p * src[j]; }
        }
    }
}

#[no_mangle]
pub unsafe extern "C" fn step(token: usize, position: usize, need_logits: i32) -> i32 {
    if !READY { return -1; }
    if token >= V || position >= T || position != NEXT { return -2; }
    HAVE_LOGITS = false;
    let mut r = Reader(&*ptr::addr_of!(MODEL));
    let mut x = [0f32; D];
    x.copy_from_slice(&r.take(V*D)[token*D..(token+1)*D]);
    let rot = rope(position);
    let mut a = [0f32; D];
    let mut z = [0f32; 3*D];
    let mut y = [0f32; D];
    let mut hidden = [0f32; F];
    for i in 0..N {
        r.norm(&x,&mut a);
        r.project(&a,&mut z);
        attend(&mut z,&mut a,&rot,position,&mut KEYS[i],&mut VALUES[i]);
        r.project(&a,&mut y);
        for j in 0..D { x[j] += y[j]; }
        r.norm(&x,&mut a);
        r.project(&a,&mut hidden);
        for h in &mut hidden { *h = h.max(0.); }
        r.project(&hidden,&mut y);
        for j in 0..D { x[j] += y[j]; }
    }
    NEXT += 1;
    if need_logits == 0 { return 0; }
    r.norm(&x,&mut a);
    r.project(&a,&mut *ptr::addr_of_mut!(LOGITS));
    HAVE_LOGITS = true;
    ptr::addr_of!(LOGITS) as i32
}

#[no_mangle]
pub unsafe extern "C" fn greedy() -> i32 {
    if !HAVE_LOGITS { return -1; }
    let mut best = 3;
    for i in 5..V { if LOGITS[i] > LOGITS[best] { best = i; } }
    best as i32
}
