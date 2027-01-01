package com.chessvision.mobile;
import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.*;
import java.io.*;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Only the bundled UI has access to the engine/native bridge. */
final class OfflineRuntime {
    static final String HOST="chessvision.local";
    private final Context context;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final WebView view;
    private volatile boolean destroyed;
    private final Map<String,Policy> policies=new HashMap<>();
    private final ThreadPoolExecutor engine=new ThreadPoolExecutor(1,1,0L,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<>(8));
    private final Ui ui;
    private final boolean account;
    interface Ui {
        default void notifications(){}
        default void complete(int count,boolean retry){}
        default void scanBoard(){}
        default void importPgn(){}
        default void startCapture(){}
        default void endCapture(){}
        default void overlay(String raw){}
    }
    OfflineRuntime(Context context,WebView view,String entry,Ui ui){
        this.context=context.getApplicationContext();this.view=view;this.ui=ui;account=entry.startsWith("index.html");
        WebSettings s=view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        view.addJavascriptInterface(new Bridge(),"ChessVisionNative");
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return !allowed(req.getUrl());}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req){
                try{
                    Uri u=req.getUrl();
                    if(account&&"https".equals(u.getScheme())&&"qxbjysrfwcaecltmycxc.supabase.co".equals(u.getHost())
                        &&u.getPort()==-1&&!req.isForMainFrame()&&u.getPath()!=null
                        &&(u.getPath().startsWith("/auth/v1/")||u.getPath().equals("/rest/v1/player_records")))return null;
                    if(!allowed(u)||!"GET".equals(req.getMethod())) return absent();
                    String path=u.getPath().substring(1);
                    if(path.isEmpty()) path="index.html";
                    if(!path.matches("[a-zA-Z0-9_./-]+")||path.contains("..")||path.startsWith("models/")) return absent();
                    String type=path.endsWith(".mjs")||path.endsWith(".js")?"text/javascript":
                        path.endsWith(".css")?"text/css":path.endsWith(".wav")?"audio/wav":path.endsWith(".webp")?"image/webp":path.endsWith(".png")?"image/png":
                        path.endsWith(".wasm")?"application/wasm":path.endsWith(".html")?"text/html":"text/plain";
                    return new WebResourceResponse(type, type.startsWith("text/")?"UTF-8":null, context.getAssets().open(path));
                }catch(Exception e){return absent();}
            }
        });

        view.loadUrl("https://"+HOST+"/"+entry);
    }
    void run(String js){if(!destroyed)view.evaluateJavascript(js,null);}
    void trim(){if(!destroyed)try{engine.execute(()->{for(Policy p:policies.values())try{p.close();}catch(Exception ignored){}policies.clear();});}catch(RejectedExecutionException ignored){}}
    void close(){
        destroyed=true;engine.getQueue().clear();
        engine.execute(()->{
            for(Policy p:policies.values())try{p.close();}catch(Exception ignored){}
            policies.clear();
        });
        engine.shutdown();
        view.removeJavascriptInterface("ChessVisionNative");view.destroy();
    }
    private boolean allowed(Uri uri){return "https".equals(uri.getScheme())&&HOST.equals(uri.getHost())&&(uri.getPort()==-1||uri.getPort()==443);}
    private WebResourceResponse absent(){
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private Policy policy(String mode) throws Exception {
        Policy existing=policies.get(mode);
        if(existing!=null)return existing;
        String file=switch(mode){case "maia" -> "maia3-23m.onnx";case "scratch" -> "scratch-policy-v2.onnx";case "chessformer" -> "chessformer-v0-int8.onnx";default->throw new IllegalArgumentException("Unknown model");};
        File local=new File(context.getCacheDir(),(mode.equals("chessformer")?"cf160-":"cv100-")+file);
        if(!local.isFile()){
            File staging=File.createTempFile("onnx_",".partial",context.getCacheDir());
            try{
                try(InputStream input=context.getAssets().open("models/"+file);var out=new FileOutputStream(staging)){
                    byte[] buffer=new byte[65536];
                    int count;
                    while((count=input.read(buffer))!=-1)out.write(buffer,0,count);
                }
                if(!staging.renameTo(local))throw new IOException("Could not stage offline model");
            }finally{staging.delete();}
        }
        Policy p=new Policy(local.getAbsolutePath());
        policies.put(mode,p);
        return p;
    }
    private RodentClient rodent() throws IOException {
        File root=new File(context.getFilesDir(),"rodent-v4");
        File dir=new File(root,"personalities");if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("Rodent data directory");
        for(String name:new String[]{"basic.ini","default.txt","dynamic.txt","defender.txt"}){
            File local=new File(dir,name);
            if(!local.isFile()){
                File tmp=File.createTempFile("rodent",".part",dir);
                try{try(var in=context.getAssets().open("rodent/personalities/"+name);var out=new FileOutputStream(tmp)){byte[] buf=new byte[8192];for(int n;(n=in.read(buf))!=-1;)out.write(buf,0,n);}
                    if(!tmp.renameTo(local))throw new IOException("Rodent data unavailable");
                }finally{tmp.delete();}
            }
        }
        return new RodentClient(new File(context.getApplicationInfo().nativeLibraryDir,"librodent.so").getAbsolutePath(),root);
    }
    private static float[] floats(JSONArray j,int n) throws Exception{
        if(j.length()!=n)throw new IOException("Wrong tensor size");
        float[] r=new float[n];
        for(int i=0;i<n;i++){r[i]=(float)j.getDouble(i);if(!Float.isFinite(r[i]))throw new IOException("Nonfinite input");}
        return r;
    }
    private static long[] longs(JSONArray j,int n) throws Exception{
        if(j.length()!=n)throw new IOException("Wrong tensor size");
        long[] r=new long[n];
        for(int i=0;i<n;i++)r[i]=j.getLong(i);
        return r;
    }
    private void result(int id, Object scores, String error){
        String js="window.__engineResult?.("+id+","+scores+","+JSONObject.quote(error)+")";
        handler.post(()->{if(!destroyed && view!=null)view.evaluateJavascript(js,null);});
    }
    public final class Bridge{
        @JavascriptInterface public String coachStatus(){return account?LocalCoach.status(context.getNoBackupFilesDir()):"";}
        @JavascriptInterface public boolean coachAction(String action,String id,String facts){return account&&LocalCoach.command(context.getNoBackupFilesDir(),action,id,facts);}
        @JavascriptInterface public String readLogin(){return account?SessionVault.get(context):"";}
        @JavascriptInterface public boolean saveLogin(String data){return account&&data!=null&&data.length()<8192&&SessionVault.set(context,data);}
        @JavascriptInterface public void notifications(){handler.post(()->{if(!destroyed)ui.notifications();});}
        @JavascriptInterface public void analyseLater(){AnalysisJob.schedule(context);}
        @JavascriptInterface public boolean busy(){return LiveOverlayService.sharing||MainActivity.visible;}
        @JavascriptInterface public void complete(int count,boolean retry){handler.post(()->{if(!destroyed)ui.complete(count,retry);});}
        @JavascriptInterface public boolean isSharing(){return LiveOverlayService.sharing;}
        @JavascriptInterface public void endCapture(){handler.post(()->{if(!destroyed)ui.endCapture();});}
        @JavascriptInterface public void scanBoard(){if(account)handler.post(()->{if(!destroyed)ui.scanBoard();});}
        @JavascriptInterface public void importPgn(){if(account)handler.post(()->{if(!destroyed)ui.importPgn();});}
        @JavascriptInterface public void startCapture(){handler.post(()->{if(!destroyed)ui.startCapture();});}
        @JavascriptInterface public void overlay(String raw){
            if(raw==null||raw.length()>196608)return;
            handler.post(()->{if(!destroyed)ui.overlay(raw);});
        }
        @JavascriptInterface public void request(int id,String mode,String raw){
            if(destroyed||raw==null||raw.length()>100000||id<1)return;
            try{
                engine.execute(()->{
                    if(destroyed)return;
                    try{
                        JSONObject q=new JSONObject(raw);
                        int n=q.getInt("count");
                        if(n<1||n>256)throw new IOException("Bad legal move count");
                        float[] scores;
                        if("rodent".equals(mode)){
                            JSONArray moves=q.getJSONArray("moves");
                            if(moves.length()!=n)throw new IOException("Wrong move count");
                            String move=rodent().bestMove(q.getString("fen"),q.getInt("elo"),q.getInt("ms"),q.getString("personality"));
                            scores=new float[n];boolean found=false;
                            for(int i=0;i<n;i++)if(move.equals(moves.getString(i))){scores[i]=1;found=true;}
                            if(!found)throw new IOException("Rodent returned illegal move");
                        }else if("chessformer".equals(mode)){
                            scores=policy(mode).chessformer(longs(q.getJSONArray("meta"),6),longs(q.getJSONArray("pieces"),128),floats(q.getJSONArray("ratings"),2),floats(q.getJSONArray("clocks"),3),longs(q.getJSONArray("froms"),16),longs(q.getJSONArray("promos"),48),longs(q.getJSONArray("indices"),n*4));
                        }else if("maia".equals(mode)){
                            Policy p=policy(mode);
                            long[] l=longs(q.getJSONArray("indices"),n);
                            int[] k=new int[n];for(int i=0;i<n;i++)k[i]=Math.toIntExact(l[i]);
                            scores=p.maia(floats(q.getJSONArray("tokens"),6144),q.getInt("player"),q.getInt("opponent"),k);
                        }else{
                            scores=policy(mode).scratch(longs(q.getJSONArray("board"),192),floats(q.getJSONArray("meta"),18),longs(q.getJSONArray("legal"),256),n);
                        }
                        JSONArray a=new JSONArray();
                        for(float f:scores)a.put((double)f);
                        result(id,a,"");
                    }catch(Exception | LinkageError e){android.util.Log.w("ChessVision","offline engine",e);result(id,"null",mode+" model could not start.");}
                });
            }catch(RejectedExecutionException e){result(id,"null","Engine is busy. Try again.");}
        }
    }

}

