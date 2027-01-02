package com.chessvision.mobile;

/** Short per-square history, owned exclusively by the recognition worker. */
final class Fusion {
    private final float[][] average=new float[64][13];
    private int count;
    private boolean black;
    private long last;
    void reset(){count=0;}
    int count(){return count;}
    static int best(float[] row){
        int k=0;
        for(int j=1;j<13;j++)if(row[j]>row[k])k=j;
        return k;
    }
    float[][] add(float[][] frame,boolean orientation,long now){
        if(orientation!=black||now-last>1200)reset();
        if(count>0)for(int i=0;i<64;i++){
            int a=best(average[i]),b=best(frame[i]);
            if(a!=b&&average[i][a]>.72&&frame[i][b]>.72){reset();break;}
        }
        last=now;black=orientation;
        count=Math.min(4,count+1);
        for(int i=0;i<64;i++)for(int j=0;j<13;j++)
            average[i][j]=count==1?frame[i][j]:average[i][j]+(frame[i][j]-average[i][j])/count;
        return average;
    }
    static String hint(float[][] values){
        int worst=0;
        for(int i=1;i<64;i++)if(values[i][best(values[i])]<values[worst][best(values[worst])])worst=i;
        return "Check "+(char)('a'+worst%8)+(8-worst/8)+" · hold still";
    }
}
