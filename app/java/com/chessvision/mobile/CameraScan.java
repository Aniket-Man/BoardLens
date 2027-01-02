package com.chessvision.mobile;

import android.app.Activity;
import android.content.Intent;
import android.graphics.*;

import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.concurrent.*;

@SuppressWarnings("deprecation")
public final class CameraScan extends Activity implements TextureView.SurfaceTextureListener {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private LiveFeed camera;
    private volatile boolean guided=true;
    private final GuidedCapture capture=new GuidedCapture();
    private Bitmap frozen;
    private void releaseShot(){frozen=null;guide.invalidate();}
    private void drawGuide(Canvas c,Paint p){
        float s=Math.min(preview.getWidth(),preview.getHeight());
        if(s<=0)return;
        float cx=c.getWidth()/2f,cy=c.getHeight()/2f,d=s*GuidedCapture.FRACTION/2;
        RectF box=new RectF(cx-d,cy-d,cx+d,cy+d);
        if(frozen!=null){
            c.drawColor(0xff101610);
            c.drawBitmap(frozen,null,new RectF(cx-s/2,cy-s/2,cx+s/2,cy+s/2),null);
        }
        p.setStyle(Paint.Style.FILL);p.setColor(0x91000000);
        c.save();c.clipOutRect(box);c.drawRect(0,0,c.getWidth(),c.getHeight(),p);c.restore();
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(3);p.setColor(0xccffffff);
        c.drawRect(box,p);
        p.setColor(frozen==null?0xffb3ed78:0xff42eed3);p.setStrokeWidth(9);
        for(int i:new int[]{-1,1})for(int j:new int[]{-1,1}){
            float x=cx+i*d,y=cy+j*d;
            c.drawLine(x,y,x-i*d*.18f,y,p);c.drawLine(x,y,x,y-j*d*.18f,p);
        }
    }
    private volatile int choice=AUTO,mode=201,revision;
    private int applied=-1;
    private RectF metered;
    private String source="";
    private final ScreenPass fast=new ScreenPass();
    private final Thread physicalLoader=new Thread(this::preparePhysical,"PhysicalModels");
    private ChessCam chessCam;
    private volatile ScanReader reader;
    private Fenshot screen;
    private long firstImage,readTime;
    private boolean digital;
    private int attempt;
    private BoardFinder.Box gridArea;
    private View guide;
    private RectF outline;
    private boolean lastBlack;

