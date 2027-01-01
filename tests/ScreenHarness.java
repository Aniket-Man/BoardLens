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
            }
        }
    }
}
