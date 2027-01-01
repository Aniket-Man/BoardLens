package com.chessvision.mobile;

import ai.onnxruntime.*;
import java.nio.FloatBuffer;
import java.util.Collections;

/** Small fully convolutional grid segmenter. Each mask pixel covers 4x4 input pixels. */
final class PhotoLocator implements AutoCloseable {
    private final OrtEnvironment env=OrtEnvironment.getEnvironment();
    private final OrtSession session;
    PhotoLocator(byte[] bytes)throws OrtException{
        try(OrtSession.SessionOptions opt=new OrtSession.SessionOptions()){
            opt.setIntraOpNumThreads(2);
            session=env.createSession(bytes,opt);
        }
    }
    BoardFinder.Box locate(SensorFrame frame,int width)throws OrtException{
        int height=4*Math.round(frame.height*width/(4f*frame.width));
        float[] input=new float[width*height];
        for(int y=0;y<height;y++){
            int row=(2*y+1)*frame.height/(2*height);
            for(int x=0;x<width;x++){
                int col=(2*x+1)*frame.width/(2*width);
                input[y*width+x]=frame.luma(col,row)/127.5f-1;
            }
        }
        try(OnnxTensor t=OnnxTensor.createTensor(env,FloatBuffer.wrap(input),new long[]{1,1,height,width});
            OrtSession.Result result=session.run(Collections.singletonMap("gray",t))){
            float[][] mask=((float[][][][])result.get(0).getValue())[0][0];
            return largest(mask,frame.width,frame.height);
        }
    }
    static BoardFinder.Box largest(float[][] mask,int w,int h){
        int rows=mask.length,cols=mask[0].length;
        int[] queue=new int[rows*cols];
        int best=0;
        BoardFinder.Box box=null;
        int[] moves={-1,1,cols,-cols};
        for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){
            if(!(mask[y][x]>0))continue;
            int left=x,right=x,top=y,bottom=y,end=1;
            queue[0]=y*cols+x;mask[y][x]=-100;
            for(int i=0;i<end;i++){
                int j=queue[i],a=j%cols,b=j/cols;
                left=Math.min(left,a);right=Math.max(right,a);bottom=Math.max(bottom,b);
                for(int delta:moves){
                    int k=j+delta;
                    if(k<0||k>=queue.length||Math.abs(k%cols-a)>1||mask[k/cols][k%cols]<=0)continue;
                    mask[k/cols][k%cols]=-100;queue[end++]=k;
                }
            }
            int bw=right-left+1,bh=bottom-top+1;
            if(end<=best||end<20||end<.38*bw*bh||bw>bh*2.8||bh>bw*1.45)continue;
            best=end;
            int l=left*w/cols,t=top*h/rows;
            box=new BoardFinder.Box(l,t,(right+1)*w/cols-l,(bottom+1)*h/rows-t);
        }
        return box;
    }
    public void close()throws OrtException{session.close();}
}