    private long firstFrame;
    private volatile PhotoLocator locator;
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
    private void preparePhysical(){
        try{
            chessCam=new ChessCam(asset("chesscam"));
            reader=new ScanReader(chessCam);
        }catch(Exception|LinkageError e){android.util.Log.e("BoardLens","ChessCam initialization failed",e);}

        try{locator=new PhotoLocator(asset("grid"));}catch(Exception|LinkageError ignored){}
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
        TextView title=label("Nearest side",16);
        body.addView(title);
        side=new RadioGroup(this);side.setOrientation(LinearLayout.HORIZONTAL);
        String[] options={"Auto","White","Black"};
        int[] identifiers={AUTO,WHITE,BLACK};
        for(int i=0;i<3;i++){
            RadioButton b=new RadioButton(this);b.setId(identifiers[i]);b.setText(options[i]);
            b.setTextColor(Color.WHITE);side.addView(b);
        }
        side.check(AUTO);
        side.setOnCheckedChangeListener((group,id)->{
            choice=id;revision++;releaseShot();
            hits=0;
        });
        body.addView(side);
        RadioGroup modes=new RadioGroup(this);modes.setOrientation(LinearLayout.HORIZONTAL);
        for(int i=0;i<3;i++){
            RadioButton b=new RadioButton(this);b.setId(201+i);
            b.setText(new String[]{"Auto","Screen","Physical"}[i]);
            b.setTextColor(Color.WHITE);modes.addView(b);
        }
        modes.check(201);
        modes.setOnCheckedChangeListener((g,id)->{mode=id;revision++;hits=0;releaseShot();});
        body.addView(modes);
        frame=new FrameLayout(this);
        
        body.addView(frame,new LinearLayout.LayoutParams(-1,0,1));
        preview=new TextureView(this);
        frame.addView(preview);
        preview.setSurfaceTextureListener(this);
        guide=new View(this){
            protected void onDraw(Canvas c){
                Paint p=new Paint();p.setColor(0xffa6de72);p.setStrokeWidth(6);p.setStyle(Paint.Style.STROKE);
                if(guided){drawGuide(c,p);return;}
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
        resetZoom.setOnClickListener(v->{if(camera!=null)camera.target(null,1);revision++;hits=0;metered=null;resetZoom.setVisibility(View.GONE);});
        Button toggle=new Button(this);toggle.setText("Free scan");
        toggle.setOnClickListener(v->{
            guided=!guided;revision++;hits=0;outline=null;metered=null;zoomed=false;
            if(camera!=null)camera.target(null,1);
            resetZoom.setVisibility(View.GONE);releaseShot();
            toggle.setText(guided?"Free scan":"Guided scan");
            status.setText(guided?"Fit the board inside the square":"Looking anywhere in view…");
        });
        controls.addView(toggle);
        controls.addView(resetZoom);controls.addView(cancel);body.addView(controls);
        setContentView(body);
        worker.execute(()->{
            try{screen=new Fenshot(asset("fenshot"));}catch(Exception|LinkageError e){android.util.Log.e("BoardLens","Fenshot initialization failed",e);}
        });
        physicalLoader.start();
        if(!allowed())requestPermissions(new String[]{android.Manifest.permission.CAMERA},17);
    }
    private TextView label(String s,int size){
        TextView v=new TextView(this);v.setText(s);v.setTextColor(Color.WHITE);v.setGravity(Gravity.CENTER);
        v.setTextSize(size);v.setPadding(16,12,16,12);return v;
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
            try{physicalLoader.join();}catch(InterruptedException ex){Thread.currentThread().interrupt();}
            for(AutoCloseable resource:new AutoCloseable[]{chessCam,screen,locator}){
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
        revision++;metered=null;outline=null;releaseShot();
        if(camera!=null){camera.close();camera=null;}
    }
    private void start(){
        if(!active||!allowed()||camera!=null||!preview.isAvailable())return;
        int token=++generation;
        camera=new LiveFeed(worker,new LiveFeed.Listener(){
            public void error(String message){
                if(token==generation){stop();status.setText(message+" · reopen scanner");}
            }
            public void frame(SensorFrame frame){
                int stamp=revision,selected=choice,path=mode;
                if(applied!=stamp){resetTracking();applied=stamp;}
                try{
                    long begin=android.os.SystemClock.elapsedRealtime();
                    if(guided){
                        GuidedCapture.Shot shot=capture.capture(frame,begin,path==202?null:locator);
                        if(shot==null){
                            String hint=capture.hint;
                            runOnUiThread(()->{
                                if(token!=generation||stamp!=revision)return;
                                if(firstImage==0)firstImage=begin;
                                hits=0;releaseShot();status.setText(hint);
                            });
                            return;
                        }
                        int size=shot.image().width;
                        Bitmap still=Bitmap.createBitmap(shot.rgb(),size,size,Bitmap.Config.ARGB_8888);
                        runOnUiThread(()->{
                            if(token!=generation||stamp!=revision)return;
                            if(firstImage==0)firstImage=begin;
                            frozen=still;guide.invalidate();status.setText("Captured · reading pieces…");
                        });
                        Boolean sideOverride=selected==AUTO?null:selected==BLACK;
                        ScanReader.Result scan=path==203?null:shot.screen(screen,sideOverride);
                        if(scan==null&&path!=202&&reader!=null){
                            scan=reader.readCandidate(shot.image(),new BoardFinder.Box(0,0,size,size),sideOverride,null);
                        }
                        final ScanReader.Result found=scan;
                        runOnUiThread(()->{
                            if(token!=generation||stamp!=revision)return;
                            if(found==null||found.fen().isEmpty()){
                                hits=0;releaseShot();
                                status.setText(found==null?"Align all four corners · check nearest side":found.source());
                                return;
                            }
                            readTime=android.os.SystemClock.elapsedRealtime()-begin;
                            show(new Reading(found.fen(),found.black(),found.strong(),null,found.source()),size);
                        });
                        return;
                    }
                    Reading result=recognize(frame,selected,path);
                    runOnUiThread(()->{
                        if(token==generation&&stamp==revision){
                            if(firstImage==0)firstImage=begin;
                            readTime=android.os.SystemClock.elapsedRealtime()-begin;
                            show(result,frame.width);
                        }
                    });
                }catch(Exception e){
                    android.util.Log.e("Vision","Recognition failed",e);
                    runOnUiThread(()->error("Recognition failed · "+e.getClass().getSimpleName()));
                }
            }
        });
        try{
            firstImage=readTime=0;firstFrame=android.os.SystemClock.elapsedRealtime();
            camera.open(preview,getWindowManager().getDefaultDisplay().getRotation()*90);
            resetZoom.setVisibility(View.GONE);
            status.setText(guided?"Fit the board inside the square":"Looking for a board anywhere in view…");
            preview.postDelayed(()->{
                if(token==generation&&!guided&&outline==null)status.setText("Show all corners · try Screen or Physical");
            },3000);
        }catch(Exception ex){stop();status.setText("Rear camera unavailable · reopen scanner");}
    }
    private record Reading(String fen, boolean black, boolean clear, RectF box, String hint){}
    private void resetTracking(){
        if(reader!=null){reader.reset();reader.rewindSearch();}
        if(screen!=null)screen.reset();
        capture.reset();fast.reset();attempt=0;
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
        var result=fast.read(frame,screen,choice,attempt%2==0&&!digital?480:260);
        gridArea=fast.area;
        return result;
    }
    private Reading recognize(SensorFrame frame,int selected,int mode)throws Exception{
        Boolean sideOverride=selected==AUTO?null:selected==BLACK;
        boolean physical=mode!=202&&reader!=null;
        boolean screens=mode!=203&&screen!=null;
        if(!physical&&!screens&&physicalLoader.isAlive())return new Reading("",false,false,null,"Preparing physical scanner…");
        if(!physical&&!screens)return new Reading("",false,false,null,"Model unavailable · switch mode");
        attempt++;gridArea=null;
        boolean tried=screens&&(digital||!physical||!reader.tracking());
        if(tried){
            var result=screenRead(frame,sideOverride);
            if(result!=null){digital=true;return display(frame,result);}
            // Give a visible, square screen grid a fresh second exposure before expensive physical inference.
            if(mode==201&&gridArea!=null&&Math.abs(gridArea.w()-gridArea.h())<.16*gridArea.w()&&attempt%2==1){
                digital=false;
                return display(frame,new ScanReader.Result("",false,false,gridArea,"Checking screen grid…"));
            }
            digital=false;
        }
        ScanReader.Result result=null;
        if(physical&&reader.tracking()){
            result=reader.read(frame,sideOverride,null);
            if(result!=null&&!result.fen().isEmpty())return display(frame,result);
        }
        if(!tried&&screens&&(result==null||attempt%2==0)){
            var tiles=screenRead(frame,sideOverride);
            if(tiles!=null){digital=true;return display(frame,tiles);}
        }
        var b=gridArea;
        if(b==null&&locator!=null&&result==null){
            try{b=locator.locate(frame,attempt%2==1?224:384);}
            catch(Exception e){android.util.Log.w("Vision","Grid fallback unavailable",e);}
        }
        if(b!=null&&b.w()>70&&b.h()>60&&result==null){
            if(screens&&gridArea==null){
                var tiles=screen.read(frame,b,null,sideOverride);
                if(tiles!=null){digital=true;return display(frame,tiles);}
            }
            if(physical&&attempt%2==1){
                int dx=b.w()/9,dy=b.h()/5;
                int x=Math.max(0,b.x()-dx),y=Math.max(0,b.y()-dy);
                var crop=new BoardFinder.Box(x,y,Math.min(frame.width,b.x()+b.w()+dx)-x,
                        Math.min(frame.height,b.y()+b.h()+dy)-y);
                result=reader.readCandidate(frame,crop,sideOverride,null);
            }
        }
        if(result==null&&physical)result=reader.read(frame,sideOverride,null);
        if(physical&&(result==null||result.fen().isEmpty()&&!reader.tracking())){
            var window=reader.searchWindow(frame,sideOverride);
            if(window!=null)result=window;
        }
        if(result!=null)return display(frame,result);
        if(b!=null)return display(frame,new ScanReader.Result("",false,false,b,
                selected==AUTO?"Board found · check focus or choose nearest color":"Board found · reduce glare"));
        return new Reading("",false,false,null,"Looking for a board…");
    }
    private void show(Reading result,int width){
        outline=result.box;guide.invalidate();
        long elapsed=android.os.SystemClock.elapsedRealtime()-firstFrame;
        if(outline!=null){
            if(metered==null||Math.abs(metered.centerX()-outline.centerX())+
                Math.abs(metered.centerY()-outline.centerY())>.14){
                camera.target(outline,0);metered=outline;
            }
            if(!zoomed&&result.fen.isEmpty()&&elapsed>550){
                float zoom=SensorFrame.zoomLimit(outline.left,outline.top,outline.right,outline.bottom,width);
                if(zoom>=1.2f&&camera.target(null,zoom)){
                    zoomed=true;revision++;hits=0;metered=null;resetZoom.setVisibility(View.VISIBLE);
                    status.setText("Focusing on the board…");return;
                }
            }
        }
        String fen=result.fen;
        String path=result.hint.equals("Fenshot")?"Screen":"Physical";
        if(fen.isEmpty()){
            hits=0;
            String hint=result.hint;
            if(elapsed>=3000&&outline==null&&hint.startsWith("Looking"))
                hint="Show all corners · try Screen or Physical";
            else if(elapsed>=3000&&hint.startsWith("Checking board"))hint="Reduce tilt or try Screen mode";
            status.setText(hint+(outline==null?"":" · "+Math.round(outline.width()*width)+" px"));
            return;
        }
        boolean black=result.black;
        hits=fen.equals(last)&&black==lastBlack&&path.equals(source)?hits+1:1;
        last=fen;lastBlack=black;source=path;
        if(hits>=(guided?(result.clear?1:2):(result.clear?2:3))){
            long startup=firstImage-firstFrame;
            stop();setResult(RESULT_OK,new Intent().putExtra("placement",fen).putExtra("black",black).putExtra("startup",startup).putExtra("elapsed",elapsed));
            finish();overridePendingTransition(0,0);return;
        }
        status.setText(path+" · "+(black?"Black":"White")+" nearest · "+readTime+" ms");
    }
}