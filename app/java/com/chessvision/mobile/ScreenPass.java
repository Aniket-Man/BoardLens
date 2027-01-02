package com.chessvision.mobile;

import com.chessvision.mobile.BoardFinder.Box;

/** Reuse geometry only. Every vote still comes from fresh camera pixels. */
final class ScreenPass {
    private final BoardFinder finder=new BoardFinder();
    private int[] reference;
    private double[] transform;
    private int age,width,height;
    private long detected;
    Box area;
    boolean reused;
    void reset(){area=null;reference=null;age=0;reused=false;}
    ScanReader.Result read(SensorFrame f,Fenshot net,Boolean side,int resolution)throws Exception{
        long now=System.nanoTime();
        reused=false;
        if(reference!=null&&age<2&&width==f.width&&height==f.height&&
           now-detected<500_000_000L&&SensorFrame.steady(reference,f.signature(area))){
            ScanReader.Result next=net.read(f,area,transform,side);
            if(next!=null){age++;reused=true;return next;}
        }
        reset();
        width=f.width;height=f.height;
        area=finder.locate(f::gray,width,height,resolution);
        if(area==null)return null;
        transform=finder.projection(width,height);
        ScanReader.Result next=net.read(f,area,transform,side);
        if(next==null&&transform!=null){
            transform=null;
            next=net.read(f,area,null,side);
        }
        if(next!=null){
            reference=f.signature(area);
            detected=now;
        }
        return next;
    }
}
