package com.chessvision.mobile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** Local Rodent IV UCI process. No shell, no network, bounded wait. */
public final class RodentClient {
    private final String executable;
    private final File home;
    public RodentClient(String executable, File home){this.executable=executable;this.home=home;}
    public String bestMove(String fen,int elo,int ms,String personality) throws Exception {
        if(!fen.matches("[prnbqkPRNBQK1-8/]+ [wb] [KQkq-]+ ([a-h][36]|-) [0-9]+ [0-9]+"))
            throw new IOException("Invalid FEN");
        if(!personality.matches("default|dynamic|defender"))throw new IOException("Unknown personality");
        ProcessBuilder pb=new ProcessBuilder(executable).directory(home).redirectErrorStream(true);
        pb.environment().put("RODENT4HOME",home.getAbsolutePath());
        pb.environment().put("RODENT4PERSONALITIES",new File(home,"personalities").getAbsolutePath());
        Process proc=pb.start();
        BlockingQueue<String> lines=new LinkedBlockingQueue<>();
        Thread reader=new Thread(()->{
            try(var in=new BufferedReader(new InputStreamReader(proc.getInputStream(),StandardCharsets.UTF_8))){
                for(String s;(s=in.readLine())!=null;)lines.offer(s);
            }catch(IOException ignored){}finally{lines.offer("!EOF");}
        },"rodent-uci");
        reader.setDaemon(true);reader.start();
        try(var out=new BufferedWriter(new OutputStreamWriter(proc.getOutputStream(),StandardCharsets.UTF_8))){
            send(out,"uci"); await(lines,"uciok",4000);
            send(out,"setoption name PersonalityFile value "+personality+".txt");
            send(out,"setoption name Hash value 16");
            send(out,"setoption name Threads value 1");
            send(out,"setoption name UseBook value false");
            send(out,"setoption name UCI_LimitStrength value true");
            send(out,"setoption name UCI_Elo value "+Math.max(800,Math.min(2800,elo)));
            send(out,"isready");await(lines,"readyok",4000);
            send(out,"position fen "+fen);
            send(out,"go movetime "+Math.max(250,Math.min(2000,ms)));
            String best=await(lines,"bestmove ",8000).split("\\s+")[1];
            if(!best.matches("[a-h][1-8][a-h][1-8][qrbn]?"))throw new IOException("No Rodent move");
            send(out,"quit");
            return best;
        }finally{proc.destroyForcibly();reader.interrupt();}
    }
    private static void send(BufferedWriter w,String x)throws IOException{w.write(x);w.newLine();w.flush();}
    private static String await(BlockingQueue<String> q,String prefix,long ms)throws Exception{
        long end=System.nanoTime()+TimeUnit.MILLISECONDS.toNanos(ms);
        while(true){
            long rem=end-System.nanoTime();if(rem<=0)throw new IOException("Rodent timed out: "+prefix);
            String s=q.poll(rem,TimeUnit.NANOSECONDS);
            if(s==null||s.equals("!EOF"))throw new IOException("Rodent stopped: "+prefix);
            if(s.startsWith(prefix))return s;
        }
    }
}
