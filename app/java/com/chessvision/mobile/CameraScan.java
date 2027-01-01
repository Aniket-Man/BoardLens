package com.chessvision.mobile;

import android.app.Activity;
import android.content.Intent;
import android.graphics.*;
import android.hardware.Camera;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.concurrent.*;

@SuppressWarnings("deprecation")
public final class CameraScan extends Activity implements TextureView.SurfaceTextureListener {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private Camera camera;
    private CameraModel model;
    private final int[] pixels=new int[960*960];
    private boolean previousClear;
    private long firstFrame;
    private boolean waiting;
    private void prepareModel(){
        if(model!=null)return;
        try(InputStream in=getAssets().open("models/camera.onnx")){
            byte[] bytes=new byte[in.available()];
            new DataInputStream(in).readFully(bytes);
            model=new CameraModel(bytes);
        }catch(Exception|LinkageError ignored){
            // Surface the failure on the preview if the model is still unavailable.
        }
    }
    private TextureView preview;
    private FrameLayout frame;
    private TextView status;
    private boolean active;
    private int generation,hits;
    private String last="";
    private final Runnable sample=this::sample;

    public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout body=new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER);
        body.setBackgroundColor(Color.rgb(16,22,16));
        body.setFitsSystemWindows(true);
        TextView title=label("Fit all 64 squares and piece tops inside the frame. Hold steady.",19);
        body.addView(title);
        frame=new FrameLayout(this);
        int side=(int)Math.min(getResources().getDisplayMetrics().widthPixels*.95,getResources().getDisplayMetrics().heightPixels*.57);
        body.addView(frame,new LinearLayout.LayoutParams(side,side));
        preview=new TextureView(this);
        frame.addView(preview);
        preview.setSurfaceTextureListener(this);
        View guide=new View(this){
            protected void onDraw(Canvas c){
                Paint p=new Paint();p.setColor(0xffa6de72);p.setStrokeWidth(6);p.setStyle(Paint.Style.STROKE);
                c.drawRect(1,1,getWidth()-1,getHeight()-1,p);
            }
        };
        frame.addView(guide);
        status=label("Starting camera…",16);
        body.addView(status);
        Button cancel=new Button(this);cancel.setText("Cancel");cancel.setOnClickListener(v->finish());body.addView(cancel);
        setContentView(body);
        worker.execute(this::prepareModel);
        if(!allowed())requestPermissions(new String[]{android.Manifest.permission.CAMERA},17);
    }
    private TextView label(String s,int size){
        TextView v=new TextView(this);v.setText(s);v.setTextColor(Color.WHITE);v.setGravity(Gravity.CENTER);
        v.setTextSize(size);v.setPadding(24,25,24,25);return v;
    }
    private boolean allowed(){return checkSelfPermission(android.Manifest.permission.CAMERA)==0;}
    public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        if(allowed())start();else status.setText("Allow Camera in Android settings to scan a board.");
    }
    protected void onResume(){super.onResume();active=true;start();}
    protected void onPause(){active=false;stop();super.onPause();}
    protected void onDestroy(){
        worker.execute(()->{try{if(model!=null)model.close();}catch(Exception ignored){}});
        worker.shutdown();super.onDestroy();
    }
    public void onSurfaceTextureAvailable(SurfaceTexture s,int w,int h){start();}
    public boolean onSurfaceTextureDestroyed(SurfaceTexture s){stop();return true;}
    public void onSurfaceTextureSizeChanged(SurfaceTexture s,int w,int h){}
    public void onSurfaceTextureUpdated(SurfaceTexture s){
        if(camera==null)return;
        if(firstFrame==0)firstFrame=android.os.SystemClock.elapsedRealtime();
        if(waiting){waiting=false;preview.post(sample);}
    }
    private void stop(){
        generation++;hits=0;waiting=false;previousClear=false;firstFrame=0;preview.removeCallbacks(sample);
        if(camera!=null){camera.release();camera=null;}
    }
    private void start(){
        if(!active||!allowed()||camera!=null||!preview.isAvailable())return;
        try{
            Camera.CameraInfo info=new Camera.CameraInfo();
            int id=0;
            for(;id<Camera.getNumberOfCameras();id++){
                Camera.getCameraInfo(id,info);
                if(info.facing==Camera.CameraInfo.CAMERA_FACING_BACK)break;
            }
            camera=Camera.open(id);
            Camera.Parameters params=camera.getParameters();
            Camera.Size best=params.getSupportedPreviewSizes().stream()
                .min(java.util.Comparator.comparingInt(s->Math.abs(s.height-960)+Math.abs(s.width-1280))).get();
            params.setPreviewSize(best.width,best.height);
            if(params.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            camera.setParameters(params);
            int rotation=(info.orientation-getWindowManager().getDefaultDisplay().getRotation()*90+360)%360;
            camera.setDisplayOrientation(rotation);
            int size=frame.getWidth(),longEdge=Math.round(size*best.width/(float)best.height);
            boolean portrait=rotation%180!=0;
            preview.setLayoutParams(new FrameLayout.LayoutParams(portrait?size:longEdge,portrait?longEdge:size,Gravity.CENTER));
            camera.setPreviewTexture(preview.getSurfaceTexture());camera.startPreview();
            status.setText("Scanning on device…");waiting=true;
        }catch(Exception ex){stop();status.setText("Rear camera unavailable. Close other camera apps and retry.");}
    }
    private void sample(){
        if(camera==null)return;
        int token=generation,n=Math.min(frame.getWidth(),960);
        float scale=n/(float)frame.getWidth();
        Bitmap image=preview.getBitmap(Math.round(preview.getWidth()*scale),Math.round(preview.getHeight()*scale));
        if(image==null){waiting=true;return;}
        worker.execute(()->{
            try{
                image.getPixels(pixels,0,n,(image.getWidth()-n)/2,(image.getHeight()-n)/2,n,n);
                image.recycle();
                if(model==null)throw new IOException("Model unavailable");
                String fen=model.read(pixels,n,n);
                boolean clear=model.highConfidence();
                runOnUiThread(()->{
                    if(token!=generation)return;
                    hits=fen.isEmpty()?0:fen.equals(last)?hits+1:1;last=fen;
                    if(hits>=3||(hits==2&&clear&&previousClear)){
                        long elapsed=android.os.SystemClock.elapsedRealtime()-firstFrame;
                        stop();setResult(RESULT_OK,new Intent().putExtra("placement",fen).putExtra("elapsed",elapsed));
                        finish();overridePendingTransition(0,0);return;
                    }
                    status.setText(hits==0?"Centre the board and avoid glare":"Checking position…");
                    previousClear=clear;waiting=true;
                });
            }catch(Exception|LinkageError e){
                runOnUiThread(()->{if(token==generation){stop();status.setText("Camera model could not run on this device.");}});
            }
        });
    }
}
