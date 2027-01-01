package com.chessvision.mobile;

import java.nio.file.*;

public class CameraHarness {
    public static void main(String[] args) throws Exception {
        float[][] scores=new float[64][13];
        for(int i=0;i<64;i++)scores[i][i==4?12:i==60?6:0]=15;
        if(!CameraModel.decode(scores).equals("4k3/8/8/8/8/8/8/4K3"))throw new AssertionError();
        scores[20][1]=15;
        if(!CameraModel.decode(scores).isEmpty())throw new AssertionError();
        try(CameraModel model=new CameraModel(Files.readAllBytes(Paths.get(args[0])))){
            if(!model.read(new int[384*384]).isEmpty())throw new AssertionError("Accepted blank image");
        }
    }
}
