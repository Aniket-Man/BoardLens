package com.chessvision.mobile;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.hardware.display.*;
import android.media.projection.MediaProjectionManager;
import android.provider.Settings;
import android.webkit.WebView;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.Toast;

public class MainActivity extends Activity {
    private OfflineRuntime web;
    static volatile boolean visible;
    private WebView screenView;
    private boolean requesting,waitingForPermission;
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16,22,16));
        WebView view=new WebView(this);screenView=view;view.setBackgroundColor(Color.rgb(16,22,16));
        root.addView(view,new FrameLayout.LayoutParams(-1,-1));
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,insets)->{
                var x=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(x.left,x.top,x.right,x.bottom);return insets;
            });
        }
        setContentView(root);root.requestApplyInsets();
        web=new OfflineRuntime(this,view,"training".equals(getIntent().getAction())?"index.html#training":"index.html",new OfflineRuntime.Ui(){
            public void notifications(){if(Build.VERSION.SDK_INT>=33)requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},83);else Toast.makeText(MainActivity.this,"Check notification settings for BoardLens",Toast.LENGTH_SHORT).show();}
            @Override public void overlay(String raw){if(getIntent().hasExtra("setup"))web.run("window.practice?.("+org.json.JSONObject.quote(getIntent().getStringExtra("setup"))+")");}
            @Override public void scanBoard(){if(visible)startActivityForResult(new Intent(MainActivity.this,CameraScan.class),397);}
            @Override public void importPgn(){
                try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(i,396);}
                catch(ActivityNotFoundException ex){Toast.makeText(MainActivity.this,"No file picker available. Paste PGN instead.",Toast.LENGTH_LONG).show();}
            }
            @Override public void startCapture(){requestProjection();}
            @Override public void endCapture(){stopService(new Intent(MainActivity.this,LiveOverlayService.class));}
        });
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);if(web!=null&&i.hasExtra("setup"))web.run("window.practice?.("+org.json.JSONObject.quote(i.getStringExtra("setup"))+")");}
    private void requestProjection(){
        if(requesting)return;
        if(!Settings.canDrawOverlays(this)){
            try{
                waitingForPermission=true;startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));
                Toast.makeText(this,"Allow BoardLens to display over other apps, then return here.",Toast.LENGTH_LONG).show();
            }catch(ActivityNotFoundException e){Toast.makeText(this,"This device does not offer floating windows.",Toast.LENGTH_LONG).show();}
            return;
        }
        requesting=true;
        try{
            MediaProjectionManager mgr=getSystemService(MediaProjectionManager.class);
            startActivityForResult(mgr.createScreenCaptureIntent(),395);
        }catch(RuntimeException e){
            requesting=false;Toast.makeText(this,"Screen sharing isn't available.",Toast.LENGTH_LONG).show();
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==397){
            if(result==RESULT_OK&&data!=null&&web!=null)web.run("window.openScan?.("+org.json.JSONObject.quote(data.getStringExtra("placement"))+","+data.getLongExtra("elapsed",0)+","+data.getBooleanExtra("black",false)+","+data.getLongExtra("startup",0)+")");
            return;
        }
        if(request==396){
            if(result!=RESULT_OK||data==null||data.getData()==null)return;
            Uri uri=data.getData();
            new Thread(()->{
                try(java.io.InputStream input=getContentResolver().openInputStream(uri)){
                    if(input==null)throw new java.io.IOException("No file");
                    java.io.ByteArrayOutputStream buf=new java.io.ByteArrayOutputStream();byte[] chunk=new byte[8192];int count;
                    while((count=input.read(chunk))!=-1){if(buf.size()+count>1000000)throw new java.io.IOException("File too large");buf.write(chunk,0,count);}
                    byte[] raw=buf.toByteArray();
                    String pgn=java.nio.charset.StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(raw)).toString();
                    runOnUiThread(()->{if(web!=null)web.run("window.boardLensImportPgn?.("+org.json.JSONObject.quote(pgn)+")");});
                }catch(Exception err){runOnUiThread(()->Toast.makeText(this,"Choose a single PGN text file (up to 1 MB).",Toast.LENGTH_LONG).show());}
            },"pgn-reader").start();
            return;
        }
        if(request!=395)return;
        requesting=false;
        if(result!=RESULT_OK||data==null)return;
        stopService(new Intent(this,LiveOverlayService.class));
        try{
            startForegroundService(new Intent(this,LiveOverlayService.class).putExtra("consent",data).putExtra("result",result));
        }catch(RuntimeException e){
            android.util.Log.e("ChessVision","Android rejected starting the overlay service",e);
            Toast.makeText(this,"Live Overlay: keep ChessVision open and start a new screen-sharing session.",Toast.LENGTH_LONG).show();
        }
    }
    @Override protected void onResume(){
        super.onResume();visible=true;
        if(waitingForPermission){
            waitingForPermission=false;
            if(Settings.canDrawOverlays(this))requestProjection();
        }
    }
    @Override public void onBackPressed(){
        if(web==null){super.onBackPressed();return;}
        screenView.evaluateJavascript("window.boardLensBack?.() || false",result->{
            if(!"true".equals(result))moveTaskToBack(true);
        });
    }
    @Override protected void onPause(){visible=false;AnalysisJob.schedule(this);if(web!=null)web.run("window.chessVisionPause?.()");super.onPause();}
    @Override protected void onDestroy(){if(web!=null)web.close();super.onDestroy();}
}

