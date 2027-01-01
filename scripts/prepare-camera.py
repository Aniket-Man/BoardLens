"""Fold constant positional encodings for ORT 1.22, which lacks double Cos."""
import hashlib
from pathlib import Path
import numpy as np
import onnx
from onnx.reference import ReferenceEvaluator
import onnxruntime as ort

raw = Path('out/nano.onnx').read_bytes()
assert hashlib.sha256(raw).hexdigest() == 'e6633a41da9b4b8ba90abc21a43d860f05b7c232471d164a932cb92d383e86b0'
model = onnx.shape_inference.infer_shapes(onnx.load_from_string(raw))
nodes = list(model.graph.node)
ends = [n.output[0] for n in nodes if n.op_type in ('Sin', 'Cos')]
partial = onnx.utils.Extractor(model).extract_model([], ends)
values = ReferenceEvaluator(partial).run(None, {})
for name, value in zip(ends, values):
    model.graph.initializer.append(onnx.numpy_helper.from_array(value, name))
    model.graph.node.remove(next(n for n in model.graph.node if name in n.output))
model = onnx.utils.Extractor(model).extract_model(['image'], ['logits'])
onnx.checker.check_model(model)
path = 'app/assets/models/camera.onnx'
onnx.save(model, path)
session = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
scores, = session.run(None, {'image': np.zeros((1,3,384,384), np.float32)})
assert scores.shape == (1,64,13) and np.isfinite(scores).all()
