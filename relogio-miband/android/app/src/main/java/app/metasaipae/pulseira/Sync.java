package app.metasaipae.pulseira;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Envia a fila dos widgets e busca o dia de novo, com as mesmas funções watch_* dos relógios.
final class Sync {
    private static final int JOB = 71;
    private static final long FRESH_MS = 20000;
    private static final String DEVICE_NAME = "Widgets do celular";
    static final int WEEKS = 20;
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();

    private Sync() {}

    // pending: mantém o processo vivo enquanto um BroadcastReceiver espera a internet.
    static void async(Context context, boolean force, BroadcastReceiver.PendingResult pending) {
        Context app = context.getApplicationContext();
        WORK.execute(() -> {
            try {
                if (!run(app, force)) whenOnline(app);
            } finally {
                if (pending != null) pending.finish();
            }
        });
    }

    private static void whenOnline(Context context) {
        JobScheduler js = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        js.schedule(new JobInfo.Builder(JOB, new ComponentName(context, SyncJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    // Pede um código para ligar os widgets à conta. Ele é confirmado no site, em Configurações → Relógio.
    static String pairStart(Store store) throws Exception {
        JSONObject res = Api.obj(Api.rpc("watch_pair_start", new JSONObject().put("p_device", DEVICE_NAME)));
        store.sp.edit().putString("pending", res.optString("secret")).apply();
        return res.optString("code");
    }

    // Devolve ok, waiting ou expired.
    static synchronized String pairCheck(Store store) throws Exception {
        if (store.token() != null) return "ok";
        String secret = store.sp.getString("pending", null);
        if (secret == null) return "expired";
        JSONObject res = Api.obj(Api.rpc("watch_pair_claim", new JSONObject().put("p_secret", secret)));
        String status = res.optString("status");
        if (status.equals("ok")) store.sp.edit().putString("token", secret).remove("pending").apply();
        else if (status.equals("expired")) store.sp.edit().remove("pending").apply();
        return status;
    }

    // Devolve false quando faltou internet.
    static synchronized boolean run(Context context, boolean force) {
        Store store = new Store(context);
        try {
            if (!pairCheck(store).equals("ok")) return true;
            boolean fresh = System.currentTimeMillis() - store.sp.getLong("syncedAt", 0) < FRESH_MS;
            if (!force && fresh && store.queue().length() == 0) return true;
            sendQueue(store);
            Object today = Api.rpc("watch_today", new JSONObject().put("p_token", store.token()).put("p_day", Goals.today()));
            store.sp.edit().putString("today", Api.obj(today).toString()).putLong("syncedAt", System.currentTimeMillis()).putBoolean("offline", false).apply();
            if (Widgets.ids(context, AmigosWidget.class).length > 0) {
                Object feed = Api.rpc("watch_feed", new JSONObject().put("p_token", store.token()).put("p_limit", 1));
                store.sp.edit().putString("feed", Api.arr(feed).toString()).apply();
            }
            for (int id : Widgets.ids(context, FreqWidget.class)) history(store, store.goalOf(id));
            return true;
        } catch (Api.NetError e) {
            store.sp.edit().putBoolean("offline", true).apply();
            return false;
        } catch (Api.RpcError e) {
            if (e.disconnected()) store.logout();
            return true;
        } catch (Exception e) {
            return true;
        } finally {
            Widgets.updateAll(context);
        }
    }

    private static void sendQueue(Store store) throws Exception {
        for (JSONArray q = store.queue(); q.length() > 0; q = store.queue()) {
            JSONObject op = q.optJSONObject(0);
            try {
                if (op != null && op.has("post")) {
                    Api.rpc("watch_react", new JSONObject().put("p_token", store.token()).put("p_post", op.optString("post")).put("p_emoji", op.opt("emoji")));
                } else if (op != null) {
                    Api.rpc("watch_checkin", new JSONObject().put("p_token", store.token()).put("p_goal", op.optString("goal"))
                        .put("p_day", op.optString("day")).put("p_value", op.optDouble("value", 0)).put("p_add", op.optBoolean("add")));
                }
            } catch (Api.RpcError e) {
                if (e.disconnected()) throw e;
                // Regra do banco recusou: descarta, e o watch_today traz o valor certo de volta.
            }
            store.dropFirst();
        }
    }

    // watch_history vem da migração 026; sem ela o widget avisa em vez de mostrar um mapa vazio.
    private static void history(Store store, String goal) throws Exception {
        if (goal == null) return;
        Calendar from = Goals.parse(Goals.monday(Goals.today()));
        from.add(Calendar.DAY_OF_MONTH, -7 * (WEEKS - 1));
        try {
            Object days = Api.rpc("watch_history", new JSONObject().put("p_token", store.token()).put("p_goal", goal).put("p_from", Goals.dayKey(from.getTime())));
            store.sp.edit().putString("hist:" + goal, Api.obj(days).toString()).apply();
        } catch (Api.RpcError e) {
            if (e.disconnected()) throw e;
        }
    }
}
