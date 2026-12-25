package com.chessvision.mobile;
import android.graphics.*;
import java.util.*;
final class Clues {
 private final Rect[] clocks=new Rect[2];
 private final long[] old=new long[2];
 private int count=0;
 private long last;
 synchronized void clear(){clocks[0]=clocks[1]=null;last=count=0;}
 synchronized void set(int i,Rect r){clocks[i]=r;last=count=0;}
 synchronized String tick(Bitmap b){
  if(clocks[0]==null||clocks[1]==null)return "";
  int bits=0;
  for(int i=0;i<2;i++){
   Rect r=clocks[i];if(!new Rect(0,0,b.getWidth(),b.getHeight()).contains(r))return "";
   long h=1;
   for(int x=r.left;x<r.right;x+=2)for(int y=r.top;y<r.bottom;y+=2)h=31*h+(b.getPixel(x,y)&0xf0f0f0);
   if(h!=old[i])bits|=1<<i;old[i]=h;
  }
  long now=android.os.SystemClock.elapsedRealtime();
  if(bits==3||now-last>2400)count=0;
  if(bits==1||bits==2){last=now;count=bits==1?Math.max(0,count)+1:Math.min(0,count)-1;}
  return count>=2?"w":count<=-2?"b":"";
 }
 // Compare each square's interior background with the median of the same square colour.
 static int[] highlights(Bitmap b,Rect r){
  int[][] rgb=new int[64][3];int[] parity=new int[64];
  for(int i=0;i<64;i++){
   parity[i]=(i/8+i%8)%2;
   for(int c=0;c<3;c++){
    int[] vals=new int[8];
    for(int j=0;j<8;j++){
     int x=r.left+(int)((i%8+(j%2==0?.11:.89))*r.width()/8);
     int y=r.top+(int)((i/8+.17+.22*(j/2))*r.height()/8);
     vals[j]=b.getPixel(x,y)>>(8*c)&255;
    }Arrays.sort(vals);rgb[i][c]=(vals[3]+vals[4])/2;
   }
  }
  int[] result=new int[2];int n=0;
  for(int p=0;p<2;p++){
   int[] base=new int[3];
   for(int c=0;c<3;c++){
    int[] a=new int[32];int k=0;for(int i=0;i<64;i++)if(parity[i]==p)a[k++]=rgb[i][c];
    Arrays.sort(a);base[c]=a[16];
   }
   for(int i=0;i<64;i++)if(parity[i]==p){
    int d=0;for(int c=0;c<3;c++)d+=Math.abs(base[c]-rgb[i][c]);
    if(d>=78){if(n==2)return new int[0];result[n++]=i;}
   }
  }return n==2?result:new int[0];
 }
}
