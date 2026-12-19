package app.metasaipae.pulseira;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

// Mantém a ponte viva em segundo plano (o HyperOS fecha apps parados), com uma notificação fixa.
public final class BridgeService extends Service {
    private static final String CHANNEL = "ponte";

    static void start(Context context) {
        Handlers handlers = Bridge.get(context).handlers;
        if (!handlers.enabled()) return;
        handlers.setEnabled(true); // grava a escolha de quem já usava, para não sumir ao desconectar a conta
        Intent i = new Intent(context, BridgeService.class);
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(i);
        else context.startService(i);
    }

    static void stop(Context context) {
        Bridge.get(context).stop();
        context.stopService(new Intent(context, BridgeService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Ponte com a pulseira", NotificationManager.IMPORTANCE_MIN));
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, PulseiraActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        Notification n = b.setContentTitle("Metas na pulseira")
            .setContentText("Sincronizando as metas com a Mi Band")
            .setSmallIcon(R.drawable.ic_stat)
            .setContentIntent(open)
            .setOngoing(true)
            .build();
        startForeground(1, n);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Bridge bridge = Bridge.get(this);
        if (!bridge.handlers.enabled()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        bridge.start();
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
