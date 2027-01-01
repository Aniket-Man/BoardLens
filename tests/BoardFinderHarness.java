package com.chessvision.mobile;
public class BoardFinderHarness {
 public static void main(String[] args){
  int w=960,h=1280;
  BoardFinder finder=new BoardFinder();
  int[] frame=new int[w*h];
  if(finder.find(frame,w,h)!=null)throw new AssertionError("empty frame");
  for(int[] values:new int[][]{{20,780,44},{491,76,56},{88,220,95},{300,480,40}}){
   int left=values[0],top=values[1],step=values[2],size=step*8;
   java.util.Arrays.fill(frame,0xff454545);
   for(int y=0;y<size;y++)for(int x=0;x<size;x++)
     frame[(y+top)*w+x+left]=((y/step+x/step)%2==0)?0xffe0e0e0:0xff686868;
   var box=finder.find(frame,w,h);
   System.out.println(left+","+top+" "+size+" "+box);
   if(box==null||Math.abs(box.x()-left)>step*.35||Math.abs(box.y()-top)>step*.35||
      Math.abs(box.w()-size)>step*.4||Math.abs(box.h()-size)>step*.4)throw new AssertionError("misaligned board");
  }
 }
}
