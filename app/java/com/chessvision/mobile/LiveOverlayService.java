package com.chessvision.mobile;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.WebView;
import android.widget.*;
import org.json.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Consent-bound, read-only overlay for an offline or owned practice board. */
public final class LiveOverlayService extends Service implements OfflineRuntime.Ui {
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService inference=Executors.newSingleThreadExecutor();
    private MediaProjection projection;
    private VirtualDisplay display;
    private volatile ImageReader reader;
    private HandlerThread images;
    private volatile boolean paused, busy, closed;
    private volatile boolean contentVisible=true;
    private java.nio.ByteBuffer rows;
    private volatile int epoch;
    private volatile boolean find=true;
    private int sourceW,sourceH;
    private long latestFrame, lastAttempt;
    private volatile int interval=320;
    private final Clues clues=new Clues();
    private int clockPick=-1;
    private int panelWidth=248,stroke=16,palette;
    private boolean labels=true,avoid=true;
    private volatile Bitmap repeat;
    private int repeatEpoch;
    private long fingerprint,checkedAt;
    private int checkedEpoch=-1;
    private String candidate="";
    private final Runnable hideHint=()->mirrorClear();
    private void mirrorClear(){if(mirror!=null)mirror.setState(null);}
    private long sample(Bitmap b,Rect r){
        long hash=17;
        for(int y=0;y<56;y++)for(int x=0;x<56;x++){
            int rgb=b.getPixel(r.left+(2*x+1)*r.width()/112,r.top+(2*y+1)*r.height()/112);
            hash=31*hash+(rgb&0xf8f8f8);
        }return hash;
    }
    private Rect region;

    private volatile Rect regionOverride;

