from ai_edge_litert.interpreter import Interpreter
import sys,numpy as np
t=Interpreter(model_path='app/assets/models/chesscam.tflite',num_threads=3)
t.allocate_tensors()
while True:
 buf=sys.stdin.buffer.read(320*320*4)
 if not buf:break
 t.set_tensor(t.get_input_details()[0]['index'],np.frombuffer(buf,dtype=np.uint8).reshape(1,320,320,4))
 t.invoke()
 d={i['shape'][-1]:t.get_tensor(i['index'])[0] for i in t.get_output_details()}
 for j in [13,3,2]: sys.stdout.buffer.write(d[j].astype('>f4').tobytes())
 sys.stdout.buffer.flush()
