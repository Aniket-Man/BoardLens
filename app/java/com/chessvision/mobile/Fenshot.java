package com.chessvision.mobile;

import java.nio.FloatBuffer;
import java.util.Collections;
import ai.onnxruntime.*;
import com.chessvision.mobile.BoardFinder.Box;

/** Screen-only tile classifier. Fenshot 0.1.6 labels, 32x32 upright grayscale tiles. */
final class Fenshot implements AutoCloseable {
    private final OrtEnvironment env=OrtEnvironment.getEnvironment();
    private final OrtSession session;
    private final Fusion fusion=new Fusion();
    private Box previous;
    private int[] signature;
    void reset(){fusion.reset();previous=null;}
    private final float[] tiles=new float[64*1024];
    private static final String LABELS=".KQRBNPkqrbnp",CANONICAL=".PNBRQKpnbrqk";
    Fenshot(byte[] bytes)throws OrtException{
        try(OrtSession.SessionOptions opt=new OrtSession.SessionOptions()){
            opt.setIntraOpNumThreads(2);
            session=env.createSession(bytes,opt);
        }
    }
    private static double gray(int p){
        return .299*((p>>16)&255)+.587*((p>>8)&255)+.114*(p&255);
    }
    private static double sample(SensorFrame f,double px,double py){
        px=Math.min(f.width-1.001,Math.max(0,px));py=Math.min(f.height-1.001,Math.max(0,py));
        int x=(int)px,y=(int)py;
        double dx=px-x,dy=py-y;
        return ((1-dy)*((1-dx)*gray(f.pixel(x,y))+dx*gray(f.pixel(x+1,y)))+
            dy*((1-dx)*gray(f.pixel(x,y+1))+dx*gray(f.pixel(x+1,y+1))))/255;
    }
    ScanReader.Result read(SensorFrame f,Box area,double[] transform,Boolean override)throws OrtException{
        if(area==null||Math.abs(area.w()-area.h())>area.w()*.32)return null;
        for(int y=0;y<256;y++)for(int x=0;x<256;x++){
            double u=(x+.5)/32-4,v=(y+.5)/32-4;
            double px=area.x()+area.w()*(u+4)/8,py=area.y()+area.h()*(v+4)/8;
            if(transform!=null){
                double d=1+transform[6]*u+transform[7]*v;
                px=(transform[0]*u+transform[1]*v+transform[2])/d;
                py=(transform[3]*u+transform[4]*v+transform[5])/d;
            }
            int tile=(7-y/32)*8+x/32;
            tiles[tile*1024+(y%32)*32+x%32]=(float)sample(f,px-.5,py-.5);
        }
        try(OnnxTensor input=OnnxTensor.createTensor(env,FloatBuffer.wrap(tiles),new long[]{64,1024});
            OrtSession.Result out=session.run(Collections.singletonMap("tiles",input))){
            float[][] p=(float[][])out.get(0).getValue();
            double balance=0;
            for(int i=0;i<64;i++){
                int best=0;
                for(int j=1;j<13;j++)if(p[i][j]>p[i][best])best=j;
                if(!(p[i][best]>=.55))continue;
                if(best!=0)balance+=(best<=6?1:-1)*(3.5-i/8)*((best==6||best==12)?2:1);
            }
            if(override==null&&Math.abs(balance)<5)return null;
            boolean black=override!=null?override:balance<0;
            float[][] ordered=new float[64][13];
            for(int i=0;i<64;i++){
                int display=(7-i/8)*8+i%8;
                for(int j=0;j<13;j++)ordered[black?63-display:display][CANONICAL.indexOf(LABELS.charAt(j))]=p[i][j];
            }
            int[] next=f.signature(area);
            if(previous==null||Math.abs(previous.x()-area.x())+Math.abs(previous.y()-area.y())>area.w()/10
                    ||Math.abs(previous.w()-area.w())>area.w()/10||!SensorFrame.steady(signature,next))fusion.reset();
            signature=next;previous=area;
            float[][] scores=fusion.add(ordered,black,System.nanoTime()/1000000);
            for(int i=0;i<64;i++)for(int j=0;j<13;j++)ordered[i][j]=(float)Math.log(Math.max(1e-12,scores[i][j]));
            String fen=CameraModel.decode(ordered,.69,.87);
            if(fen.isEmpty())return null;
            return new ScanReader.Result(fen,black,!CameraModel.decode(ordered,.82,.92).isEmpty(),area,"Fenshot");
        }
    }
    public void close()throws OrtException{session.close();}
}
