package com.chessvision.mobile;

/** The camera buffer stays in sensor order. Only requested pixels are converted. */
final class SensorFrame {
    final int width,height;
    private final int stride,rows,rotation;
    private final byte[] data;
    private final int[] test;
    SensorFrame(byte[] data,int stride,int rows,int rotation){
        this.data=data;this.stride=stride;this.rows=rows;this.rotation=rotation;test=null;
        width=rotation%180==0?stride:rows;height=rotation%180==0?rows:stride;
        if(data.length<stride*rows*3/2)throw new IllegalArgumentException("Short camera frame");
    }
    SensorFrame(int[] rgb,int w,int h){
        test=rgb;data=null;width=stride=w;height=rows=h;rotation=0;
    }
    // Collect padded planar and interleaved YUV_420_888 into a reusable NV21 buffer.
    static void copyPlane(java.nio.ByteBuffer b,int w,int h,int c,int rowStride,int pixelStride,byte[] data,byte[] row){
        int width=c==0?w:w/2,height=c==0?h:h/2;
        int step=pixelStride,start=b.position();
        for(int y=0;y<height;y++){
            b.position(start+y*rowStride);
            if(c==0&&step==1)b.get(data,y*w,w);
            else{
                b.get(row,0,(width-1)*step+1);
                int offset=c==0?y*w:w*h+y*w+(2-c);
                for(int x=0;x<width;x++)data[offset+x*(c==0?1:2)]=row[x*step];
            }
        }
    }
    private int offset(int x,int y){
        switch(rotation){
            case 90:return (rows-1-x)*stride+y;
            case 180:return (rows-1-y)*stride+stride-1-x;
            case 270:return x*stride+stride-1-y;
            default:return y*stride+x;
        }
    }
    int luma(int x,int y){
        return test==null?data[offset(x,y)]&255:(test[y*width+x]>>8)&255;
    }
    int gray(int x,int y){
        if(test==null)return channel(298*((data[offset(x,y)]&255)-16)+128);
        int p=test[y*width+x];
        return (77*((p>>16)&255)+150*((p>>8)&255)+29*(p&255)+128)>>8;
    }
    private static int channel(int v){return v<0?0:Math.min(255,v>>8);}
    int pixel(int x,int y){
        if(test!=null)return test[y*width+x];
        int at=offset(x,y),row=at/stride;
        int uv=stride*rows+(row>>1)*stride+((at-row*stride)&~1);
        int yy=Math.max(0,(data[at]&255)-16)*298+128,v=(data[uv]&255)-128,u=(data[uv+1]&255)-128;
        return 0xff000000|channel(yy+409*v)<<16|channel(yy-100*u-208*v)<<8|channel(yy+516*u);
    }
    void crop(BoardFinder.Box b,int[] dst,int w,int h){
        for(int j=0;j<h;j++){
            int y=b.y()+(2*j+1)*b.h()/(2*h);
            for(int i=0;i<w;i++)dst[j*w+i]=pixel(b.x()+(2*i+1)*b.w()/(2*w),y);
        }
    }
    // Reject a stale crop when the camera moves or the board leaves the scene.
    int[] signature(BoardFinder.Box b){
        int[] v=new int[16*16];
        for(int i=0;i<v.length;i++)v[i]=luma(b.x()+((i%16)*2+1)*b.w()/32,b.y()+((i/16)*2+1)*b.h()/32);
        return v;
    }
    static float zoomLimit(float left,float top,float right,float bottom,int width){
        float extent=Math.max(Math.max(.5f-left,right-.5f),Math.max(.5f-top,bottom-.5f));
        float safe=.46f/(extent+.12f*Math.max(right-left,bottom-top));
        return Math.min(2.5f,Math.min(safe,390f/(width*(right-left))));
    }
    static boolean steady(int[] old,int[] next){
        if(old==null)return false;
        int diff=0;
        for(int i=0;i<next.length;i++)diff+=Math.abs(next[i]-old[i]);
        return diff<next.length*14;
    }
}
