package com.chessvision.mobile;
import java.awt.image.*;
import java.awt.*;
import java.io.*;
import javax.imageio.ImageIO;
import java.nio.file.*;
public class CameraReplay{
 public static void main(String[] args)throws Exception{
  BufferedImage src=ImageIO.read(new File(args[0]));
  String expected="5rk1/pp3r1p/2pQ2p1/4pq1n/2P4P/8/PP2NP1R/3RK3";
  Process p=new ProcessBuilder("python","tests/chesscam-replay.py").redirectError(ProcessBuilder.Redirect.INHERIT).start();
  try(CameraModel model=new CameraModel(Files.readAllBytes(Path.of("app/assets/models/camera.onnx")));
    DataInputStream in=new DataInputStream(new BufferedInputStream(p.getInputStream()));OutputStream out=p.getOutputStream()){
   ScanReader r=new ScanReader(input->{
    try{
     byte[] bytes=new byte[input.remaining()];input.get(bytes);out.write(bytes);out.flush();
     ScanReader.Raw a=new ScanReader.Raw();
     for(float[][] mat:new float[][][]{a.pieces,a.centres,a.attention})for(float[] row:mat)for(int i=0;i<row.length;i++)row[i]=in.readFloat();
     return a;
    }catch(Exception ex){throw new RuntimeException(ex);}
   });
   int exact=0;
   for(int w:new int[]{1280,960})for(int percent:new int[]{90,60,40,30,20,0}){
    int h=1280,d=w*percent/100;
    BufferedImage pic=new BufferedImage(w,h,1);
    Graphics2D g=pic.createGraphics();g.setColor(new Color(92,92,92));g.fillRect(0,0,w,h);
    if(d>0)g.drawImage(src.getScaledInstance(d,d,Image.SCALE_AREA_AVERAGING),(w-d)/4,(h-d)/3,null);g.dispose();
    SensorFrame frame=new SensorFrame(pic.getRGB(0,0,w,h,null,0,w),w,h);
    r.reset();long now=System.nanoTime();
    r.rewindSearch();
    var a=r.read(frame,null,model);
    for(int n=0;n<9&&(a==null||a.fen().isEmpty());n++)a=r.searchWindow(frame,null);
    var b=r.read(frame,null,model);
    if(a!=null&&!a.fen().isEmpty()){
     if(!a.fen().equals(expected)||!a.black()||!a.equals(b)||percent==0)throw new AssertionError("Incorrect scan "+a);
     exact++;
    }
    System.out.println(w+" "+percent+" "+(a!=null&&a.fen().equals(expected)&&a.black()&&a.equals(b)?"exact":a)+" "+(System.nanoTime()-now)/1000000);
   }
   if(exact<8)throw new AssertionError("Too few successful photo replays: "+exact);
  }finally{p.destroy();}
 }
}
