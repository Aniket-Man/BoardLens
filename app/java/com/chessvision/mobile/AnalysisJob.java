package com.chessvision.mobile;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.webkit.WebView;

public final class AnalysisJob extends JobService {
    private OfflineRuntime runtime;
    static void schedule(Context c){
        JobScheduler scheduler=c.getSystemService(JobScheduler.class);
        if(scheduler.getPendingJob(84)==null)
            scheduler.schedule(new JobInfo.Builder(84,new ComponentName(c,AnalysisJob.class))
                .setRequiresBatteryNotLow(true).setMinimumLatency(5000)
                .setBackoffCriteria(30000,JobInfo.BACKOFF_POLICY_LINEAR).build());
    }
    @Override public boolean onStartJob(JobParameters params){
        if(MainActivity.visible||LiveOverlayService.sharing){
            new android.os.Handler(getMainLooper()).post(()->jobFinished(params,true));return true;
        }
        runtime=new OfflineRuntime(this,new WebView(this),"jobs.html",new OfflineRuntime.Ui(){
            public void complete(int count,boolean retry){
                close();
                if(count>0)notifyPlayer(count);
                jobFinished(params,retry);
            }
        });
        return true;
    }
    private void notifyPlayer(int count){
        NotificationManager manager=getSystemService(NotificationManager.class);
        if(!manager.areNotificationsEnabled())return;
        manager.createNotificationChannel(new NotificationChannel("training","Puzzle updates",NotificationManager.IMPORTANCE_DEFAULT));
        Intent intent=new Intent(this,MainActivity.class).setAction("training").addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        manager.notify(84,new Notification.Builder(this,"training").setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(count==1?"Your puzzle is ready":count+" new puzzles ready")
            .setContentText("Practise moves from your games").setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(this,84,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT)).build());
    }
    private void close(){if(runtime!=null){runtime.close();runtime=null;}}
    @Override public boolean onStopJob(JobParameters params){close();return true;}
    @Override public void onDestroy(){close();super.onDestroy();}
}
