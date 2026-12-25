package com.chessvision.mobile;
import java.io.*;
import java.util.*;

public class JavaHarness {
    private static float[] floats(DataInputStream in,int n)throws Exception{
        float[] a=new float[n];for(int i=0;i<n;i++)a[i]=in.readFloat();return a;
    }
    private static long[] longs(DataInputStream in,int n)throws Exception{
        long[] a=new long[n];for(int i=0;i<n;i++)a[i]=in.readInt();return a;
    }
    public static void main(String[] args)throws Exception{
        try(var maia=new Policy(args[0]);var scratch=new Policy(args[1])){
            DataInputStream input=new DataInputStream(new BufferedInputStream(System.in));
            DataOutputStream out=new DataOutputStream(new BufferedOutputStream(System.out));
            for(;;){
                int op;try{op=input.readInt();}catch(EOFException e){break;}
                int count=input.readInt();float[] scores;
                if(op==0){
                    int a=input.readInt(),b=input.readInt();
                    float[] f=floats(input,6144);int[] ix=new int[count];
                    for(int i=0;i<count;i++)ix[i]=input.readInt();
                    scores=maia.maia(f,a,b,ix);
                }else scores=scratch.scratch(longs(input,192),floats(input,18),longs(input,256),count);
                for(float x:scores)out.writeFloat(x);
                out.flush();
            }
        }
    }
}
