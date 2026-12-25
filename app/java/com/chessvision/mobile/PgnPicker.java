package com.chessvision.mobile;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import java.io.*;
public class PgnPicker extends Activity {
 static java.lang.ref.WeakReference<LiveOverlayService> owner=new java.lang.ref.WeakReference<>(null);
 protected void onCreate(Bundle b){
  super.onCreate(b);
  if(b==null)try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),8);}
  catch(Exception e){finish();}
 }
 protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(result!=RESULT_OK||data==null){finish();return;}
  new Thread(()->{
   String value="";
   try(InputStream in=getContentResolver().openInputStream(data.getData());ByteArrayOutputStream buf=new ByteArrayOutputStream()){
    byte[] b=new byte[8192];int n;while((n=in.read(b))>0){if(buf.size()+n>1048576)throw new IOException();buf.write(b,0,n);}
    value=buf.toString("UTF-8");
   }catch(Exception ignored){}
   String s=value;runOnUiThread(()->{LiveOverlayService service=owner.get();if(service!=null)service.picked(s);finish();});
  }).start();
 }
}
