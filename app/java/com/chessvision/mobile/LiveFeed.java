package com.chessvision.mobile;

import android.content.Context;
import android.graphics.*;
import android.hardware.camera2.*;
import android.hardware.camera2.params.MeteringRectangle;
import android.media.*;
import android.os.*;
import android.util.Size;
import android.view.*;
import java.util.*;
import java.nio.ByteBuffer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;

/** Camera and lifecycle on main, at most one frame in inference, no preview backlog. */
final class LiveFeed extends CameraDevice.StateCallback {
    interface Listener {
        void frame(SensorFrame frame);
        void error(String message);
    }
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService worker;
    private final Listener sink;
    private final AtomicBoolean busy=new AtomicBoolean();
    private CameraDevice device;
    private CameraCaptureSession session;
    private CameraCharacteristics caps;
    private CaptureRequest.Builder request;
    private Surface display;
    private ImageReader images;
    private boolean closed;
    private int rotation;
    private byte[] data,row;
    private Rect crop;
    LiveFeed(ExecutorService worker,Listener sink){this.worker=worker;this.sink=sink;}
    void open(TextureView view,int angle)throws Exception{
        CameraManager manager=view.getContext().getSystemService(CameraManager.class);
        for(String id:manager.getCameraIdList()){
            caps=manager.getCameraCharacteristics(id);
            if(!Integer.valueOf(CameraCharacteristics.LENS_FACING_BACK).equals(caps.get(CameraCharacteristics.LENS_FACING)))continue;
            var map=caps.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            if(map==null||map.getOutputSizes(ImageFormat.YUV_420_888)==null)continue;
            var choices=Arrays.asList(map.getOutputSizes(SurfaceTexture.class));
            Size size=Arrays.stream(map.getOutputSizes(ImageFormat.YUV_420_888))
                .filter(s->choices.contains(s)&&s.getWidth()<=1920&&s.getHeight()<=1080)
                .max(Comparator.comparingInt(s->s.getWidth()*s.getHeight())).orElse(null);
            if(size==null)continue;
            int w=size.getWidth(),h=size.getHeight();
            rotation=(caps.get(CameraCharacteristics.SENSOR_ORIENTATION)-angle+360)%360;
            int pw=rotation%180==0?w:h,ph=rotation%180==0?h:w;
            View parent=(View)view.getParent();
            float fit=Math.min(parent.getWidth()/(float)pw,parent.getHeight()/(float)ph);
            int vw=Math.round(pw*fit),vh=Math.round(ph*fit);
            view.setLayoutParams(new android.widget.FrameLayout.LayoutParams(vw,vh,Gravity.CENTER));
            SurfaceTexture texture=view.getSurfaceTexture();
            texture.setDefaultBufferSize(w,h);
            Matrix m=new Matrix();
            if(rotation%180!=0)m.setScale(vh/(float)vw,vw/(float)vh,vw*.5f,vh*.5f);
            m.postRotate(rotation,vw*.5f,vh*.5f);
            view.setTransform(m);
            display=new Surface(texture);
            images=ImageReader.newInstance(w,h,ImageFormat.YUV_420_888,3);
            data=new byte[w*h*3/2];row=new byte[w*2];
            images.setOnImageAvailableListener(this::accept,main);
            manager.openCamera(id,this,main);
            return;
        }
        throw new IllegalStateException("No rear camera");
    }
    private void accept(ImageReader r){
        if(closed||r!=images)return;
        Image image=r.acquireLatestImage();
        if(image==null)return;
        if(!busy.compareAndSet(false,true)){image.close();return;}
        worker.execute(()->{
            try{
                int w=image.getWidth(),h=image.getHeight();
                try(image){
                    Image.Plane[] planes=image.getPlanes();
                    for(int c=0;c<3;c++){
                        Image.Plane p=planes[c];
                        ByteBuffer b=p.getBuffer();
                        int width=c==0?w:w/2,height=c==0?h:h/2;
                        int step=p.getPixelStride(),start=b.position();
                        for(int y=0;y<height;y++){
                            b.position(start+y*p.getRowStride());
                            if(c==0&&step==1)b.get(data,y*w,w);
                            else{
                                b.get(row,0,(width-1)*step+1);
                                int offset=c==0?y*w:w*h+y*w+(2-c);
                                for(int x=0;x<width;x++)data[offset+x*(c==0?1:2)]=row[x*step];
                            }
                        }
                    }
                }
                sink.frame(new SensorFrame(data,w,h,rotation));
            }catch(RuntimeException|LinkageError e){
                android.util.Log.e("Vision","Frame processing",e);
                main.post(()->{if(!closed)sink.error("Cannot read camera frame · "+e.getClass().getSimpleName());});
            }finally{busy.set(false);}
        });
    }
    public void onOpened(CameraDevice d){
        if(closed){d.close();return;}
        device=d;
        try{
            request=d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            request.addTarget(display);request.addTarget(images.getSurface());
            for(int mode:caps.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES))
                if(mode==CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)request.set(CaptureRequest.CONTROL_AF_MODE,mode);
            d.createCaptureSession(Arrays.asList(display,images.getSurface()),new CameraCaptureSession.StateCallback(){
                public void onConfigured(CameraCaptureSession s){
                    if(closed){s.close();return;}
                    session=s;
                    try{s.setRepeatingRequest(request.build(),null,main);}
                    catch(Exception e){sink.error("Unable to start camera preview");}
                }
                public void onConfigureFailed(CameraCaptureSession s){if(!closed)sink.error("Camera configuration failed");}
            },main);
        }catch(Exception e){sink.error("Camera setup failed");}
    }
    public void onDisconnected(CameraDevice d){d.close();if(!closed)sink.error("Camera disconnected");}
    public void onError(CameraDevice d,int code){d.close();if(!closed)sink.error("Camera unavailable · "+code);}
    boolean target(RectF box,float zoom){
        if(session==null||closed)return false;
        try{
            Rect full=caps.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
            if(zoom>0){
                zoom=Math.min(zoom,caps.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM));
                crop=new Rect(full);
                crop.inset((int)(full.width()*(1-1/zoom)/2),(int)(full.height()*(1-1/zoom)/2));
                request.set(CaptureRequest.SCALER_CROP_REGION,crop);
                request.set(CaptureRequest.CONTROL_AF_REGIONS,null);
                request.set(CaptureRequest.CONTROL_AE_REGIONS,null);
            }
            if(box!=null){
                Rect visible=new Rect(crop==null?full:crop);
                float aspect=images.getWidth()/(float)images.getHeight();
                visible.inset(Math.max(0,(int)((visible.width()-visible.height()*aspect)/2)),
                    Math.max(0,(int)((visible.height()-visible.width()/aspect)/2)));
                float u=box.centerX(),v=box.centerY();
                for(int i=0;i<rotation;i+=90){float tmp=u;u=v;v=1-tmp;}
                int x=visible.left+(int)(visible.width()*u),y=visible.top+(int)(visible.height()*v);
                int radius=Math.max(8,visible.height()/10);
                Rect area=new Rect(x-radius,y-radius,x+radius,y+radius);
                if(!area.intersect(visible))return false;
                MeteringRectangle[] regions={new MeteringRectangle(area,900)};
                if(caps.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AF)>0)request.set(CaptureRequest.CONTROL_AF_REGIONS,regions);
                if(caps.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AE)>0)request.set(CaptureRequest.CONTROL_AE_REGIONS,regions);
            }
            session.setRepeatingRequest(request.build(),null,main);
            return true;
        }catch(Exception e){return false;}
    }
    void close(){
        closed=true;
        if(session!=null)session.close();
        if(device!=null)device.close();
        if(images!=null){
            images.setOnImageAvailableListener(null,null);
            worker.execute(images::close);
        }
        if(display!=null)display.release();
    }
}
