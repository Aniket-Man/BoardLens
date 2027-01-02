package com.chessvision.mobile;
public class VisionHarness {
    public static void main(String[] args){
        for(int sign:new int[]{1,-1}){
            float[][] points=new float[64][3];
            for(int i=0;i<64;i++){
                double x=sign*(i%8-3.5),y=sign*(i/8-3.5),d=1+.025*y;
                points[i][0]=(float)((.26+.04*x+.005*y)/d);
                points[i][1]=(float)((.72+.05*y)/d);
                points[i][2]=.002f;
            }
            points[10][0]+=.04f;points[44][1]-=.06f;
            VisionGrid g=VisionGrid.fit(points);
            if(g==null||g.crop(1080,1920)==null||sign*g.rankDirection()>=0)throw new AssertionError("Perspective / orientation");
        }
        if(VisionGrid.fit(new float[64][3])!=null)throw new AssertionError("Blank");
        Fusion fusion=new Fusion();
        float[][] sample=new float[64][13];
        for(float[] row:sample)row[0]=1;
        fusion.add(sample,false,0);
        sample[3][0]=.4f;sample[3][1]=.6f;
        if(fusion.add(sample,false,100)[3][0]<.69)throw new AssertionError("Uncertain tile");
        sample[5][0]=0;sample[5][6]=1;
        fusion.add(sample,false,200);
        if(fusion.count()!=1)throw new AssertionError("Move");
        fusion.add(sample,true,300);
        if(fusion.count()!=1)throw new AssertionError("Side change");
        fusion.add(sample,true,2000);
        if(fusion.count()!=1)throw new AssertionError("Expired");
        System.out.println("Perspective, both orientations, motion, stale frame and weak tile checks passed");
    }
}