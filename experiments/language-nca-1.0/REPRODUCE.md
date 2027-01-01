# Reproduce Language NCA 1.0

Start in `experiments/language-nca-1.0`. This work began on the local branch `language-nca-1.0` at [7fef783](https://github.com/f2i-com/neuralautomata.com/commit/7fef783f0d88b59701ef22a9e4b87e3ea01b227d). The local site extension and the experiment can be inspected independently of the published Recall pages.

## Without training or downloading a corpus

Open [the self-contained lab](viewer/Language%20NCA%201.0.html). For the console and numerical checks use Python 3.11, Node 24 and the dependencies in [requirements.txt](requirements.txt). The commands below work from PowerShell as written. Use `py -3.11` in place of `python` if needed. The tested GPU build used PyTorch 2.11.0+cu128. A CPU build is sufficient for smoke and verification.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 -m lnca smoke --device cpu
python -B -X utf8 -m lnca verify
python -B -X utf8 -m lnca.chat --demo
python -B -X utf8 -m lnca.chat --names Lance Alice Vera Orla --sources Mia Jin
python -B -X utf8 -m lnca plan --suite main --dry-run
~~~

The smoke run includes a synthetic gradient test, a tiny four-phase optimisation in a temporary directory, and a separate replay with the trained browser model. The CPU fixture scores are never used as research results. Tests check a split training run against an uninterrupted run, including all final tensors. Restart is at a complete optimisation step. The stream position and deterministic per-step generators replace a long-lived sampler. Episodes end within a batch, so no mid-episode live grid needs saving. This is not a test of identical CUDA arithmetic across machines.

The CLI accepts one registered speaker and sentence per line. It prints both drafts and checked answers. Start with `Mia: Lance trusts Alice.`, then `Mia: Alice lives in Perth.`, then `Where does the person Lance trusts live?`. Use `/reset` to forget the session or `/quit` to exit. An unknown actor or an unclear command may be interpreted incorrectly. The console does not write a persistent database.

## Real data and training

The [data protocol](DATA.md) describes the pinned files, the local source directory layout, raw text permissions and the transformed-view cache. Downloaded articles are excluded from the archive. Run from a working copy because scoring and exports regenerate reports.

~~~sh
python -B -X utf8 -m lnca prepare --dataset wikitext-103
python -B -X utf8 -m lnca.corpus --cache-view swapped --seed 11 --workers 4
python -B -X utf8 -m lnca verify --corpus
python -B -X utf8 -m lnca sweep --suite pilots --resume
python -B -X utf8 -m lnca run --size 1M --arm swapped --seed 11 --device cuda:0
python -B -X utf8 -m lnca run --size 1M --arm raw --seed 11 --device cuda:1
python -B -X utf8 -m lnca run --size 10M --arm swapped --seed 11 --device cuda:0
python -B -X utf8 -m lnca run --size 10M --arm raw --seed 11 --device cuda:1
~~~

The 10M raw run used `$env:PYTORCH_CUDA_ALLOC_CONF="backend:cudaMallocAsync"` in its PowerShell process. Choose an available device on your hardware. For the original independent jobs the same training function was called directly, with `profile='pilot'` or `profile='main'`. The CLI adds a job lock and fresh-process reload. The two profiles have distinct IDs. Preserve the verification hashes and run directories to resume. A local run writes an atomic continuation file at every 500th step, at phase boundaries or on stopping with `--max-steps`. The lock stores its owning PID. After a hard crash verify that the owner has exited before removing only that run’s stale lock.

[The job ledger](results/jobs.json) lists measured rows and unrun IDs. These two commands resume the much larger remaining programme on a single GPU by default. The controls queue contains two full-article passes, syntax, no-grid and paired returned-value loss conditions. To partition explicitly between devices add `--only` followed by a distinct list of job IDs to each invocation. The programme runs one job per process and retains large checkpoints locally. Plan disk space and time separately.

~~~sh
python -B -X utf8 -m lnca sweep --suite main --resume
python -B -X utf8 -m lnca sweep --suite controls --resume
~~~

## Freeze and score

~~~sh
python -B -X utf8 -m lnca evaluate --frozen --all-complete
python -B -X utf8 -m eval.language_pairs
python -B -X utf8 -m lnca export --select validation
python -B -X utf8 -m eval.score pilot-1M-swapped-11-base main-1M-raw-11-base main-1M-swapped-11-base main-10M-raw-11-base main-10M-swapped-11-base --split test --device cuda:0
python -B -X utf8 -m eval.pairs
python -B -X utf8 -m eval.language pilot-1M-swapped-11-base --split test
python -B -X utf8 -m eval.notes
python -B -X utf8 -m eval.ternary pilot-10M-raw-11-base pilot-10M-swapped-11-base
python -B -X utf8 -m eval.diagnose pilot-1M-raw-11-base pilot-1M-swapped-11-base pilot-10M-raw-11-base pilot-10M-swapped-11-base main-1M-raw-11-base main-1M-swapped-11-base main-10M-raw-11-base main-10M-swapped-11-base --device cuda:0
~~~

Default evaluation generates validation results. The console and browser are restricted to the 1M layout. Selection is fixed by [protocol.json](eval/protocol.json). Test rows and dialogue reports are stored separately from training. The test city choices and synthetic names are generated inside the scorer. The stricter transcript and corner probes, hybrid controls, previous writer and technical demonstration have independent scripts. See [STORE.md](STORE.md), [DATA.md](DATA.md) and [TECHNICAL.md](TECHNICAL.md). Hybrid and prior-writer reruns need the adjacent archived studies in the full Git checkout.

## Local web build

At repository root use `npm ci`, `npm run build`, `npm test` and `npm start`. Open [the local route](http://127.0.0.1:4190/experiments/language-nca-one/) while the preview server runs. The [browser guide](viewer/README.md) includes the keyboard, offline and mobile checks. For a standalone rebuild run `node viewer/build.mjs` from the experiment directory. No deployment or remote write is part of these steps.
