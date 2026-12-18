# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy==2.2.6", "onnx==1.18.0", "ziglang==0.14.1"]
# ///
"""Run with uv run tools/build-aligner.py only when rebuilding the bundled model."""
import hashlib
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import onnx

root = Path(__file__).resolve().parents[1]
revision = "7157f59fc2c4462e98e24f153584b41a87240498"
url = f"https://huggingface.co/adolon-ai/ctc-aligner/resolve/{revision}/ctc_aligner.onnx"
with urlopen(url, timeout=60) as response:
    model = response.read()
if hashlib.sha256(model).hexdigest() != "5ec3a2161f02801f431b7a06acca9ff85ccdee2d5131d25eaaff3051de0849da":
    raise ValueError("Unexpected English aligner")

graph = onnx.load_from_string(model).graph
weights = {t.name: onnx.numpy_helper.to_array(t) for t in graph.initializer}


def array(name, values):
    data = ",".join(map(str, values.tobytes()))
    return f"_Alignas(16) static const unsigned char {name}[] = {{{data}}};\n"


def dense(i, kernel, bias):
    # Signed int4 per output channel. Group eight outputs so a tile reads sequentially.
    w = weights[kernel]
    scale = np.maximum(1e-8, np.abs(w).max(axis=(1, 2))) / 7
    codes = np.rint(w / scale[:, None, None]).astype(np.int8)
    codes = codes.reshape(-1, 8, *w.shape[1:]).transpose(0, 3, 2, 1).flatten()
    packed = (codes[::2] & 15) | (codes[1::2] << 4)
    return (array(f"packed{i}", packed) + array(f"scale{i}", scale.astype("<f4"))
            + array(f"bias{i}", weights[bias].astype("<f4")))


# One input projection, eight pairs of depthwise and pointwise convolutions, one output.
layers = [n for n in graph.node if n.op_type == "Conv"]
header = "".join(dense(i, *n.input[1:]) for i, n in enumerate(layers[::2] + [layers[-1]]))
depth = [weights[n.input[1]][:, 0, :].T for n in layers[1:-1:2]]
offset = [weights[n.input[2]] for n in layers[1:-1:2]]
header += array("depth", np.array(depth, dtype="<f4"))
header += array("offset", np.array(offset, dtype="<f4"))
with tempfile.TemporaryDirectory() as tmp:
    Path(tmp, "weights.h").write_text(header)
    subprocess.run([
        sys.executable, "-m", "ziglang", "cc", "-target", "wasm32-freestanding",
        "-O3", "-msimd128", "-fno-strict-aliasing", "-nostdlib", "-I", tmp,
        "-Wl,--no-entry", "-Wl,--export=input", "-Wl,--export=run", "-Wl,--strip-all",
        "tools/aligner.c", "-o", "aligner/english.wasm",
    ], cwd=root, check=True)
    (root / "aligner/english.wasm").chmod(0o644)
