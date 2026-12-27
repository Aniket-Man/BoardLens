package com.chessvision.mobile;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import javax.net.ssl.HttpsURLConnection;

final class LocalCoach {
    static final String URL_MODEL="https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf";
    static final String SHA="ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a";
    static final long SIZE=396705472L;
    private static final ExecutorService worker=Executors.newSingleThreadExecutor();
    private static volatile boolean cancel,checked,loaded;
    private static volatile String state="idle",answer="",request="";
    private static volatile HttpsURLConnection active;
    private static native byte[] generateNative(String path,String facts);
    private static native void interruptNative();
    static File target(File dir){return new File(dir,"qwen3-0.6b-q4km.gguf");}
    static File part(File dir){return new File(dir,"coach.partial");}
    static synchronized String status(File dir){
        String s=state;
        if(s.equals("idle"))s=target(dir).length()==SIZE?"ready":part(dir).length()>0?"paused":"missing";
        return s+"|"+part(dir).length()+"|"+request+"|"+answer;
    }
    static synchronized boolean command(File dir,String action,String id,String facts){
        boolean busy=state.equals("loading")||state.equals("checking")||state.equals("thinking");
        if(action.equals("stop")){
            if(busy){
                cancel=true;
                if(loaded&&state.equals("thinking"))interruptNative();
                HttpsURLConnection c=active;if(c!=null)new Thread(c::disconnect).start();
            }
            return true;
        }
        if(busy)return false;
        File file=target(dir),temp=part(dir);
        if(action.equals("delete")){
            state=(!file.exists()||file.delete())&&(!temp.exists()||temp.delete())?"idle":"deleteFailed";
            checked=false;answer="";request="";return true;
        }
        boolean download=action.equals("download");
        if(!download&&(!action.equals("ask")||file.length()!=SIZE||facts==null||facts.length()>800||id==null||!id.matches("[a-zA-Z0-9-]{1,48}")))return false;
        if(download&&file.length()==SIZE)return false;
        request=download?"":id;answer="";cancel=false;state=download?"loading":"thinking";
        worker.execute(()->{
            try{
                if(download){
                    if(temp.length()>SIZE&&!temp.delete())throw new IOException();
                    if(dir.getUsableSpace()<SIZE-temp.length()+32L*1024*1024){state="space";return;}
                    if(temp.length()<SIZE)fetch(temp);
                    if(cancel){state="idle";return;}
                    state="checking";
                    if(!verify(temp)){temp.delete();state="corrupt";return;}
                    if(!temp.renameTo(file))throw new IOException();
                    checked=true;
                }else{
                    if(!checked&&!verify(file)){file.delete();state="corrupt";return;}
                    checked=true;
                    if(!cancel){
                        if(!loaded){System.loadLibrary("boardcoach");loaded=true;}
                        byte[] data=generateNative(file.getAbsolutePath(),facts);
                        if(!cancel&&data!=null)answer=new String(data,StandardCharsets.UTF_8).trim();
                    }
                }
                state="idle";
            }catch(IOException e){state=cancel?"idle":download?"network":"unavailable";}
            catch(Exception|LinkageError e){state="unavailable";}
            finally{active=null;}
        });
        return true;
    }
    static boolean verify(File file)throws Exception{
        if(file.length()!=SIZE)return false;
        MessageDigest md=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(file)){
            byte[] b=new byte[131072];int n;
            while((n=in.read(b))!=-1)md.update(b,0,n);
        }
        StringBuilder hex=new StringBuilder();
        for(byte x:md.digest())hex.append(String.format("%02x",x&255));
        return hex.toString().equals(SHA);
    }
    static boolean permitted(URL url){
        String host=url.getHost();
        return "https".equals(url.getProtocol())&&url.getUserInfo()==null&&(url.getPort()==-1||url.getPort()==443)
            &&(host.equals("huggingface.co")||host.endsWith(".huggingface.co")||host.endsWith(".hf.co"));
    }
    private static void fetch(File temp)throws IOException{
        URL url=new URL(URL_MODEL);
        long offset=temp.length();
        for(int hop=0;hop<7&&!cancel;hop++){
            if(!permitted(url))throw new IOException();
            HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
            active=c;
            try{
                c.setInstanceFollowRedirects(false);c.setUseCaches(false);
                c.setConnectTimeout(20000);c.setReadTimeout(35000);
                c.setRequestProperty("Accept-Encoding","identity");
                if(offset>0)c.setRequestProperty("Range","bytes="+offset+"-");
                int code=c.getResponseCode();
                if(code>=300&&code<400){url=new URL(url,c.getHeaderField("Location"));continue;}
                if(code==200)offset=0;
                else if(code!=206||!("bytes "+offset+"-"+(SIZE-1)+"/"+SIZE).equals(c.getHeaderField("Content-Range")))throw new IOException();
                try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(temp,offset>0)){
                    byte[] buf=new byte[65536];int n;
                    while(!cancel&&(n=in.read(buf))!=-1){
                        if(offset+n>SIZE)throw new IOException();
                        out.write(buf,0,n);offset+=n;
                    }
                    out.getFD().sync();
                }
                if(!cancel&&offset!=SIZE)throw new IOException();
                return;
            }finally{c.disconnect();}
        }
        if(!cancel)throw new IOException();
    }
}
