# Bundled Mithi Tiny voice

The browser worker and its dependencies are included so the user does not need an API key, Azure account, or a speech voice installed on the phone. The voice model runs on the device. The first app download includes the model and runtime; the service worker caches these files for later use.

Sources:

- Mithi Tiny model and browser demo by Oomni: https://huggingface.co/Oomni/mithi-tiny and https://huggingface.co/spaces/Oomni/mithi-tiny-demo (Apache-2.0; see MODEL_LICENSE). This app uses the model's Satvik and Charvi voices for Hindi and English.
- eSpeak NG Emscripten as bundled by the demo: https://github.com/echogarden-project/espeak-ng-emscripten (GPL-3.0; see vendor/espeak/COPYING).
- ONNX Runtime Web 1.20.1: https://github.com/microsoft/onnxruntime (MIT; see vendor/ort/LICENSE).
- Pyodide 0.26.4 and its regex wheel: https://github.com/pyodide/pyodide (MPL-2.0; see vendor/pyodide/LICENSE; the regex wheel retains its embedded package metadata).

The model files under models/onnx are from the Mithi Tiny release; worker.mjs, engine.mjs, decoder_worker.mjs, espeak_g2p.mjs, mithi_py.zip and mithi_en.zip are from its browser demo. worker.mjs has only its runtime URLs adjusted to use these local copies.
