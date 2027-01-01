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

    private long firstFrame;
    private PhotoLocator locator;
    private int sensorWidth,sensorHeight,rotation;
    private int[] signature;
    private BoardFinder.Box tracked;
    private int step,trackAge;
    private double trackedPad;
    private final int[] sidePixels=new int[192*192];
    private boolean zoomed;
    private RadioGroup side;
    private Button resetZoom;
    private static final int AUTO=101,WHITE=102,BLACK=103;
    private byte[] asset(String name)throws IOException{
        try(InputStream in=getAssets().open("models/"+name+".onnx")){
            byte[] bytes=new byte[in.available()];
            new DataInputStream(in).readFully(bytes);
            return bytes;
        }
    }
    private void prepareModel(){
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
        worker.execute(()->{try{if(locator!=null)locator.close();if(model!=null)model.close();if(screen!=null)screen.close();}catch(Exception ignored){}});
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
            worker.execute(()->{step=0;tracked=null;signature=null;});
            next();
        }catch(Exception ex){stop();status.setText("Rear camera unavailable. Close other camera apps and retry.");}
    }
    private record Reading(String fen, boolean black, boolean clear, RectF box, String hint){}
    private Reading recognize(SensorFrame frame,int choice)throws Exception{
        int w=frame.width,h=frame.height;
        BoardFinder.Box b=null;
        if(tracked!=null&&trackAge<3&&SensorFrame.steady(signature,frame.signature(tracked))){
            b=tracked;trackAge++;
        }else{
            trackAge=0;tracked=null;
            if(locator!=null)b=locator.locate(frame,step%2==0?224:144);
            if(b==null&&locator!=null)b=locator.locate(frame,step%2==0?144:288);
        }
        boolean classical=false;
        if(b==null){
            int sw=480,sh=sw*h/w;
            if(pixels.length<sw*sh)pixels=new int[sw*sh];
            frame.crop(new BoardFinder.Box(0,0,w,h),pixels,sw,sh);
            BoardFinder.Box grid=finder.find(pixels,sw,sh);
            if(grid!=null){
                b=new BoardFinder.Box(grid.x()*w/sw,grid.y()*h/sh,grid.w()*w/sw,grid.h()*h/sh);
                classical=true;
            }
        }
        step++;
        RectF border=b==null?null:new RectF(b.x()/(float)w,b.y()/(float)h,
            (b.x()+b.w())/(float)w,(b.y()+b.h())/(float)h);
        if(b==null&&step%3!=0)return new Reading("",false,false,null,"Searching for the board…");
        if(b!=null&&(b.w()<190||b.h()<120))return new Reading("",false,false,border,"Board found · move closer for detail");
        if(b==null||Math.abs(b.h()-b.w())<.16*b.w()){
            // Digital boards have flat sprites. Use the screen model on the native crop.
            BoardFinder.Box region=b==null?new BoardFinder.Box(0,0,w,h):b;
            int sw=Math.min(region.w(),b==null?640:512),sh=sw*region.h()/region.w();
            if(pixels.length<sw*sh)pixels=new int[sw*sh];
            frame.crop(region,pixels,sw,sh);
            Bitmap image=Bitmap.createBitmap(pixels,sw,sh,Bitmap.Config.ARGB_8888);
            try{
                if(screen==null)screen=new LiveBoard(getApplicationContext());
                LiveBoard.Read result=screen.read(image,b==null?null:new Rect(0,0,sw,sh),choice==AUTO?null:choice==BLACK);
                String fen=result.placement();
                if(result.confidence()>.82&&fen.chars().filter(c->c=='K').count()==1&&fen.chars().filter(c->c=='k').count()==1){
                    remember(frame,b);
                    return new Reading(fen,result.black(),result.confidence()>.96,border,"Checking screen…");
                }
            }catch(Exception unavailable){/* The flat-board model may reject a physical set. */}
            finally{image.recycle();}
        }
        if(b==null)return new Reading("",false,false,null,"Searching for the board…");
        if(model==null)throw new IOException("Piece model unavailable");
        double pad=classical?Math.min(.18,Math.max(.035,(1-b.h()/(double)b.w())*.5)):(tracked!=null?trackedPad:(step%2==0?.08:.105));
        int x=Math.max(0,b.x()-(int)(pad*b.w()));
        int y=Math.max(0,b.y()-(int)(Math.max(.08,1.25*pad)*b.h()));
        int cw=Math.min(w,b.x()+b.w()+(int)(pad*b.w()))-x;
        int ch=Math.min(h,b.y()+b.h()+(int)(pad*2.1*b.h()))-y;
        int tw=Math.min(960,cw),th=ch*tw/cw;
        if(crop.length<tw*th)crop=new int[tw*th];
        frame.crop(new BoardFinder.Box(x,y,cw,ch),crop,tw,th);
        String fen=model.read(crop,tw,th);
        if(fen.isEmpty())tracked=null;
        else {
            if(!classical){trackedPad=pad;remember(frame,b);}
            // Exclude background and piece headroom from orientation evidence.
            if(choice==AUTO)frame.crop(b,sidePixels,192,192);
        }
        return new Reading(fen,!fen.isEmpty()&&choice==AUTO&&BoardFinder.blackBelow(fen,sidePixels,192,192),
            model.highConfidence(),border,"Board found · hold steady");
    }
    private void remember(SensorFrame frame,BoardFinder.Box b){
        if(b!=null&&tracked==null){tracked=b;signature=frame.signature(b);}
    }
    private boolean setZoom(int index){
        if(camera==null)return false;
        try{
            Camera.Parameters p=camera.getParameters();
            p.setZoom(index);camera.setParameters(p);hits=0;
            worker.execute(()->tracked=null);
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
                        if(hits==0&&enlarge(outline)){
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
                        status.setText(hits==0?result.hint:"Checking position…");
                        next();
                    });
                }catch(Exception|LinkageError e){
                    runOnUiThread(()->{if(token==generation){stop();status.setText("Camera recognition unavailable. Reopen the scanner.");}});
                }
            });
        });
    }
}
