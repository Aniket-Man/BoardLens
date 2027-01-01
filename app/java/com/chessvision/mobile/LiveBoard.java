package com.chessvision.mobile;

import ai.onnxruntime.*;
import android.content.Context;
import android.graphics.*;
import java.io.*;
import java.nio.FloatBuffer;
import java.util.Map;

final class LiveBoard implements AutoCloseable {
    private static final String LABELS="1KQRBNPkqrbnp";
    private final Context context;
    private final OrtEnvironment environment=OrtEnvironment.getEnvironment();
    private OrtSession locator,board;
    record Read(String placement,boolean black,double confidence,Rect bounds){}
    LiveBoard(Context context){this.context=context;}
    private synchronized OrtSession model(String name)throws Exception{
        File f=new File(context.getCacheDir(),"cv-live-"+name);
        if(!f.isFile()){
            File temp=File.createTempFile("vision-",".partial",context.getCacheDir());
            try{
                try(var in=context.getAssets().open("models/"+name);var out=new FileOutputStream(temp)){byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);}
                if(!temp.renameTo(f))throw new IOException("Could not load local board model");
            }finally{temp.delete();}
        }
        try(var options=new OrtSession.SessionOptions()){
            options.setIntraOpNumThreads(2);options.setInterOpNumThreads(1);
            options.setCPUArenaAllocator(false);options.setMemoryPatternOptimization(false);
            return environment.createSession(f.getAbsolutePath(),options);
        }
    }
    private OnnxTensor tensor(Bitmap frame,Rect area,int size,boolean squarePad)throws Exception{
        Bitmap tile=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);
        try{
            float scale=(float)size/Math.max(area.width(),area.height());
            RectF where=squarePad?new RectF(0,0,scale*area.width(),scale*area.height()):new RectF(0,0,size,size);
            Canvas canvas=new Canvas(tile);canvas.drawColor(Color.BLACK);
            canvas.drawBitmap(frame,area,where,new Paint(Paint.FILTER_BITMAP_FLAG));
            int n=size*size;int[] pixels=new int[n];tile.getPixels(pixels,0,size,0,0,size,size);
            float[] data=new float[3*n];
            for(int i=0;i<n;i++){
                int p=pixels[i];
                data[i]=(((p>>16)&255)/255f-.485f)/.229f;
                data[n+i]=(((p>>8)&255)/255f-.456f)/.224f;
                data[2*n+i]=((p&255)/255f-.406f)/.225f;
            }
            return OnnxTensor.createTensor(environment,FloatBuffer.wrap(data),new long[]{1,3,size,size});
        }finally{tile.recycle();}
    }
    private Rect locate(Bitmap frame,Rect region,double margin)throws Exception{
        if(locator==null)locator=model("locator.onnx");
        try(var t=tensor(frame,region,320,true);var r=locator.run(java.util.Collections.singletonMap("image",t))){
            float[] a=((float[][])r.get(0).getValue())[0];
            if(a.length==4)a=new float[]{a[0],a[1],a[2],a[1],a[2],a[3],a[0],a[3]};
            if(a.length!=8)throw new IllegalArgumentException("Board not found");
            float l=Float.POSITIVE_INFINITY,u=l,rr=-l,b=-l;
            int s=Math.max(region.width(),region.height());
            for(int i=0;i<8;i+=2){l=Math.min(l,a[i]*s);rr=Math.max(rr,a[i]*s);u=Math.min(u,a[i+1]*s);b=Math.max(b,a[i+1]*s);}
            float w=rr-l,h=b-u;
            if(!(Math.min(w,h)>=50&&Math.min(w,h)>=.80*Math.max(w,h))||l<-.07*w||u<-.07*h
              ||rr>region.width()+.07*w||b>region.height()+.07*h)throw new IllegalArgumentException("No square board in view");
            Rect result=new Rect(Math.max(0,region.left+(int)Math.floor(l-w*margin)),Math.max(0,region.top+(int)Math.floor(u-h*margin)),
                Math.min(frame.getWidth(),region.left+(int)Math.ceil(rr+w*margin)),Math.min(frame.getHeight(),region.top+(int)Math.ceil(b+h*margin)));
            if(result.width()<50||result.height()<50)throw new IllegalArgumentException("Board not found");
            return result;
        }
    }
    private static double prob(float[] a,int best){
        double sum=0;
        for(float x:a){if(!Float.isFinite(x))throw new IllegalArgumentException("Invalid model output");sum+=Math.exp(x-a[best]);}
        return 1/sum;
    }
    Read read(Bitmap frame,Rect bounds)throws Exception{return read(frame,bounds,null);}
    Read read(Bitmap frame,Rect bounds,Boolean nearBlack)throws Exception{
        if(bounds==null){
            Rect rough=locate(frame,new Rect(0,0,frame.getWidth(),frame.getHeight()),.10);
            bounds=locate(frame,rough,0);
        }
        if(board==null)board=model("board.onnx");
        try(var t=tensor(frame,bounds,256,false);var r=board.run(java.util.Collections.singletonMap("board",t))){
            var squares=((float[][][])r.get(0).getValue())[0];
            var orientation=((float[][])r.get(1).getValue())[0];
            boolean black=nearBlack!=null?nearBlack:orientation[1]>orientation[0];
            double confidence=nearBlack!=null?1:prob(orientation,black?1:0);
            int[] classes=new int[64];
            for(int i=0;i<64;i++){
                float[] row=squares[i];int best=0;
                for(int j=1;j<row.length;j++)if(row[j]>row[best])best=j;
                confidence=Math.min(confidence,prob(row,best));classes[i]=best;
            }
            StringBuilder s=new StringBuilder();
            for(int row=0;row<8;row++){
                if(row>0)s.append('/');
                int blank=0;
                for(int col=0;col<8;col++){
                    int i=row*8+col;
                    char piece=LABELS.charAt(classes[black?63-i:i]);
                    if(piece=='1'){blank++;continue;}
                    if(blank>0){s.append(blank);blank=0;}
                    s.append(piece);
                }
                if(blank>0)s.append(blank);
            }
            return new Read(s.toString(),black,confidence,bounds);
        }
    }
    public void close()throws OrtException{try{if(locator!=null)locator.close();}finally{if(board!=null)board.close();}}
}
