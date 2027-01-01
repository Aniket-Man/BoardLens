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
    private ChessCam chessCam;
    private ScanReader reader;
    private Fenshot screen;
    private int[] pixels=new int[0];
    private boolean digital;
    private View guide;
    private RectF outline;
    private boolean lastBlack;

    private long firstFrame;
    private PhotoLocator locator;
    private int sensorWidth,sensorHeight,rotation;
    private boolean zoomed;
    private RadioGroup side;
    private Button resetZoom;
    private static final int AUTO=101,WHITE=102,BLACK=103;
    private byte[] asset(String name)throws IOException{
        try(InputStream in=getAssets().open("models/"+name+(name.equals("chesscam")?".tflite":".onnx"))){
            byte[] bytes=new byte[in.available()];
            new DataInputStream(in).readFully(bytes);
            return bytes;
        }
    }
    private void prepareModel(){
        try{
            chessCam=new ChessCam(asset("chesscam"));
            reader=new ScanReader(chessCam);
        }catch(Exception|LinkageError e){android.util.Log.e("BoardLens","ChessCam initialization failed",e);}
        try{screen=new Fenshot(asset("fenshot"));}catch(Exception|LinkageError e){android.util.Log.e("BoardLens","Fenshot initialization failed",e);}
        try{locator=new PhotoLocator(asset("grid"));}catch(Exception|LinkageError ignored){}
        try{model=new CameraModel(asset("camera"));}catch(Exception|LinkageError ignored){}
    }
    private TextureView preview;
    private FrameLayout frame;
    private TextView status;
    private boolean active;
    private int generation,hits;
    private String last="";


    public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout body=new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER);
        body.setBackgroundColor(Color.rgb(16,22,16));
        body.setFitsSystemWindows(true);
        TextView title=label("Which side is nearest to you?",19);
        body.addView(title);
        side=new RadioGroup(this);side.setOrientation(LinearLayout.HORIZONTAL);
        String[] options={"Auto","White","Black"};
        int[] identifiers={AUTO,WHITE,BLACK};
        for(int i=0;i<3;i++){
            RadioButton b=new RadioButton(this);b.setId(identifiers[i]);b.setText(options[i]);
            b.setTextColor(Color.WHITE);side.addView(b);
        }
        side.check(getPreferences(0).getInt("nearSide",AUTO));
        side.setOnCheckedChangeListener((group,id)->{
            getPreferences(0).edit().putInt("nearSide",id).apply();
            hits=0;
        });
        body.addView(side);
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
        Button cancel=new Button(this);cancel.setText("Cancel");cancel.setOnClickListener(v->finish());LinearLayout controls=new LinearLayout(this);
        resetZoom=new Button(this);resetZoom.setText("Reset zoom");resetZoom.setVisibility(View.GONE);
        resetZoom.setOnClickListener(v->{setZoom(0);resetZoom.setVisibility(View.GONE);});
        controls.addView(resetZoom);controls.addView(cancel);body.addView(controls);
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
        worker.execute(()->{
            for(AutoCloseable resource:new AutoCloseable[]{chessCam,screen,locator,model}){
                try{if(resource!=null)resource.close();}catch(Exception ignored){}
            }
        });
        worker.shutdown();super.onDestroy();
    }
    public void onSurfaceTextureAvailable(SurfaceTexture s,int w,int h){start();}
    public boolean onSurfaceTextureDestroyed(SurfaceTexture s){stop();return true;}
    public void onSurfaceTextureSizeChanged(SurfaceTexture s,int w,int h){}
    public void onSurfaceTextureUpdated(SurfaceTexture s){}
    private void stop(){
        generation++;hits=0;firstFrame=0;zoomed=false;
        if(camera!=null){camera.setOneShotPreviewCallback(null);camera.release();camera=null;}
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
                .filter(s->s.width<=1920&&s.height<=1440)
                .max(java.util.Comparator.comparingInt(s->s.width*s.height)).orElse(params.getPreviewSize());
            params.setPreviewSize(best.width,best.height);
            params.setPreviewFormat(ImageFormat.NV21);
            var modes=params.getSupportedFocusModes();
            if(modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            else if(modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO))
                params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO);
            camera.setParameters(params);
            sensorWidth=best.width;sensorHeight=best.height;
            rotation=(info.orientation-getWindowManager().getDefaultDisplay().getRotation()*90+360)%360;
            camera.setDisplayOrientation(rotation);
            boolean portrait=rotation%180!=0;
            int pw=portrait?best.height:best.width,ph=portrait?best.width:best.height;
            float fit=Math.min(frame.getWidth()/(float)pw,frame.getHeight()/(float)ph);
            preview.setLayoutParams(new FrameLayout.LayoutParams(Math.round(pw*fit),Math.round(ph*fit),Gravity.CENTER));
            camera.setPreviewTexture(preview.getSurfaceTexture());camera.startPreview();
            status.setText("Show the whole board · scanning on device");
            resetZoom.setVisibility(View.GONE);
            worker.execute(this::resetTracking);
            next();
        }catch(Exception ex){stop();status.setText("Rear camera unavailable. Close other camera apps and retry.");}
    }
    private record Reading(String fen, boolean black, boolean clear, RectF box, String hint){}
    private void resetTracking(){
        if(reader!=null)reader.reset();
        digital=false;
    }
    private static Reading display(SensorFrame frame,ScanReader.Result r){
        var b=r.box();
        RectF border=new RectF(b.x()/(float)frame.width,b.y()/(float)frame.height,
            (b.x()+b.w())/(float)frame.width,(b.y()+b.h())/(float)frame.height);
        return new Reading(r.fen(),r.black(),r.strong(),border,r.source());
    }
    private ScanReader.Result screenRead(SensorFrame frame,Boolean choice)throws Exception{
        if(screen==null)return null;
        int w=Math.min(720,frame.width),h=w*frame.height/frame.width;
        if(pixels.length<w*h)pixels=new int[w*h];
        frame.crop(new BoardFinder.Box(0,0,frame.width,frame.height),pixels,w,h);
        var grid=finder.find(pixels,w,h);
        if(grid==null)return null;
        var area=new BoardFinder.Box(grid.x()*frame.width/w,grid.y()*frame.height/h,
            grid.w()*frame.width/w,grid.h()*frame.height/h);
        var warp=finder.projection(frame.width,frame.height);
        var result=screen.read(frame,area,warp,choice);
        if(result==null&&warp!=null)result=screen.read(frame,area,null,choice);
        return result;
    }
    private Reading recognize(SensorFrame frame,int choice)throws Exception{
        Boolean sideOverride=choice==AUTO?null:choice==BLACK;
        if(reader==null&&screen==null)throw new IOException("Scanner models unavailable");
        // Reuse the successful path on consecutive frames. Reacquire after a miss.
        boolean triedScreen=digital;
        ScanReader.Result result=null;
        if(digital){
            result=screenRead(frame,sideOverride);
            if(result!=null)return display(frame,result);
            digital=false;
        }
        if(reader!=null){
            result=reader.read(frame,sideOverride,model);
            if(result!=null&&!result.fen().isEmpty())return display(frame,result);
        }
        if(!triedScreen){
            var tiles=screenRead(frame,sideOverride);
            if(tiles!=null){digital=true;return display(frame,tiles);}
        }
        // A distant board can be too small for reliable full-frame square queries.
        if(result==null&&locator!=null){
            var b=locator.locate(frame,224);
            if(b!=null){
                if(screen!=null&&Math.abs(b.w()-b.h())<.18*b.w()){
                    var tiles=screen.read(frame,b,null,sideOverride);
                    if(tiles!=null){digital=true;return display(frame,tiles);}
                }
                int dx=b.w()/10,dy=b.h()/6;
                int x=Math.max(0,b.x()-dx),y=Math.max(0,b.y()-dy);
                var crop=new BoardFinder.Box(x,y,Math.min(frame.width,b.x()+b.w()+dx)-x,
                        Math.min(frame.height,b.y()+b.h()+dy)-y);
                if(reader!=null&&b.w()>=160&&b.h()>=110)
                    result=reader.readCandidate(frame,crop,sideOverride,model);
                if(result==null)result=new ScanReader.Result("",false,false,b,"Board found · move closer for detail");
            }
        }
        if(result!=null)return display(frame,result);
        String hint=reader==null?"Physical scanner unavailable · screen mode only":"Searching for a board…";
        return new Reading("",false,false,null,hint);
    }
    private boolean setZoom(int index){
        if(camera==null)return false;
        try{
            Camera.Parameters p=camera.getParameters();
            p.setZoom(index);camera.setParameters(p);hits=0;
            worker.execute(this::resetTracking);
            return true;
        }catch(RuntimeException ignored){return false;}
    }
    private boolean enlarge(RectF box){
        if(zoomed||box==null)return false;
        try{
            Camera.Parameters p=camera.getParameters();
            if(!p.isZoomSupported())return false;
            float limit=SensorFrame.zoomLimit(box.left,box.top,box.right,box.bottom,
                rotation%180==0?sensorWidth:sensorHeight);
            int index=0;
            for(int i=1;i<=p.getMaxZoom();i++)if(p.getZoomRatios().get(i)<=limit*100)index=i;
            if(index==0||p.getZoomRatios().get(index)<118)return false;
            zoomed=true;
            if(!setZoom(index))return false;
            resetZoom.setVisibility(View.VISIBLE);status.setText("Zooming in on the board…");return true;
        }catch(RuntimeException ignored){return false;}
    }
    // Request only one fresh frame at a time. No bitmap readback on the UI thread.
    private void next(){
        if(camera==null)return;
        int token=generation;
        camera.setOneShotPreviewCallback((bytes,source)->{
            if(token!=generation||camera!=source)return;
            if(bytes==null){preview.postDelayed(()->{if(generation==token)next();},80);return;}
            if(firstFrame==0)firstFrame=android.os.SystemClock.elapsedRealtime();
            int choice=side.getCheckedRadioButtonId();
            SensorFrame input=new SensorFrame(bytes,sensorWidth,sensorHeight,rotation);
            worker.execute(()->{
                try{
                    Reading result=recognize(input,choice);
                    runOnUiThread(()->{
                        if(token!=generation)return;
                        if(choice!=side.getCheckedRadioButtonId()){next();return;}
                        outline=result.box;guide.invalidate();
                        if(hits==0&&result.fen.isEmpty()&&enlarge(outline)){
                            preview.postDelayed(()->{if(token==generation)next();},110);return;
                        }
                        int selected=side.getCheckedRadioButtonId();
                        boolean black=selected==AUTO?result.black:selected==BLACK;
                        String fen=result.fen;
                        hits=fen.isEmpty()?0:fen.equals(last)&&black==lastBlack?hits+1:1;
                        last=fen;lastBlack=black;
                        if(hits>=2&&(result.clear||outline==null||outline.width()>=.24f||hits>=3)){
                            long elapsed=android.os.SystemClock.elapsedRealtime()-firstFrame;
                            stop();setResult(RESULT_OK,new Intent().putExtra("placement",fen).putExtra("black",black).putExtra("elapsed",elapsed));
                            finish();overridePendingTransition(0,0);return;
                        }
                        status.setText(hits==0?result.hint:"Checking position · "+result.hint);
                        next();
                    });
                }catch(Exception|LinkageError e){
                    runOnUiThread(()->{if(token==generation){stop();status.setText("Camera recognition unavailable. Reopen the scanner.");}});
                }
            });
        });
    }
}