    private LiveBoard detector;
    private OfflineRuntime web;
    private WindowManager windows;
    private WindowManager.LayoutParams layout;
    private LinearLayout root;
    
    
    
    
    private final Runnable expire=new Runnable(){public void run(){
        if(closed)return;
        if(!paused&&!contentVisible&&mirror!=null){
            mirror.setState(null);
            if(!busy)message("Waiting for board · tap Find");
            call("window.clearLive?.()");
        }
        ui.postDelayed(this,700);
    }};
    @Override public IBinder onBind(Intent i){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent==null||"stop".equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
        if(projection!=null){return START_NOT_STICKY;}
        String stage="foreground service";
        try{
            startForeground(74,notification(),ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            stage="overlay permission";
            if(!Settings.canDrawOverlays(this))throw new SecurityException("No overlay permission");
            stage="screen-sharing consent";
            MediaProjectionManager manager=getSystemService(MediaProjectionManager.class);
            Intent grant=intent.getParcelableExtra("consent");
            projection=manager.getMediaProjection(intent.getIntExtra("result",0),grant);
            if(projection==null)throw new SecurityException("No screen sharing consent");
            images=new HandlerThread("board-frames");images.start();Handler imageHandler=new Handler(images.getLooper());
            projection.registerCallback(new MediaProjection.Callback(){
                @Override public void onStop(){stopSelf();}
                @Override public void onCapturedContentVisibilityChanged(boolean visible){
                    contentVisible=visible;
                    if(!visible){
                        epoch++;mirror.setState(null);call("window.clearLive?.()");
                        message("Shared board hidden");
                    }
                }
                @Override public void onCapturedContentResize(int w,int h){
                    if((w!=sourceW||h!=sourceH)&&w>0&&h>0)try{configure(w,h,imageHandler);}catch(RuntimeException e){stopSelf();}
                }
            },ui);
            stage="floating window";
            startOverlay();
            stage="screen capture";
            Rect bounds=screen();
            configure(bounds.width(),bounds.height(),imageHandler);
            android.util.Log.i("ChessVision","Live Overlay and screen capture started");
            sharing=true;ui.postDelayed(expire,700);
        }catch(Exception | LinkageError e){
            android.util.Log.e("ChessVision","Live Overlay failed at "+stage,e);
            String detail=switch(stage){
                case "overlay permission" -> "Allow display over other apps in Settings.";
                case "screen-sharing consent" -> "Start a new screen-sharing session.";
                case "floating window" -> "Android could not open the floating window.";
                case "screen capture" -> "Android could not create the screen capture.";
                default -> "Keep ChessVision open while starting screen sharing.";
            };
            Toast.makeText(this,"Live Overlay: "+detail,Toast.LENGTH_LONG).show();stopSelf();
        }
        return START_NOT_STICKY;
    }
    private Notification notification(){
        var nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("screen_share","ChessVision screen share",NotificationManager.IMPORTANCE_LOW));
        var stop=PendingIntent.getService(this,74,new Intent(this,LiveOverlayService.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this,"screen_share").setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("ChessVision Live Overlay").setContentText("Analyzing the shared practice board on this device")
            .setOngoing(true).addAction(new Notification.Action.Builder(null,"Stop sharing",stop).build()).build();
    }
    private void configure(int w,int h,Handler imageHandler){
        clues.clear();sourceW=w;sourceH=h;mirror.board=null;find=true;regionOverride=null;epoch++;
        resize(kind);
        float scale=Math.min(1f,1100f/Math.max(w,h));
        int width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
        var old=reader;
        if(old!=null)old.setOnImageAvailableListener(null,null);
        this.width=width;this.height=height;reader=ImageReader.newInstance(width,height,PixelFormat.RGBA_8888,2);
        final ImageReader current=reader;
        imageHandler.post(new Runnable(){public void run(){
            if(closed||current!=reader)return;
            if(!busy)frame(current);
            imageHandler.postDelayed(this,paused?700:repeat!=null?100:interval);
        }});
        if(display==null)display=projection.createVirtualDisplay("ChessVision",width,height,getResources().getDisplayMetrics().densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,null);
        else{display.resize(width,height,getResources().getDisplayMetrics().densityDpi);display.setSurface(reader.getSurface());}
        if(old!=null)old.close();
        if(display==null)throw new IllegalStateException("Android did not provide a capture display");
        mirror.setState(null);call("window.clearLive?.(true)");
    }
    private void frame(ImageReader r){
        try(Image image=r.acquireLatestImage()){
            if(busy||closed||paused||!contentVisible)return;
            if(!getSystemService(PowerManager.class).isInteractive()||getSystemService(KeyguardManager.class).isKeyguardLocked()){ui.post(()->{if(!closed){mirrorClear();call("window.clearLive?.()");}});return;}
            if(image==null){
                Bitmap prev=repeat;if(prev!=null){repeat=null;busy=true;int e=repeatEpoch;inference.execute(()->analyze(prev,e));}
                return;
            }
            if(repeat!=null){repeat.recycle();repeat=null;}
            
            busy=true;int token=epoch;
            var plane=image.getPlanes()[0];
            int w=image.getWidth(),h=image.getHeight();
            Bitmap captured=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            try{
                var data=plane.getBuffer();
                if(plane.getPixelStride()!=4)throw new IllegalStateException("Unsupported projection stride");
                if(plane.getRowStride()==w*4){captured.copyPixelsFromBuffer(data);}
                else{
                    if(rows==null||rows.capacity()<w*h*4)rows=java.nio.ByteBuffer.allocateDirect(w*h*4);
                    rows.clear();
                    var scan=data.duplicate();
                    int end=data.limit(), offset=data.position(), stride=plane.getRowStride();
                    for(int y=0;y<h;y++){
                        scan.limit(end);scan.position(offset+y*stride);scan.limit(offset+y*stride+w*4);rows.put(scan);
                    }
                    rows.flip();captured.copyPixelsFromBuffer(rows);
                }
            }catch(RuntimeException e){captured.recycle();busy=false;return;}
            try{inference.execute(()->analyze(captured,token));}catch(RuntimeException e){captured.recycle();busy=false;}
        }catch(IllegalStateException ignored){}
    }
    private void analyze(Bitmap bitmap,int token){
        try{
            if(closed||paused||token!=epoch||mirror.picking)return;
            if(detector==null)detector=new LiveBoard(getApplicationContext());
            if(find){region=null;find=false;}
            if(regionOverride!=null)region=new Rect(regionOverride);
            long now=SystemClock.uptimeMillis();
            String tick=clues.tick(bitmap);
            long fp=region==null?0:sample(bitmap,region);
            if(region!=null&&checkedEpoch==token&&fingerprint==fp&&now-checkedAt<2400&&tick.isEmpty()&&candidate.isEmpty())return;
            if(checkedEpoch!=token)candidate="";
            var observed=detector.read(bitmap,region);
            if(observed.confidence()<.58&&observed.confidence()>.27){
                Rect inner=new Rect(observed.bounds());inner.inset(1,1);
                var retry=detector.read(bitmap,inner);
                if(retry.placement().equals(observed.placement())&&retry.black()==observed.black()&&retry.confidence()>.58)
                    observed=new LiveBoard.Read(retry.placement(),retry.black(),retry.confidence(),observed.bounds());
            }
            if(observed.confidence()<.58){
                region=null;
                throw new IllegalArgumentException("Board not clear");
            }
            region=observed.bounds();
            checkedEpoch=token;fingerprint=sample(bitmap,region);checkedAt=now;
            String signature=observed.placement()+observed.black();
            if(!signature.equals(accepted)&&!signature.equals(candidate)){
                candidate=signature;repeatEpoch=token;repeat=bitmap.copy(Bitmap.Config.ARGB_8888,false);
                ui.post(()->{if(!closed&&token==epoch){seen="";mirrorClear();call("window.clearLive?.()");message("Verifying…");}});
                return;
            }
            accepted=signature;candidate="";
            final LiveBoard.Read verified=observed;
            JSONObject event=new JSONObject();event.put("clock",tick);event.put("marks",new JSONArray(Clues.highlights(bitmap,region)));
            event.put("placement",observed.placement());event.put("black",observed.black());event.put("confidence",observed.confidence());
            ui.post(()->{
                if(closed||paused||token!=epoch||mirror.picking)return;
                latestFrame=SystemClock.uptimeMillis();
                Rect b=verified.bounds();float ax=mirror.getWidth()/(float)width,ay=mirror.getHeight()/(float)height;
                mirror.board=new Rect(Math.round(b.left*ax),Math.round(b.top*ay),Math.round(b.right*ax),Math.round(b.bottom*ay));
                if(!seen.equals(verified.placement()))mirror.setState(null);else mirror.invalidate();
                seen=verified.placement();avoidBoard();
                call("window.readLive?.("+event+")");
            });
        }catch(Exception | LinkageError error){
            region=null;candidate="";accepted="";
            ui.post(()->{
                if(closed||paused||token!=epoch||mirror.picking)return;
                seen="";mirror.setState(null);
                message("Looking for a clear chessboard…");
                call("window.clearLive?.()");
            });
        }finally{bitmap.recycle();busy=false;}
    }
    private int dp(float x){return Math.round(x*getResources().getDisplayMetrics().density);}
    private Lines mirror;
    private int width,height,kind,sx,sy;
    private WebView view;
    private Rect screen(){android.util.DisplayMetrics m=new android.util.DisplayMetrics();windows.getDefaultDisplay().getRealMetrics(m);return new Rect(0,0,m.widthPixels,m.heightPixels);}
    private WindowManager.LayoutParams params(int w,int h){
        var l=new WindowManager.LayoutParams(w,h,2038,8|256|32,PixelFormat.TRANSLUCENT);
        l.gravity=Gravity.TOP|Gravity.LEFT;l.layoutInDisplayCutoutMode=1;return l;
    }
    private void startOverlay(){
        windows=getSystemService(WindowManager.class);
        mirror=new Lines();var p=params(-1,-1);p.flags|=16;p.alpha=.71f;windows.addView(mirror,p);
        root=new LinearLayout(this);view=new WebView(this);view.setBackgroundColor(0);
        root.addView(view,new LinearLayout.LayoutParams(-1,-1));
        layout=params(dp(54),dp(240));layout.x=screen().width()-dp(54);layout.y=screen().height()-dp(291);
        var prefs=getSharedPreferences("placement",0);
        layout.x=prefs.getInt("x",layout.x);layout.y=prefs.getInt("y",layout.y);
        windows.addView(root,layout);resize(1);
        web=new OfflineRuntime(this,view,"live.html",this);
    }
    static volatile boolean sharing;
    private int railCount=4,touch=44;
    private boolean leftHand,wide,dragging;
    private String axis="Auto";
    private android.animation.ValueAnimator dock;
    private void resize(int k){
        Rect s=screen();boolean right=layout.x+layout.width/2>s.width()/2;
        boolean changed=k!=kind;kind=k;
        int sw=s.width(),sh=s.height(),top=dp(30),bottom=sh-dp(40);
        int length=dp((touch+2)*railCount+10),thick=dp(touch+10);
        Rect board=mirror.board;
        boolean horizontal=axis.equals("Horizontal")||axis.equals("Auto")&&sw>sh;
        if(k==1&&axis.equals("Auto")&&avoid&&board!=null&&!dragging){
            int verticalSpace=Math.max(board.top-top,bottom-board.bottom);
            int sideSpace=Math.max(board.left,sw-board.right);
            if(sideSpace>=thick+dp(4)&&bottom-top>=length)horizontal=false;
            else if(verticalSpace<length+dp(4)&&verticalSpace>=thick+dp(4))horizontal=true;
        }
        if(k==1&&horizontal&&length>sw&&bottom-top>=length)horizontal=false;
        if(k==1&&!horizontal&&length>bottom-top&&sw>=length)horizontal=true;
        if(k==1){wide=horizontal;call("window.orientRail?.("+wide+")");}
        layout.width=Math.min(sw,k==3?dp(22):k==2?dp(48):k==1?(wide?length:thick):dp(panelWidth));
        layout.height=Math.min(bottom-top,k==1?(wide?thick:length):dp(k==3||k==2?48:380));
        if(changed&&right)layout.x=sw-layout.width;
        layout.x=Math.max(0,Math.min(layout.x,sw-layout.width));
        layout.y=Math.max(top,Math.min(layout.y,bottom-layout.height));
        windows.updateViewLayout(root,layout);
    }
    private void avoidBoard(){
        Rect b=mirror.board;
        if(!avoid||kind==0||b==null||dragging)return;
        if(kind==1&&axis.equals("Auto"))resize(kind);
        int w=layout.width,h=layout.height;
        if(!Rect.intersects(b,new Rect(layout.x,layout.y,layout.x+w,layout.y+h)))return;
        Rect s=screen();int gap=dp(4);
        int[][] choices={{layout.x,b.top-h-gap},{layout.x,b.bottom+gap},{b.left-w-gap,layout.y},{b.right+gap,layout.y}};
        double best=Double.MAX_VALUE;int nx=layout.x,ny=layout.y;
        for(int[] choice:choices){
            int x=choice[0],y=choice[1];
            if(x<0||x+w>s.width()||y<dp(30)||y+h>s.height()-dp(40))continue;
            double cost=Math.hypot(layout.x-x,layout.y-y);
            if(cost<best){best=cost;nx=x;ny=y;}
        }
        layout.x=nx;layout.y=ny;windows.updateViewLayout(root,layout);
    }
    private void snap(){
        dragging=false;
        if(dock!=null)dock.cancel();
        resize(kind);
        int end=layout.x+layout.width/2<screen().width()/2?0:screen().width()-layout.width;
        dock=android.animation.ValueAnimator.ofInt(layout.x,end);
        dock.setDuration(155);
        dock.addUpdateListener(a->{if(!closed&&!dragging){layout.x=(Integer)a.getAnimatedValue();windows.updateViewLayout(root,layout);}});
        dock.addListener(new android.animation.AnimatorListenerAdapter(){
            boolean cancelled;
            public void onAnimationCancel(android.animation.Animator a){cancelled=true;}
            public void onAnimationEnd(android.animation.Animator a){if(cancelled||closed)return;
                avoidBoard();getSharedPreferences("placement",0).edit().putInt("x",layout.x).putInt("y",layout.y).apply();}
        });dock.start();
    }
    private void call(String js){if(web!=null)web.run(js);}
    private void message(String s){call("window.message?.("+JSONObject.quote(s)+")");}
    @Override public void overlay(String raw){
        if(closed)return;
        try{
            var o=new JSONObject(raw);
            switch(o.optString("cmd")){
            case "toast":Toast.makeText(this,o.optString("text"),Toast.LENGTH_SHORT).show();break;
            case "buzz":root.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);break;
            case "layout":
                if(dock!=null)dock.cancel();
                railCount=Math.max(3,Math.min(7,o.getJSONArray("items").length()));
                touch=o.optInt("touch",44);axis=o.optString("axis","Auto");
                boolean nextLeft=o.optString("hand").equals("Left");
                boolean changed=nextLeft!=leftHand;leftHand=nextLeft;
                resize(kind);
                if(changed){layout.x=leftHand?0:screen().width()-layout.width;resize(kind);}
                avoidBoard();break;
            case "size":if(dock!=null)dock.cancel();resize(o.getInt("n"));if(kind==3)snap();else avoidBoard();break;
            case "snap":snap();break;
            case "options":
                panelWidth=o.optInt("width",248);stroke=o.optInt("stroke",16);palette=o.optInt("palette",0);
                labels=o.optBoolean("labels",true);avoid=o.optBoolean("auto",true);interval=o.optInt("interval",320);
                layout.alpha=o.optInt("opacity",98)/100f;resize(kind);avoidBoard();break;
            case "down":if(dock!=null)dock.cancel();sx=layout.x;sy=layout.y;break;
            case "move":dragging=true;layout.x=sx+dp(o.getInt("x"));layout.y=sy+dp(o.getInt("y"));resize(kind);break;
            case "focus":if(o.optBoolean("on"))layout.flags&=~8;else layout.flags|=8;resize(kind);break;
            case "file":
                PgnPicker.owner=new java.lang.ref.WeakReference<>(this);
                startActivity(new Intent(this,PgnPicker.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));break;
            case "stop":stopSelf();break;
            case "find":regionOverride=null;find=true;epoch++;mirror.setState(null);break;
            case "select":clockPick=-1;mirror.select(true);break;
            case "clock":clockPick=o.optInt("i");if(clockPick<0)clues.clear();else mirror.select(true);break;
            case "save":
                ContentValues values=new ContentValues();
                values.put("_display_name","BoardLens-"+System.currentTimeMillis()+".pgn");
                values.put("mime_type","application/x-chess-pgn");
                var resolver=getContentResolver();
                var file=resolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);
                try(var out=resolver.openOutputStream(file)){out.write(o.getString("pgn").getBytes("UTF-8"));}
                Toast.makeText(this,"PGN saved to Downloads",Toast.LENGTH_SHORT).show();break;
            case "pause":paused=o.getBoolean("on");if(paused)web.trim();epoch++;mirror.setState(null);break;
            case "practice":
                paused=true;epoch++;mirror.setState(null);
                startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("setup",raw));break;
            case "copy":getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("FEN",o.getString("fen")));break;
            default:if(!paused&&!mirror.picking&&contentVisible&&o.optString("placement").equals(seen)){
                ui.removeCallbacks(hideHint);mirror.setState(o);
                if(o.optInt("seconds")>0)ui.postDelayed(hideHint,o.optInt("seconds")*1000L);
            }
            }
        }catch(Exception e){message("Action unavailable");}
    }
    void picked(String s){if(!closed)call("window.picked?.("+JSONObject.quote(s)+")");}
    String seen="",accepted="";
    class Lines extends View{
        Paint paint=new Paint(1);JSONObject state;Rect board;boolean picking;int x,y,z;
        Lines(){super(LiveOverlayService.this);}
        void setState(JSONObject o){state=o;invalidate();}
        void select(boolean on){
            picking=on;setState(null);epoch++;root.setVisibility(on?GONE:VISIBLE);
            var l=(WindowManager.LayoutParams)getLayoutParams();if(on)l.flags&=~16;else l.flags|=16;windows.updateViewLayout(this,l);
        }
        public boolean onTouchEvent(MotionEvent e){
            if(!picking)return false;
            if(e.getAction()==0){x=(int)e.getX();y=(int)e.getY();}
            z=Math.min(Math.min(getWidth()-x,getHeight()-y),Math.max((int)e.getX()-x,(int)e.getY()-y));invalidate();
            if(e.getAction()==1||e.getAction()==3){
                if(clockPick>=0&&e.getAction()==1&&width>0){
                    float a=width/(float)getWidth(),b=height/(float)getHeight();
                    Rect zone=new Rect((int)((x-dp(27))*a),(int)((y-dp(10))*b),(int)((x+dp(27))*a),(int)((y+dp(10))*b));
                    if(zone.intersect(0,0,width,height))clues.set(clockPick,zone);
                    clockPick=-1;
                }else if(z>dp(80)&&e.getAction()==1&&width>0){
                    float a=width/(float)getWidth(),b=height/(float)getHeight();
                    regionOverride=new Rect((int)(x*a),(int)(y*b),(int)((x+z)*a),(int)((y+z)*b));
                    call("window.clearLive?.(true)");
                }
                select(false);
            }return true;
        }
        protected void onDraw(Canvas c){
            if(picking){
                paint.setStyle(Paint.Style.FILL);paint.setColor(0xff171c28);c.drawRect(0,0,getWidth(),dp(82),paint);
                paint.setColor(0xff73efbc);paint.setTextSize(dp(14));c.drawText(clockPick>=0?"Tap the centre of the "+(clockPick==0?"White":"Black")+" clock":"Drag ↘ across all 64 squares  ·  Tap to cancel",dp(10),dp(60),paint);
                paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(dp(3));c.drawRect(x,y,x+z,y+z,paint);return;}
            if(state==null||board==null)return;
            JSONArray lines=state.optJSONArray("arrows");if(lines==null)return;
            float u=board.width()/8f;
            for(int i=0;i<lines.length();i++){
                JSONArray item=lines.optJSONArray(i);String m=item.optString(0);if(!m.matches("[a-h][1-8][a-h][1-8][qrbn]?"))continue;
                float[] v=new float[4];for(int j=0;j<4;j++){int k=j%2==0?m.charAt(j)-97:56-m.charAt(j);v[j]=((state.optBoolean("black")?7-k:k)+.5f)*u;}
                float dx=v[2]-v[0],dy=v[3]-v[1],len=(float)Math.hypot(dx,dy);
                c.save();c.translate(board.left+v[0],board.top+v[1]);c.rotate((float)Math.toDegrees(Math.atan2(dy,dx)));
                paint.setStyle(Paint.Style.FILL);paint.setColor((palette==0?new int[]{0xff84ed48,0xff33bcff,0xffbf98fa,0xffffd575,0xffff9238,0xffff65ae}:new int[]{0xffff9238,0xff00ebce,0xffff65ae,0xffffd575,0xfff5a34a,0xffa7adff})[Math.max(0,Math.min(5,item.optInt(2)))]);
                paint.setStrokeWidth(stroke*.01f*u);c.drawLine(0,0,len-.27f*u,0,paint);Path p=new Path();p.moveTo(len,0);p.lineTo(len-.35f*u,.26f*u);p.lineTo(len-.35f*u,-.26f*u);p.close();c.drawPath(p,paint);
                paint.setColor(0xff101c20);paint.setTextSize(.135f*u);paint.setFakeBoldText(true);paint.setTextAlign(Paint.Align.CENTER);
                if(dx<0)c.rotate(180,len*.41f,0);if(labels){String tag=item.optString(1);paint.setTextSize(Math.min(.135f*u,(len-.42f*u)/Math.max(1,tag.length())));c.drawText(tag,len*.41f,.05f*u,paint);}paint.setTextAlign(Paint.Align.LEFT);c.restore();
            }
        }
    }
    @Override public void onTrimMemory(int level){
        super.onTrimMemory(level);
        if(web!=null&&!closed&&level>=10){web.trim();inference.execute(()->{if(detector!=null)try{detector.close();}catch(Exception ignored){}finally{detector=null;}});}
    }
    @Override public void onDestroy(){
        sharing=false;
        closed=true;if(dock!=null)dock.cancel();ui.removeCallbacks(expire);ui.removeCallbacks(hideHint);
        if(reader!=null){reader.setOnImageAvailableListener(null,null);reader.close();}
        if(display!=null)display.release();
        if(projection!=null)projection.stop();
        if(images!=null)images.quitSafely();
        inference.execute(()->{if(repeat!=null)repeat.recycle();if(detector!=null)try{detector.close();}catch(Exception ignored){}});
        inference.shutdown();
        if(mirror!=null&&mirror.isAttachedToWindow())windows.removeViewImmediate(mirror);
        if(root!=null&&root.isAttachedToWindow())windows.removeViewImmediate(root);
        if(web!=null)web.close();
        stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();
    }
}
