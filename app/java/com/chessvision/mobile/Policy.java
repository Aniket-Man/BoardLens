package com.chessvision.mobile;
import ai.onnxruntime.*;
import java.nio.*;
import java.util.*;

public final class Policy implements AutoCloseable {
    private final OrtEnvironment env = OrtEnvironment.getEnvironment();
    private final OrtSession session;
    public Policy(String path) throws OrtException {
        try (var options = new OrtSession.SessionOptions()) {
            options.setIntraOpNumThreads(2);
            options.setInterOpNumThreads(1);
            options.setCPUArenaAllocator(false);
            session = env.createSession(path, options);
        }
    }
    private static Map<String,OnnxTensor> inputs(String ak,OnnxTensor a,String bk,OnnxTensor b,String ck,OnnxTensor c){
        Map<String,OnnxTensor> m=new HashMap<>();m.put(ak,a);m.put(bk,b);m.put(ck,c);return m;
    }
    private static float[] slice(OrtSession.Result result, int[] indices) throws OrtException {
        float[][] all = (float[][]) result.get(0).getValue();
        float[] out = new float[indices.length];
        for (int i=0;i<indices.length;i++){
            int p=indices[i];
            if(p<0 || p>=all[0].length || !Float.isFinite(all[0][p]))
                throw new IllegalArgumentException("Invalid policy score");
            out[i]=all[0][p];
        }
        return out;
    }
    public float[] maia(float[] tokens, int player, int opponent, int[] indices) throws OrtException {
        try (var a=OnnxTensor.createTensor(env,FloatBuffer.wrap(tokens),new long[]{1,64,96});
             var b=OnnxTensor.createTensor(env,LongBuffer.wrap(new long[]{player}),new long[]{1});
             var c=OnnxTensor.createTensor(env,LongBuffer.wrap(new long[]{opponent}),new long[]{1});
             var result=session.run(inputs("board_tokens",a,"player_elo",b,"opponent_elo",c))) {
            return slice(result,indices);
        }
    }
    public float[] scratch(long[] board, float[] meta, long[] legal, int count) throws OrtException {
        int[] indices=new int[count];
        for(int i=0;i<count;i++) indices[i]=i;
        try (var a=OnnxTensor.createTensor(env,LongBuffer.wrap(board),new long[]{1,3,64});
             var b=OnnxTensor.createTensor(env,FloatBuffer.wrap(meta),new long[]{1,18});
             var c=OnnxTensor.createTensor(env,LongBuffer.wrap(legal),new long[]{1,256});
             var result=session.run(inputs("board",a,"meta",b,"legal",c))) {
            return slice(result,indices);
        }
    }
    public float[] ahc(float[] tokens, float[] ratings, long history, int[] indices) throws OrtException {
        if(history<0||history>7||ratings.length!=2||tokens.length!=6656)throw new IllegalArgumentException("Bad DSC input");
        try (var a=OnnxTensor.createTensor(env,FloatBuffer.wrap(tokens),new long[]{1,64,104});
             var b=OnnxTensor.createTensor(env,FloatBuffer.wrap(ratings),new long[]{1,2});
             var c=OnnxTensor.createTensor(env,LongBuffer.wrap(new long[]{history}),new long[]{1});
             var result=session.run(inputs("tokens",a,"ratings",b,"history_count",c))) {
            return slice(result,indices);
        }
    }
    @Override public void close() throws OrtException { session.close(); }
}
