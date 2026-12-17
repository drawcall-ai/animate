# @drawcall/animate

Author procedural motion directly on Three.js skeletons. Sample timed poses with `curve`, set world rotations with `orient`, position wrists or ankles with `limb`, guide live bends with `swivel`, articulate fingers with `hand` and measure surface contact with `clearance`.

Run `npm test` to build and check the package. The bundled `animate` skill covers choreography and contact.

Use `face(model)` with ARKit expressions. For recorded English dialogue, install the optional speech dependencies and enable `cache()` from `@drawcall/cache/vite` in Vite 8 or later.

```sh
npm install @drawcall/cache @audio/decode @audio/resample-sinc @huggingface/transformers@3 cmu-pronouncing-dictionary
```

The first uncached build downloads a roughly 300 MB model in Node. Browsers load only the prepared timing and mouth data. Play the recording separately.
