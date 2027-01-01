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
    private final BoardFinder finder=new BoardFinder();
    private LiveBoard screen;
    private int[] pixels=new int[0],crop=new int[0];
    private View guide;
    private RectF outline;
    private boolean lastBlack;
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
        TextView title=label("Show the whole board anywhere in view.",19);
        body.addView(title);
        frame=new FrameLayout(this);
        
        body.addView(frame,new LinearLayout.LayoutParams(-1,0,1));
        preview=new TextureView(this);
        frame.addView(preview);
        preview.setSurfaceTextureListener(this);
        guide=new View(this){
            protected void onDraw(Canvas c){
                Paint p=new Paint();p.setColor(0xffa6de72);p.setStrokeWidth(6);p.setStyle(Paint.Style.STROKE);
                if(outline==null)return;
                float left=(getWidth()-preview.getWidth())/2f,top=(getHeight()-preview.getHeight())/2f;
                c.drawRoundRect(left+outline.left*preview.getWidth(),top+outline.top*preview.getHeight(),
                    left+outline.right*preview.getWidth(),top+outline.bottom*preview.getHeight(),12,12,p);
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
        worker.execute(()->{try{if(model!=null)model.close();if(screen!=null)screen.close();}catch(Exception ignored){}});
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
            boolean portrait=rotation%180!=0;
            int pw=portrait?best.height:best.width,ph=portrait?best.width:best.height;
            float fit=Math.min(frame.getWidth()/(float)pw,frame.getHeight()/(float)ph);
            preview.setLayoutParams(new FrameLayout.LayoutParams(Math.round(pw*fit),Math.round(ph*fit),Gravity.CENTER));
            camera.setPreviewTexture(preview.getSurfaceTexture());camera.startPreview();
            status.setText("Scanning on device…");waiting=true;
        }catch(Exception ex){stop();status.setText("Rear camera unavailable. Close other camera apps and retry.");}
    }
    private record Reading(String fen, boolean black, boolean clear, RectF box, String hint){}
    private Reading recognize(Bitmap image)throws Exception{
        int w=image.getWidth(),h=image.getHeight();
        if(pixels.length<w*h)pixels=new int[w*h];
        image.getPixels(pixels,0,w,0,0,w,h);
        BoardFinder.Box b=finder.find(pixels,w,h);
        RectF border=b==null?null:new RectF(b.x()/(float)w,b.y()/(float)h,
            (b.x()+b.w())/(float)w,(b.y()+b.h())/(float)h);
        // Flat boards on a laptop use the existing screen model, including its orientation output.
        if(b==null||Math.abs(b.h()-b.w())<.18*b.w()){
            try{
                if(screen==null)screen=new LiveBoard(getApplicationContext());
                Rect area=b==null?null:new Rect(b.x(),b.y(),b.x()+b.w(),b.y()+b.h());
                LiveBoard.Read result=screen.read(image,area);
                String fen=result.placement();
                Rect r=result.bounds();
                if(result.confidence()>.82&&fen.chars().filter(c->c=='K').count()==1&&fen.chars().filter(c->c=='k').count()==1){
                    return new Reading(fen,result.black(),result.confidence()>.96,
                        new RectF(r.left/(float)w,r.top/(float)h,r.right/(float)w,r.bottom/(float)h),"Checking screen…");
                }
            }catch(Exception unavailable){/* A physical board may not match the display model. */}
        }
        if(b==null)return new Reading("",false,false,null,"Searching for a board…");
        if(b.w()<270||b.h()<175)return new Reading("",false,false,border,"Board found · move a little closer");
        // Allow for perspective and pieces projecting above the back rank.
        double pad=Math.min(.18,Math.max(.035,(1-b.h()/(double)b.w())*.5));
        int x=Math.max(0,b.x()-(int)(pad*b.w()));
        int y=Math.max(0,b.y()-(int)(Math.max(.08,1.25*pad)*b.h()));
        int cw=Math.min(w,b.x()+b.w()+(int)(pad*b.w()))-x;
        int ch=Math.min(h,b.y()+b.h()+(int)(pad*2.1*b.h()))-y;
        if(crop.length<cw*ch)crop=new int[cw*ch];
        image.getPixels(crop,0,cw,x,y,cw,ch);
        if(model==null)throw new IOException("Model unavailable");
        String fen=model.read(crop,cw,ch);
        return new Reading(fen,!fen.isEmpty()&&BoardFinder.blackBelow(fen,crop,cw,ch),
            model.highConfidence(),border,"Board found · hold steady or move closer");
    }
    private void sample(){
        if(camera==null)return;
        int token=generation;
        float scale=Math.min(960f/preview.getWidth(),1280f/preview.getHeight());
        Bitmap image=preview.getBitmap(Math.round(preview.getWidth()*scale),Math.round(preview.getHeight()*scale));
        if(image==null){waiting=true;return;}
        worker.execute(()->{
            try{
                Reading result=recognize(image);
                runOnUiThread(()->{
                    if(token!=generation)return;
                    outline=result.box;guide.invalidate();
                    String fen=result.fen;
                    hits=fen.isEmpty()?0:fen.equals(last)&&result.black==lastBlack?hits+1:1;
                    last=fen;lastBlack=result.black;
                    if(hits>=3||(hits==2&&result.clear&&previousClear)){
                        long elapsed=android.os.SystemClock.elapsedRealtime()-firstFrame;
                        stop();setResult(RESULT_OK,new Intent().putExtra("placement",fen).putExtra("black",result.black).putExtra("elapsed",elapsed));
                        finish();overridePendingTransition(0,0);return;
                    }
                    status.setText(hits==0?result.hint:"Checking position…");
                    previousClear=result.clear;waiting=true;
                });
            }catch(Exception|LinkageError e){
                runOnUiThread(()->{if(token==generation){stop();status.setText("Camera model could not run on this device.");}});
            }finally{image.recycle();}
        });
    }
}
