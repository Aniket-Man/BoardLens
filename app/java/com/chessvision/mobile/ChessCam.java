package com.chessvision.mobile;

import java.nio.*;
import java.util.*;
import org.tensorflow.lite.Interpreter;

final class ChessCam implements AutoCloseable, ScanReader.Predictor {
    private final Interpreter net;
    private final ByteBuffer weights;
    private final Map<Integer,Object> outputs=new HashMap<>();
    private final ScanReader.Raw raw=new ScanReader.Raw();
    ChessCam(byte[] model){
        weights=ByteBuffer.allocateDirect(model.length).order(ByteOrder.nativeOrder());
        weights.put(model).rewind();
        Interpreter.Options opt=new Interpreter.Options();
        opt.setNumThreads(3);
        net=new Interpreter(weights,opt);
        try{
            if(!Arrays.equals(net.getInputTensor(0).shape(),new int[]{1,320,320,4}))throw new IllegalStateException("ChessCam input");
            for(int i=0;i<net.getOutputTensorCount();i++){
                int[] shape=net.getOutputTensor(i).shape();
                if(shape.length!=3||shape[0]!=1||shape[1]!=64)throw new IllegalStateException("ChessCam output");
                float[][] target=switch(shape[2]){
                    case 13 -> raw.pieces;
                    case 3 -> raw.centres;
                    case 2 -> raw.attention;
                    default -> throw new IllegalStateException("ChessCam head");
                };
                outputs.put(i,new float[][][]{target});
            }
            if(outputs.size()!=3)throw new IllegalStateException("Missing ChessCam output");
        }catch(RuntimeException e){net.close();throw e;}
    }
    public ScanReader.Raw predict(ByteBuffer input){
        net.runForMultipleInputsOutputs(new Object[]{input},outputs);
        return raw;
    }
    public void close(){net.close();}
}
