# Recall Chat

[Open in SoftN](https://neuralautomata.com/softn/#recall-chat) · [Technical paper](https://neuralautomata.com/research/recall-chat/) · [Scores](../../public/data/recall-chat.json)

The archive contains a 49,750,400-parameter English writer, byte-level BPE tokenizer, interface and WebAssembly decoder. It runs on ZIPP inside a SoftN web app. It does not use an inference API, a pretrained third-party checkpoint, or the separate Recall memory and graph reader. The model is experimental. Use fictional details.

Choose **Change the day**, send the prepared question, select **Off**, then **Ask again**. The example turns are labelled and fixed. The decoder generates both replies from the bundled model. Repeating a question replaces the latest answer for the next turn. The history control only determines what the next generation sees. **New chat** clears this conversation. The optional sampler starts at seed 17 for each new chat.

## Build and check

Run these commands at the repository root with Node 22.12+ and Chrome. The browser test also needs Python Playwright.

```sh
npm ci
npm run build
node tools/check-chat.mjs
npm start
```

In another terminal run `python tools/chat-check.py --base http://127.0.0.1:4190`. To refresh the PDF from the web paper use `python tools/chat-paper.py http://127.0.0.1:4190`, then rebuild. The site mounts the very same `site/downloads/recall-chat.softn` offered for download. For another player, use a release supporting web-app `softn.wasm`, SIMD, a 64 MiB bundle and a 256 MiB WASM memory limit. Tested with the website's SoftN 0.0.70 build and Chrome.

## Source and scope

* [app.mjs](app.mjs) manages drafts, example turns, cancellation and history. [decode.mjs](decode.mjs) tokenizes text, formats turns and samples scores. [engine.mjs](engine.mjs) loads the two local files through the SoftN WASM API.
* [Native build](native/README.md) documents the Rust decoder, extracted ZIPP kernels, build flags and reference test. [export.py](export.py) describes the research export. The repository includes the packed weights and parity vectors needed to reproduce inference. Full-precision training checkpoints, raw corpora, private lab code and evaluation conversations are outside this release.
* [NOTICE.txt](NOTICE.txt) lists sources and limitations. The model can fabricate answers, echo training material or generate inappropriate content. A high score on a forced choice is poor evidence of useful free conversation.
