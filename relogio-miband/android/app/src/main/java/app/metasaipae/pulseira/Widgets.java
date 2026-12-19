package app.metasaipae.pulseira;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

// Desenha os widgets a partir do que está no Store.
// As cores que mudam com o tema ficam nos layouts (o Android troca sozinho); aqui só entra a cor da meta.
final class Widgets {
    private static final String SITE = "https://metasaipae.vercel.app";
    private static final Class<?>[] ALL = {HojeWidget.class, MetaWidget.class, QuadrosWidget.class, TempoWidget.class, AmigosWidget.class, FreqWidget.class};
    private static final String[] EMOJI = {"🔥", "💪", "👏", "😂", "❤️"};
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    private Widgets() {}

    static int[] ids(Context c, Class<?> type) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, type));
    }

    static void updateAll(Context c) {
        for (Class<?> type : ALL) for (int id : ids(c, type)) update(c, type, id);
    }

    static void update(Context c, Class<?> type, int id) {
        AppWidgetManager.getInstance(c).updateAppWidget(id, draw(c, new Store(c), type, id));
    }

    private static RemoteViews draw(Context c, Store s, Class<?> type, int id) {
        if (s.token() == null) return notice(c, "Conecte sua conta", "É só uma vez.", "Conectar", activity(c, new Intent(c, ConectarActivity.class)));
        if (!s.loaded()) return notice(c, "Buscando suas metas", "Precisa de internet na primeira vez.", "Atualizar", act(c, "sync"));
        if (type == AmigosWidget.class) return friends(c, s);
        if (type == HojeWidget.class) return today(c, s, id);
        if (type == QuadrosWidget.class) return squares(c, s, id);
        JSONObject g = s.goal(s.goalOf(id));
        if (g == null) {
            Intent choose = new Intent(c, EscolherMetaActivity.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).setData(Uri.parse("metas://escolher/" + id));
            return notice(c, "Nenhuma meta escolhida", "", "Escolher", activity(c, choose));
        }
        if (type == TempoWidget.class) return timer(c, s, g);
        if (type == FreqWidget.class) return frequency(c, s, g);
        return single(c, s, g);
    }

    // ---- toques

    private static PendingIntent activity(Context c, Intent i) {
        return PendingIntent.getActivity(c, 0, i, FLAGS);
    }

    static Intent site(Context c, String path) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + path), c, LauncherActivity.class);
    }

    private static PendingIntent open(Context c, String path) {
        return activity(c, site(c, path));
    }

    private static PendingIntent openGoal(Context c, JSONObject g) {
        return open(c, "/meta/" + g.optString("id"));
    }

    private static PendingIntent act(Context c, String... path) {
        return PendingIntent.getBroadcast(c, 0, WidgetReceiver.intent(c, path), FLAGS);
    }

    private static PendingIntent tap(Context c, JSONObject g) {
        return Goals.needsApp(g) ? openGoal(c, g) : act(c, "tap", g.optString("id"));
    }

    private static void show(RemoteViews v, int id, boolean on) {
        v.setViewVisibility(id, on ? View.VISIBLE : View.GONE);
    }

    private static int option(Context c, int id, String key, int fallback) {
        int v = AppWidgetManager.getInstance(c).getAppWidgetOptions(id).getInt(key, 0);
        return v > 0 ? v : fallback;
    }

    // ---- widgets

    private static RemoteViews notice(Context c, String title, String text, String button, PendingIntent click) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_aviso);
        v.setTextViewText(R.id.titulo, title);
        v.setTextViewText(R.id.texto, text);
        show(v, R.id.texto, !text.isEmpty());
        v.setTextViewText(R.id.botao, button);
        v.setOnClickPendingIntent(R.id.raiz, click);
        return v;
    }

    private static RemoteViews today(Context c, Store s, int id) {
        List<JSONObject> goals = s.todayGoals();
        if (goals.isEmpty()) return notice(c, "Nada para hoje", "Crie uma meta para ela aparecer aqui.", "Nova meta", open(c, "/meta/nova"));
        int done = 0;
        for (JSONObject g : goals) if (Goals.done(g)) done++;

        // Se não couber tudo, o que falta fazer vem primeiro.
        int rows = Math.max(1, (option(c, id, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 220) - 52) / 50);
        List<JSONObject> shown = goals;
        if (goals.size() > rows) {
            shown = new ArrayList<>();
            for (JSONObject g : goals) if (!Goals.done(g)) shown.add(g);
            for (JSONObject g : goals) if (Goals.done(g)) shown.add(g);
            shown = shown.subList(0, rows);
        }
        String sub = done == goals.size() ? "Tudo feito" : done + " de " + goals.size() + " feitas";
        if (goals.size() > shown.size()) sub += ", mais " + (goals.size() - shown.size()) + " no app";

        int waiting = s.queue().length();
        long at = s.sp.getLong("syncedAt", 0);
        String when = DateFormat.getTimeFormat(c).format(new Date(at));
        if (s.sp.getBoolean("offline", false)) when = waiting > 0 ? "Sem internet, " + waiting + " a enviar" : "Sem internet";

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_hoje);
        v.setTextViewText(R.id.sub, sub);
        v.setTextViewText(R.id.hora, when);
        v.setOnClickPendingIntent(R.id.cabeca, open(c, "/"));
        v.setOnClickPendingIntent(R.id.atualizar, act(c, "sync"));
        v.removeAllViews(R.id.linhas);
        for (JSONObject g : shown) v.addView(R.id.linhas, row(c, s, g));
        return v;
    }

    private static RemoteViews row(Context c, Store s, JSONObject g) {
        boolean running = s.timer(g.optString("id")) > 0;
        String action = Goals.action(g, running);
        boolean check = action.equals("✓");
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_linha);
        v.setTextViewText(R.id.nome, g.optString("title"));
        v.setTextViewText(R.id.estado, running ? "Contando agora" : Goals.status(g));
        fill(v, R.id.cel, g);
        v.setTextViewText(R.id.btn_txt, action);
        show(v, R.id.btn_txt, !check);
        show(v, R.id.btn_cor, check);
        show(v, R.id.btn_feito, check);
        v.setInt(R.id.btn_cor, "setColorFilter", Goals.color(g));
        describe(v, g, action);
        v.setOnClickPendingIntent(R.id.btn, tap(c, g));
        v.setOnClickPendingIntent(R.id.abrir, openGoal(c, g));
        return v;
    }

    private static void describe(RemoteViews v, JSONObject g, String action) {
        v.setContentDescription(R.id.btn, (action.equals("✓") ? "Desmarcar" : action) + " " + g.optString("title"));
    }

    private static void fill(RemoteViews v, int id, JSONObject g) {
        v.setInt(id, "setColorFilter", Goals.color(g));
        v.setInt(id, "setImageLevel", Math.round(Goals.ratio(g) * 10000));
    }

    // Nome, número grande (ou o cronômetro correndo) e botão: igual em "Uma meta" e "Cronômetro".
    private static void main(Context c, RemoteViews v, Store s, JSONObject g) {
        long start = s.timer(g.optString("id"));
        boolean running = start > 0;
        String action = Goals.action(g, running);
        v.setTextViewText(R.id.nome, g.optString("title"));
        v.setTextViewText(R.id.grande, Goals.big(g));
        show(v, R.id.grande, !running);
        show(v, R.id.crono, running);
        v.setChronometer(R.id.crono, SystemClock.elapsedRealtime() - (running ? System.currentTimeMillis() - start : 0), null, running);
        v.setTextViewText(R.id.estado, running ? Goals.minutes(Goals.value(g)) + " já somados" : Goals.small(g));
        v.setTextViewText(R.id.btn_txt, action);
        v.setInt(R.id.btn_cor, "setColorFilter", Goals.color(g));
        describe(v, g, action);
        v.setOnClickPendingIntent(R.id.btn, tap(c, g));
        v.setOnClickPendingIntent(R.id.abrir, openGoal(c, g));
    }

    private static RemoteViews single(Context c, Store s, JSONObject g) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_meta);
        main(c, v, s, g);
        fill(v, R.id.enche, g);
        v.setInt(R.id.enche, "setImageAlpha", 107);
        return v;
    }

    private static RemoteViews timer(Context c, Store s, JSONObject g) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_tempo);
        main(c, v, s, g);
        show(v, R.id.descartar, s.timer(g.optString("id")) > 0);
        v.setOnClickPendingIntent(R.id.descartar, act(c, "discard", g.optString("id")));
        return v;
    }

    private static RemoteViews squares(Context c, Store s, int id) {
        List<JSONObject> goals = s.todayGoals();
        if (goals.isEmpty()) return notice(c, "Nada para hoje", "", "Nova meta", open(c, "/meta/nova"));
        int max = Math.max(3, Math.min(6, option(c, id, AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320) / 50));
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_quadros);
        v.removeAllViews(R.id.raiz);
        for (JSONObject g : goals.subList(0, Math.min(max, goals.size()))) {
            boolean done = Goals.done(g);
            boolean running = s.timer(g.optString("id")) > 0;
            String kind = Goals.kind(g);
            RemoteViews q = new RemoteViews(c.getPackageName(), R.layout.w_quadro);
            q.setInt(R.id.cor, "setColorFilter", Goals.color(g));
            q.setInt(R.id.cor, "setImageAlpha", done ? 255 : Math.round(Goals.ratio(g) * 150));
            q.setTextViewText(R.id.simb, running ? "■" : kind.equals("amount") ? "+" : kind.equals("time") ? "▶" : "");
            show(q, R.id.simb, running || !done);
            show(q, R.id.feito, done && !running);
            q.setTextViewText(R.id.nome, g.optString("title"));
            q.setContentDescription(R.id.quadro, g.optString("title") + ": " + Goals.status(g));
            q.setOnClickPendingIntent(R.id.quadro, tap(c, g));
            v.addView(R.id.raiz, q);
        }
        return v;
    }

    private static RemoteViews friends(Context c, Store s) {
        JSONObject p = s.lastPost();
        if (p == null) return notice(c, "Nenhum post nesta semana", "", "Postar agora", open(c, "/feed"));
        String name = p.isNull("name") ? "Alguém" : p.optString("name");
        // Marcação de pessoa vem como @[Nome](id).
        String text = p.isNull("text") ? "" : p.optString("text").replaceAll("@\\[([^\\]\\n]{1,60})\\]\\([0-9a-fA-F-]{36}\\)", "@$1");
        if (text.isEmpty() && p.optBoolean("media")) text = "Postou uma foto ou vídeo";

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_amigos);
        v.setTextViewText(R.id.rosto, name.isEmpty() ? "?" : name.substring(0, name.offsetByCodePoints(0, 1)).toUpperCase(Locale.ROOT));
        v.setTextViewText(R.id.nome, name);
        v.setTextViewText(R.id.quando, (p.isNull("goal") ? "" : p.optString("goal") + ", ") + ago(p.optString("created_at")));
        v.setTextViewText(R.id.texto, text);
        v.setOnClickPendingIntent(R.id.abrir, open(c, "/feed"));
        v.removeAllViews(R.id.reacoes);
        JSONObject counts = p.optJSONObject("reactions");
        for (String e : EMOJI) {
            int n = counts == null ? 0 : counts.optInt(e);
            boolean mine = Store.reacted(p, e);
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.w_reacao);
            r.setTextViewText(R.id.emoji, n > 0 ? e + " " + n : e);
            show(r, R.id.marcada, mine);
            r.setContentDescription(R.id.reagir, (mine ? "Tirar " : "Reagir com ") + e);
            r.setOnClickPendingIntent(R.id.reagir, act(c, "react", p.optString("id"), e));
            v.addView(R.id.reacoes, r);
        }
        return v;
    }

    // created_at vem em UTC, ex.: 2026-12-19T12:00:00.123456+00:00
    private static String ago(String iso) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            long min = Math.max(0, (System.currentTimeMillis() - f.parse(iso.substring(0, 19)).getTime()) / 60000);
            if (min < 1) return "agora";
            if (min < 60) return "há " + min + " min";
            return min < 1440 ? "há " + min / 60 + " h" : "há " + min / 1440 + " d";
        } catch (Exception e) {
            return "";
        }
    }

    private static RemoteViews frequency(Context c, Store s, JSONObject g) {
        String raw = s.sp.getString("hist:" + g.optString("id"), null);
        if (raw == null) return notice(c, g.optString("title"), "A frequência ainda não chegou do servidor.", "Atualizar", act(c, "sync"));
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_freq);
        v.setTextViewText(R.id.nome, g.optString("title"));
        v.setImageViewBitmap(R.id.mapa, map(g, raw));
        v.setOnClickPendingIntent(R.id.raiz, openGoal(c, g));
        return v;
    }

    private static Bitmap map(JSONObject g, String raw) {
        int cell = 26;
        int step = 31;
        Bitmap b = Bitmap.createBitmap(Sync.WEEKS * step - 5, 7 * step - 5, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(b);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        JSONObject days;
        try {
            days = new JSONObject(raw);
        } catch (JSONException e) {
            days = new JSONObject();
        }
        String today = Goals.today();
        String created = g.optString("created_at", "");
        created = created.length() >= 10 ? created.substring(0, 10) : "";
        Calendar d = Goals.parse(Goals.monday(today));
        d.add(Calendar.DAY_OF_MONTH, -7 * (Sync.WEEKS - 1));
        for (int i = 0; i < Sync.WEEKS * 7; i++, d.add(Calendar.DAY_OF_MONTH, 1)) {
            String key = Goals.dayKey(d.getTime());
            if (key.compareTo(today) > 0) break;
            double value = key.equals(today) ? Goals.value(g) : days.optDouble(key, Double.NaN);
            // Antes de a meta existir fica vazio: numa meta "só marca se furar", dia sem registro quer dizer limpo.
            float r = Double.isNaN(value) && key.compareTo(created) < 0 ? 0 : Goals.dayRatio(g, value);
            float x = (i / 7) * step;
            float y = (i % 7) * step;
            paint.setColor(Color.argb(60, 127, 142, 163));
            canvas.drawRoundRect(x, y, x + cell, y + cell, 6, 6, paint);
            if (r <= 0) continue;
            paint.setColor(Goals.color(g));
            paint.setAlpha(r >= 1 ? 255 : r >= 0.66f ? 178 : r >= 0.33f ? 115 : 64);
            canvas.drawRoundRect(x, y, x + cell, y + cell, 6, 6, paint);
        }
        return b;
    }
}
