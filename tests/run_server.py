"""Serve Android assets unchanged except for the browser-only Java bridge shim."""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Lock
import json,struct,subprocess,sys

root=Path(__file__).resolve().parents[1]
classes=root/'test-classes'
jar=root/'third_party/ort-desktop.jar'
model=root/'app/assets/models'
java=subprocess.Popen(['java','-Xmx500m','-cp',f'{classes}:{jar}','com.chessvision.mobile.JavaHarness',
                       str(model/'maia3-23m.onnx'),str(model/'scratch-policy-v2.onnx')],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
lock=Lock()
shim="""<script>window.ChessVisionNative={request(id,mode,data){fetch('/__policy',{method:'POST',body:JSON.stringify({mode,data:JSON.parse(data)})}).then(r=>r.json()).then(scores=>window.__engineResult(id,scores,'')).catch(e=>window.__engineResult(id,null,String(e)));}};</script>"""
class Handler(SimpleHTTPRequestHandler):
    def guess_type(self,path):
        if path.endswith('.mjs'):return 'text/javascript'
        if path.endswith('.wasm'):return 'application/wasm'
        return super().guess_type(path)
    def finish_data(self,data,typ):
        self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',len(data));self.end_headers();self.wfile.write(data)
    def do_GET(self):
        if self.path in ('/','/index.html','/live.html'):
            p=(root/'app/assets'/('live.html' if self.path=='/live.html' else 'index.html')).read_text().replace('<script type="module"',shim+'<script type="module"')
            return self.finish_data(p.encode(),'text/html;charset=UTF-8')
        return super().do_GET()
    def do_POST(self):
        if self.path!='/__policy':return self.send_error(404)
        q=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        d=q['data'];n=d['count']
        i=lambda z:struct.pack('>'+str(len(z))+'i',*z)
        f=lambda z:struct.pack('>'+str(len(z))+'f',*z)
        req=(i([0,n,d['player'],d['opponent']])+f(d['tokens'])+i(d['indices'])) if q['mode']=='maia' else (i([1,n])+i(d['board'])+f(d['meta'])+i(d['legal']))
        with lock:
            java.stdin.write(req);java.stdin.flush()
            raw=java.stdout.read(n*4)
        return self.finish_data(json.dumps(struct.unpack('>'+str(n)+'f',raw)).encode(),'application/json')
try: ThreadingHTTPServer(('127.0.0.1',18140),partial(Handler,directory=str(root/'app/assets'))).serve_forever()
finally: java.terminate()
