package com.chessvision.mobile;

import java.util.Arrays;
import com.chessvision.mobile.BoardFinder.Box;

/** Robust projective fit from FEN-ordered square centres, in normalized sensor space. */
final class VisionGrid {
    private final double[] h;
    private VisionGrid(double[] h){this.h=h;}
    double at(double x,double y,int axis){
        int i=3*axis;
        return (h[i]*x+h[i+1]*y+h[i+2])/(1+h[6]*x+h[7]*y);
    }
    double rankDirection(){return at(0,-4,1)-at(0,4,1);}
    Box crop(int w,int height){
        double l=1,r=0,t=1,b=0;
        for(int x:new int[]{-4,4})for(int y:new int[]{-4,4}){
            double u=at(x,y,0),v=at(x,y,1);
            l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
        }
        if(l<-.08||r>1.08||t<-.08||b>1.08||w*(r-l)<88||height*(b-t)<65)return null;
        double dx=.08*(r-l),dy=.14*(b-t);
        int x=Math.max(0,(int)((l-dx)*w)),y=Math.max(0,(int)((t-dy)*height));
        return new Box(x,y,Math.min(w,(int)Math.ceil((r+dx)*w))-x,Math.min(height,(int)Math.ceil((b+dy)*height))-y);
    }
    static VisionGrid fit(float[][] points){
        VisionGrid grid=null;
        double[] errors=new double[64],uncertainty=new double[64];
        Arrays.fill(errors,0);
        for(int pass=0;pass<4;pass++){
            double[][] a=new double[8][9];
            for(int i=0;i<64;i++){
                double x=i%8-3.5,y=i/8-3.5,u=points[i][0],v=points[i][1];
                if(!Double.isFinite(u+v+points[i][2]))return null;
                double weight=1/(1+16*errors[i]*errors[i]);
                for(double[] row:new double[][]{{x,y,1,0,0,0,-x*u,-y*u,u},{0,0,0,x,y,1,-x*v,-y*v,v}})
                    for(int j=0;j<8;j++)for(int k=0;k<9;k++)a[j][k]+=weight*row[j]*row[k];
            }
            double[] h=new double[8];
            for(int j=0;j<8;j++){
                for(int k=j+1;k<8;k++)if(Math.abs(a[k][j])>Math.abs(a[j][j])){
                    double[] tmp=a[k];a[k]=a[j];a[j]=tmp;
                }
                double d=a[j][j];
                if(Math.abs(d)<1e-10)return null;
                for(int k=j;k<9;k++)a[j][k]/=d;
                for(int k=0;k<8;k++)if(k!=j){
                    double m=a[k][j];
                    for(int p=j;p<9;p++)a[k][p]-=m*a[j][p];
                }
            }
            for(int i=0;i<8;i++)h[i]=a[i][8];
            if(4*(Math.abs(h[6])+Math.abs(h[7]))>.8)return null;
            grid=new VisionGrid(h);
            double area=(h[0]-h[2]*h[6])*(h[4]-h[5]*h[7])-(h[1]-h[2]*h[7])*(h[3]-h[5]*h[6]);
            if(!(area>1e-6))return null;
            for(int i=0;i<64;i++){
                double x=i%8-3.5,y=i/8-3.5,d=1+h[6]*x+h[7]*y;
                double pitch=Math.sqrt(area/(d*d*d));
                errors[i]=Math.hypot(points[i][0]-grid.at(x,y,0),points[i][1]-grid.at(x,y,1))/pitch;
                uncertainty[i]=points[i][2]/pitch;
            }
        }
        Arrays.sort(errors);Arrays.sort(uncertainty);
        return errors[39]<.45&&uncertainty[32]<=.6?grid:null;
    }
}
