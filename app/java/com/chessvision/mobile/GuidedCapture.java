package com.chessvision.mobile;

import com.chessvision.mobile.BoardFinder.Box;

/** Align with cheap luma samples. Copy a single central square before running piece models. */
final class GuidedCapture {
    static final float FRACTION=.80f;
    private final BoardFinder finder=new BoardFinder();
    private int[] signature;
    private long last;
    private Box previous;
    private int misses;
    String hint;
    record Shot(SensorFrame image,int[] rgb,Box board,double[] warp){
        ScanReader.Result screen(Fenshot model,Boolean side)throws Exception{
            if(model==null)return null;
            var r=model.read(image,board,warp,side);
            if(r==null&&warp!=null)r=model.read(image,board,null,side);
            return r;
        }
    }
    void reset(){signature=null;previous=null;last=0;misses=0;}
    static boolean fits(Box b,int size){
        if(b==null)return false;
        double goal=size*FRACTION;
        return b.x()>=0&&b.y()>=0&&b.x()+b.w()<=size&&b.y()+b.h()<=size&&Math.abs(b.x()+b.w()*.5-size*.5)<size*.075&&Math.abs(b.y()+b.h()*.5-size*.5)<size*.075
            &&b.w()>=goal*.82&&b.w()<=goal*1.18&&b.h()>=goal*.70&&b.h()<=goal*1.18;
    }
    // Fallback for a square-on board when piece art obscures the grid intersections.
    private static boolean aligned(SensorFrame f,int x,int y,int n){
        int strength=0,count=0;
        for(int r=1;r<8;r++)for(int c=1;c<8;c++){
            int u=x+n*c/8,v=y+n*r/8,d=Math.max(2,n/55);
            int a=f.gray(u-d,v-d),b=f.gray(u+d,v-d),e=f.gray(u-d,v+d),g=f.gray(u+d,v+d);
            int delta=a+g-b-e;
            if(Math.abs(delta)<36||Math.abs(a-g)+Math.abs(b-e)>Math.abs(delta))continue;
            strength+=((r+c)%2==0?1:-1)*Integer.signum(delta);count++;
        }
        return count>=13&&Math.abs(strength)>=.75*count;
    }
    Shot capture(SensorFrame f,long now,PhotoLocator locator)throws Exception{
        int size=Math.min(f.width,f.height),ox=(f.width-size)/2,oy=(f.height-size)/2;
        int n=Math.round(size*FRACTION),margin=(size-n)/2;
        Box board=finder.locate((x,y)->f.gray(ox+x,oy+y),size,size,288);
        double[] warp=null;
        if(fits(board,size)){
            warp=finder.projection(size,size);
        }else if(aligned(f,ox+margin,oy+margin,n)){
            board=new Box(margin,margin,n,n);
        }else{
            if(locator!=null&&(previous!=null||++misses%4==0)){
                Box found=locator.locate(f,224);
                if(found!=null)board=new Box(found.x()-ox,found.y()-oy,found.w(),found.h());
            }
            if(!fits(board,size)){
                resetStability();
                hint=board!=null&&board.w()<n*.82?"Move closer to fill the square":"Fit the board inside the square";
                return null;
            }
        }
        int[] next=f.signature(new Box(ox+margin,oy+margin,n,n));
        boolean stable=previous!=null&&now-last<450&&SensorFrame.steady(signature,next)
            &&Math.abs(previous.x()-board.x())+Math.abs(previous.y()-board.y())<size*.05;
        signature=next;previous=board;last=now;
        if(!stable){hint="Board found · hold still";return null;}
        int[] copy=new int[size*size];
        f.crop(new Box(ox,oy,size,size),copy,size,size);
        return new Shot(new SensorFrame(copy,size,size),copy,board,warp);
    }
    private void resetStability(){signature=null;previous=null;}
}