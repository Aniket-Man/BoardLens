package com.chessvision.mobile;

import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Desktop replay using the bundled piece set and actual ONNX model. */
public class ScreenHarness {
    public static void main(String[] args)throws Exception{
        BufferedImage sprite=ImageIO.read(new File(args[0]));
        String expected="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
        String position="rnbqkbnrpppppppp"+".".repeat(32)+"PPPPPPPPRNBQKBNR";
        try(Fenshot net=new Fenshot(Files.readAllBytes(Path.of(args[1])))){
            for(boolean black:new boolean[]{true,false}){
                BufferedImage image=new BufferedImage(720,960,1);
                Graphics2D g=image.createGraphics();
                g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                for(int i=0;i<64;i++){
                    int x=60+64*(i%8),y=170+64*(i/8);
                    g.setColor(new Color((i%8+i/8)%2==0?0xeeeed2:0x769656));g.fillRect(x,y,64,64);
                    int k="pnbrqkPNBRQK".indexOf(position.charAt(black?63-i:i));
                    if(k>=0){k=(k+6)%12;g.drawImage(sprite,x,y,x+64,y+64,80*k,0,80*(k+1),80,null);}
                }
                g.dispose();
                int[] pixels=image.getRGB(0,0,720,960,null,0,720);
                SensorFrame frame=new SensorFrame(pixels,720,960);
                BoardFinder finder=new BoardFinder();
                var area=finder.find(pixels,720,960);
                var result=net.read(frame,area,finder.projection(720,960),null);
                System.out.println("screen "+black+" "+area+" "+result);
                if(result==null||!expected.equals(result.fen())||result.black()!=black)throw new AssertionError("Wrong digital position");
                net.reset();
                GuidedCapture guide=new GuidedCapture();
                int[] centered=image.getRGB(0,26,640,800,null,0,640);
                SensorFrame view=new SensorFrame(centered,640,800);
                if(guide.capture(view,0,null)!=null)throw new AssertionError("Premature capture");
                var shot=guide.capture(view,50,null);
                if(shot==null)throw new AssertionError("No guided capture "+guide.hint);
                java.util.Arrays.fill(centered,0);
                var frozen=shot.screen(net,null);
                System.out.println("Guided capture "+frozen);
                if(frozen==null||!expected.equals(frozen.fen())||frozen.black()!=black)throw new AssertionError("Guided capture mismatch");
                if(guide.capture(view,80,null)!=null||guide.capture(view,120,null)!=null)throw new AssertionError("Blank captured");
                if(GuidedCapture.fits(new BoardFinder.Box(4,4,130,130),640))throw new AssertionError("Too small");
                net.reset();
                ScreenPass fast=new ScreenPass();
                byte[] yuv=new byte[720*960*3/2];
                for(int i=0;i<pixels.length;i++)yuv[i]=(byte)(16+frame.gray(i%720,i/720)*219/255);
                SensorFrame camera=new SensorFrame(yuv,720,960,0);
                long[] search=new long[20],confirm=new long[20];
                for(int i=0;i<24;i++){
                    fast.reset();net.reset();
                    long begin=System.nanoTime();
                    var a=fast.read(camera,net,null,260);
                    long mid=System.nanoTime();
                    var b=fast.read(camera,net,null,260);
                    long end=System.nanoTime();
                    if(a==null||b==null||!fast.reused||!a.fen().equals(expected)||!b.fen().equals(expected)||
                        a.black()!=black||b.black()!=black)throw new AssertionError("Fast path "+a+" / "+b);
                    if(i>=4){search[i-4]=mid-begin;confirm[i-4]=end-mid;}
                }
                java.util.Arrays.sort(search);java.util.Arrays.sort(confirm);
                System.out.printf("Screen median black=%s search=%.2f ms confirmation=%.2f ms%n",black,search[10]/1e6,confirm[10]/1e6);
                if(fast.read(new SensorFrame(new byte[yuv.length],720,960,0),net,null,260)!=null||fast.reused)
                    throw new AssertionError("Stale board after scene change");
            }
        }
    }
}
