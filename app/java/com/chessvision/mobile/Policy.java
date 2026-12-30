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
    private static Map<String,OnnxTensor> chessformerInputs(OnnxTensor a,OnnxTensor b,OnnxTensor c,OnnxTensor d,OnnxTensor e,OnnxTensor f){
        Map<String,OnnxTensor> m=new HashMap<>();m.put("meta",a);m.put("pieces",b);m.put("ratings",c);m.put("clocks",d);m.put("froms",e);m.put("promos",f);return m;
    }
    private static double logProbability(float[] logits,int i) {
        if(i<0||i>=logits.length)throw new IllegalArgumentException("Invalid Chessformer index");
        double max=-Double.MAX_VALUE;
        for(float x:logits){if(!Float.isFinite(x))throw new IllegalArgumentException("Invalid Chessformer logit");max=Math.max(max,x);}
        double sum=0;for(float x:logits)sum+=Math.exp(x-max);
        return logits[i]-max-Math.log(sum);
    }
    public float[] chessformer(long[] meta,long[] pieces,float[] ratings,float[] clocks,long[] froms,long[] promos,long[] indices) throws OrtException {
        try(var a=OnnxTensor.createTensor(env,LongBuffer.wrap(meta),new long[]{1,6});
            var b=OnnxTensor.createTensor(env,LongBuffer.wrap(pieces),new long[]{1,32,4});
            var c=OnnxTensor.createTensor(env,FloatBuffer.wrap(ratings),new long[]{1,2});
            var d=OnnxTensor.createTensor(env,FloatBuffer.wrap(clocks),new long[]{1,3});
            var e=OnnxTensor.createTensor(env,LongBuffer.wrap(froms),new long[]{1,16});
            var f=OnnxTensor.createTensor(env,LongBuffer.wrap(promos),new long[]{1,24,2});
            var result=session.run(chessformerInputs(a,b,c,d,e,f))) {
            float[][] first=(float[][])result.get(0).getValue();
            float[][][] second=(float[][][])result.get(1).getValue(),third=(float[][][])result.get(2).getValue();
            float[] out=new float[indices.length/4];
            for(int i=0;i<out.length;i++){
                int k=Math.toIntExact(indices[4*i]),to=Math.toIntExact(indices[4*i+1]),p=Math.toIntExact(indices[4*i+2]),promo=Math.toIntExact(indices[4*i+3]);
                if(k<0||k>=16||froms[k]<0||froms[k]>=64||p>=24)throw new IllegalArgumentException("Invalid branch");
                double score=logProbability(first[0],(int)froms[k])+logProbability(second[0][k],to);
                if(p>=0){if(promos[2*p]!=k||promos[2*p+1]!=to)throw new IllegalArgumentException("Invalid promotion branch");score+=logProbability(third[0][p],promo);}
                out[i]=(float)score;
            }
            return out;
        }
    }
    @Override public void close() throws OrtException { session.close(); }
}
