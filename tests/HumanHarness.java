package com.chessvision.mobile;
import java.io.*;
import java.util.*;
public class HumanHarness {
    static long[] longs(String s){return Arrays.stream(s.split(",")).mapToLong(Long::parseLong).toArray();}
    static float[] floats(String s){String[] a=s.split(",");float[] v=new float[a.length];for(int i=0;i<a.length;i++)v[i]=Float.parseFloat(a[i]);return v;}
    public static void main(String[] args) throws Exception{
        var rodent=new RodentClient(new File(args[1]).getAbsolutePath(),new File(args[2]).getAbsoluteFile());
        try(var model=new Policy(args[0]);var in=new BufferedReader(new InputStreamReader(System.in))){
            for(String line;(line=in.readLine())!=null;){
                String[] f=line.split("\\t");
                if(f[0].equals("rodent"))System.out.println(rodent.bestMove(f[1],Integer.parseInt(f[2]),750,f[3]));
                else{
                    float[] scores=model.chessformer(longs(f[1]),longs(f[2]),floats(f[3]),floats(f[4]),longs(f[5]),longs(f[6]),longs(f[7]));
                    int best=0;for(int i=0;i<scores.length;i++){if(!Float.isFinite(scores[i]))throw new IllegalStateException("Nonfinite");if(scores[i]>scores[best])best=i;}
                    System.out.println(best);
                }
            }
        }
    }
}
