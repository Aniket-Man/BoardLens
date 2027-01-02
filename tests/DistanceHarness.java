package com.chessvision.mobile;
import java.nio.file.*;

public class DistanceHarness {
    public static void main(String[] args)throws Exception{
        if(SensorFrame.zoomLimit(.4f,.45f,.6f,.58f,1080)<1.5||
                SensorFrame.zoomLimit(.01f,.04f,.18f,.21f,1080)>1)throw new AssertionError("Zoom clipped a board");
        byte[] yuv=new byte[]{16,50,100,(byte)235,(byte)128,(byte)128};
        byte[] packed=new byte[12],scratch=new byte[8];
        SensorFrame.copyPlane(java.nio.ByteBuffer.wrap(new byte[]{1,2,3,4,0,0,5,6,7,8}),4,2,0,6,1,packed,scratch);
        SensorFrame.copyPlane(java.nio.ByteBuffer.wrap(new byte[]{0,10,0,12}).position(1),4,2,1,4,2,packed,scratch);
        SensorFrame.copyPlane(java.nio.ByteBuffer.wrap(new byte[]{9,11}),4,2,2,2,1,packed,scratch);
        if(!java.util.Arrays.equals(packed,new byte[]{1,2,3,4,5,6,7,8,9,10,11,12}))throw new AssertionError("Plane strides");
        SensorFrame rotated=new SensorFrame(yuv,2,2,90);
        if(rotated.luma(0,0)!=100||rotated.luma(1,0)!=16||rotated.luma(0,1)!=235||
           (rotated.pixel(0,1)&255)!=255)throw new AssertionError("Camera rotation");
        try(PhotoLocator net=new PhotoLocator(Files.readAllBytes(Paths.get(args[0])))){
            int[] data=new int[960*1280];
            if(net.locate(new SensorFrame(data,960,1280),224)!=null)throw new AssertionError("Blank frame");
            for(int size:new int[]{176,224,320,440}){
                java.util.Arrays.fill(data,0xff646464);
                int left=61,top=710;
                for(int y=0;y<size;y++)for(int x=0;x<size;x++){
                    data[(y+top)*960+x+left]=((x*8/size+y*8/size)%2==0)?0xffdcdcdc:0xff777777;
                }
                SensorFrame f=new SensorFrame(data,960,1280);
                BoardFinder.Box b=net.locate(f,224);
                System.out.println("Distance "+size+" "+b);
                if(b==null||Math.abs(b.x()-left)>size*.2||Math.abs(b.w()-size)>size*.25||
                  Math.abs(b.y()-top)>size*.2||Math.abs(b.h()-size)>size*.25)throw new AssertionError("Missed grid");
                if(!SensorFrame.steady(f.signature(b),f.signature(b)))throw new AssertionError("Tracking");
            }
        }
        String fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
        for(boolean black:new boolean[]{true,false}){
            int[] p=new int[192*192];
            for(int y=0;y<192;y++)for(int x=0;x<192;x++){
                boolean piece=(y<48||y>=144)&&Math.hypot(x%24-12,y%24-12)<9;
                p[y*192+x]=piece?((y>96)==black?0xff151515:0xfff8f8f8):((x/24+y/24)%2==0?0xffaaaaaa:0xff606060);
            }
            if(BoardFinder.blackBelow(fen,p,192,192)!=black)throw new AssertionError("Wrong side");
        }
    }
}
