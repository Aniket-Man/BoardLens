package com.chessvision.mobile;

import ai.onnxruntime.*;
import java.nio.FloatBuffer;

final class CameraModel implements AutoCloseable {
    static final int SIZE=384;
    private final OrtEnvironment env=OrtEnvironment.getEnvironment();
    private final OrtSession session;
    private final float[] rgb=new float[3*SIZE*SIZE];
    private boolean clear;
    boolean highConfidence(){return clear;}

    CameraModel(byte[] model) throws OrtException {
        try (OrtSession.SessionOptions opt=new OrtSession.SessionOptions()) {
            opt.setIntraOpNumThreads(3);
            session=env.createSession(model,opt);
        }
    }

    String read(int[] pixels) throws OrtException {
        return read(pixels,SIZE,SIZE);
    }

    // Antialiased bilinear filtering in floating point, before normalization.
    String read(int[] pixels,int width,int height) throws OrtException {
        int n=SIZE*SIZE;

        double sx=width/(double)SIZE, sy=height/(double)SIZE;
        double rx=Math.max(1,sx), ry=Math.max(1,sy);
        for(int y=0;y<SIZE;y++){
            double cy=(y+.5)*sy-.5;
            for(int x=0;x<SIZE;x++){
                double cx=(x+.5)*sx-.5;
                float r=0,g=0,b=0,total=0;
                for(int j=Math.max(0,(int)Math.ceil(cy-ry));j<=Math.min(height-1,cy+ry);j++){
                    double wy=1-Math.abs(j-cy)/ry;
                    for(int k=Math.max(0,(int)Math.ceil(cx-rx));k<=Math.min(width-1,cx+rx);k++){
                        float w=(float)(wy*(1-Math.abs(k-cx)/rx));
                        int p=pixels[j*width+k];
                        r+=w*((p>>16)&255);g+=w*((p>>8)&255);b+=w*(p&255);total+=w;
                    }
                }
                int i=y*SIZE+x;
                rgb[i]=(r/(255*total)-.485f)/.229f;
                rgb[n+i]=(g/(255*total)-.456f)/.224f;
                rgb[2*n+i]=(b/(255*total)-.406f)/.225f;
            }
        }
        try(OnnxTensor image=OnnxTensor.createTensor(env, FloatBuffer.wrap(rgb),new long[]{1,3,SIZE,SIZE});
            OrtSession.Result result=session.run(java.util.Collections.singletonMap("image",image))){
            float[][] scores=((float[][][])result.get(0).getValue())[0];
            String placement=decode(scores);
            clear=!placement.isEmpty()&&!decode(scores,.95,.995).isEmpty();
            return placement;
        }
    }
    static String decode(float[][] scores){
        return decode(scores,.68,.965);
    }
    private static String decode(float[][] scores,double minimum,double average){
        StringBuilder fen=new StringBuilder();
        int[] counts=new int[13];
        double sum=0;
        for(int i=0;i<64;i++){
            float[] row=scores[i];
            int best=0;
            for(int j=1;j<13;j++) if(row[j]>row[best])best=j;
            double denominator=0;
            for(float v:row) denominator+=Math.exp(v-row[best]);
            double confidence=1/denominator;
            if(!(confidence>=minimum))return "";
            sum+=confidence;
            counts[best]++;
            if((i<8||i>=56)&&(best==1||best==7))return "";
            if(i>0&&i%8==0)fen.append('/');
            fen.append(".PNBRQKpnbrqk".charAt(best));
        }
        if(sum<64*average||counts[6]!=1||counts[12]!=1)return "";
        for(int side:new int[]{1,7}){
            int total=0;
            for(int j=side;j<side+6;j++)total+=counts[j];
            if(total>16||counts[side]>8)return "";
        }
        String placement=fen.toString();
        for(int n=8;n>0;n--)placement=placement.replace("........".substring(0,n),String.valueOf(n));
        return placement;
    }
    public void close() throws OrtException {session.close();}
}
