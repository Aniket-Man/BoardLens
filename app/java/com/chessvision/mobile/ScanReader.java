package com.chessvision.mobile;

import java.nio.*;
import java.util.Arrays;
import com.chessvision.mobile.BoardFinder.Box;

/** Pure Java camera processing shared with the replay harness. */
final class ScanReader {
    interface Predictor { Raw predict(ByteBuffer rgba); }
    static final class Raw {
        final float[][] pieces=new float[64][13],centres=new float[64][3],attention=new float[64][2];
    }
    record Result(String fen,boolean black,boolean strong,Box box,String source){}
    private final Predictor net;
    private final ByteBuffer input=ByteBuffer.allocateDirect(320*320*4).order(ByteOrder.nativeOrder());
    private Box saved;
    private int[] signature;
    private int age;
    private int tile;
    private final Fusion fusion=new Fusion();
    boolean tracking(){return saved!=null&&age<5;}
    
    ScanReader(Predictor net){this.net=net;}
    void reset(){saved=null;signature=null;age=0;fusion.reset();}

    // Average each source footprint, preserving small piece details and avoiding screen moire.
    static void resize(SensorFrame frame,Box b,ByteBuffer out){
        out.clear();
        for(int y=0;y<320;y++){
            int y0=b.y()+y*b.h()/320,y1=b.y()+((y+1)*b.h()+319)/320;
            for(int x=0;x<320;x++){
                int x0=b.x()+x*b.w()/320,x1=b.x()+((x+1)*b.w()+319)/320;
                int r=0,g=0,blue=0,n=0;
                int sx=x*b.w(),sy=y*b.h();

                for(int j=y0;j<y1;j++)for(int i=x0;i<x1;i++){
                    int p=frame.pixel(i,j);
                    int tx=(i-b.x())*320,ty=(j-b.y())*320;
                    int weight=(Math.min(tx+320,sx+b.w())-Math.max(tx,sx))*
                        (Math.min(ty+320,sy+b.h())-Math.max(ty,sy));
                    n+=weight;
                    r+=((p>>16)&255)*weight;g+=((p>>8)&255)*weight;blue+=(p&255)*weight;
                }
                out.put((byte)((r+n/2)/n)).put((byte)((g+n/2)/n)).put((byte)((blue+n/2)/n)).put((byte)255);
            }
        }
        out.flip();
    }
    static Box region(Raw raw,int w,int h){
        VisionGrid fit=VisionGrid.fit(raw.centres);
        if(fit!=null){
            Box b=fit.crop(w,h);
            if(b!=null)return b;
        }
        float[] x=new float[64],y=new float[64],error=new float[64];
        for(int i=0;i<64;i++){
            x[i]=raw.centres[i][0];y[i]=raw.centres[i][1];error[i]=raw.centres[i][2];
            if(!Float.isFinite(x[i]+y[i]+error[i]))return null;
        }
        Arrays.sort(x);Arrays.sort(y);Arrays.sort(error);
        float x0=.74f*x[1]+.26f*x[2],x1=.74f*x[62]+.26f*x[61];
        float y0=.74f*y[1]+.26f*y[2],y1=.74f*y[62]+.26f*y[61];
        float dx=x1-x0,dy=y1-y0;
        if(dx<.075||dy<.05||error[32]>.20f*Math.min(dx,dy))return null;
        int l=Math.max(0,(int)((x0-.16*dx)*w)),t=Math.max(0,(int)((y0-.24*dy)*h));
        int r=Math.min(w,(int)((x1+.16*dx)*w)),b=Math.min(h,(int)((y1+.24*dy)*h));
        if(r-l<96||b-t<72||r-l>3*(b-t)||b-t>2*(r-l))return null;
        return new Box(l,t,r-l,b-t);
    }
    static double direction(Raw raw){
        double dy=0;
        for(int i=0;i<8;i++)dy+=raw.attention[i][1]-raw.attention[56+i][1];
        return dy/8;
    }
    static boolean consistent(Raw raw){
        double[] uncertainty=new double[64];
        int aligned=0;
        for(int i=0;i<64;i++){
            float[] p=raw.centres[i],x=raw.centres[i^1],y=raw.centres[i^8];
            double dx=Math.hypot(p[0]-x[0],p[1]-x[1]),dy=Math.hypot(p[0]-y[0],p[1]-y[1]);
            uncertainty[i]=p[2]/Math.max(.0001,Math.sqrt(dx*dy));
            if(dx<.023||dy<.018||p[0]<-.02||p[0]>1.02||p[1]<-.02||p[1]>1.02)continue;
            // Check this square against its row and column neighbours.
            if(i%8>0&&i%8<7&&!between(p,raw.centres[i-1],raw.centres[i+1]))continue;
            if(i>=8&&i<56&&!between(p,raw.centres[i-8],raw.centres[i+8]))continue;
            aligned++;
        }
        Arrays.sort(uncertainty);
        return aligned>=48&&uncertainty[32]<=.6;
    }
    private static boolean between(float[] p,float[] a,float[] b){
        return Math.hypot(2*p[0]-a[0]-b[0],2*p[1]-a[1]-b[1])<.5*Math.hypot(a[0]-b[0],a[1]-b[1]);
    }
    static String decode(float[][] probabilities,boolean strict){
        float[][] log=new float[64][13];
        for(int i=0;i<64;i++)for(int j=0;j<13;j++)
            log[i][j]=(float)Math.log(Math.max(1e-12,probabilities[i][j]));
        return strict?CameraModel.decode(log,.82,.985):CameraModel.decode(log,.58,.96);
    }
    Result read(SensorFrame f,Boolean override,CameraModel verifier){
        Box crop=null;
        if(saved!=null&&age<4&&saved.x()+saved.w()<=f.width&&saved.y()+saved.h()<=f.height
            &&SensorFrame.steady(signature,f.signature(saved)))crop=saved;
        if(crop==null){
            reset();
            resize(f,new Box(0,0,f.width,f.height),input);
            crop=region(net.predict(input),f.width,f.height);
            if(crop==null)return null;
        }
        return readCandidate(f,crop,override,verifier);
    }
    // Search one overlapping window per miss. The next frame visits a different
    // region so that a distant board can be found without a long blocking scan.
    void rewindSearch(){tile=0;}
    Result searchWindow(SensorFrame frame,Boolean override){
        int w=(frame.width+1)/2,h=(frame.height+1)/2;
        int[] order={4,0,8,2,6,3,5,1,7};
        int cell=order[tile];
        tile=(tile+1)%order.length;
        int x=(frame.width-w)*(cell%3)/2,y=(frame.height-h)*(cell/3)/2;
        resize(frame,new Box(x,y,w,h),input);
        Box local=region(net.predict(input),w,h);
        if(local==null)return null;
        // Recompute the crop in full sensor coordinates. Reject grids cut by
        // an internal window boundary, leaving the adjacent window to retry.
        if(local.x()==0&&x>0||local.y()==0&&y>0||
           local.x()+local.w()==w&&x+w<frame.width||local.y()+local.h()==h&&y+h<frame.height)return null;
        return readCandidate(frame,new Box(x+local.x(),y+local.y(),local.w(),local.h()),override,null);
    }
    Result readCandidate(SensorFrame f,Box crop,Boolean override,CameraModel verifier){
        // Always recrop the original sensor buffer, never the 320-pixel detector input.
        resize(f,crop,input);
        Raw raw=net.predict(input);
        double direction=direction(raw);
        VisionGrid fit=VisionGrid.fit(raw.centres);
        if(fit==null&&!consistent(raw)){
            reset();return new Result("",false,false,crop,"Checking board angle…");
        }
        double slope=fit==null?0:fit.rankDirection();
        // Both outputs are indexed in FEN order. A positive rank-eight delta means Black below.
        if(override==null){
            if(Math.abs(slope)>.18){
                if(Math.abs(direction)>.055&&direction*slope<0){
                    reset();return new Result("",false,false,crop,"Select the nearest color above");
                }
                direction=slope;
            }else if(!(Math.abs(direction)>.055)){
                reset();return new Result("",false,false,crop,"Select the nearest color above");
            }
        }
        boolean black=override!=null?override:direction>0;
        if(!crop.equals(saved)){fusion.reset();age=0;}
        saved=crop;signature=f.signature(crop);age++;
        float[][] scores=fusion.add(raw.pieces,black,System.nanoTime()/1000000);
        String fen=decode(scores,false);
        if(fen.isEmpty())return new Result("",black,false,crop,Fusion.hint(scores));
        boolean strong=!decode(scores,true).isEmpty();
        return new Result(fen,black,strong,crop,strong?"Physical board":"Checking pieces");
    }
}