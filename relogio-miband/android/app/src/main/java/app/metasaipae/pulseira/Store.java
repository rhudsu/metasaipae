package app.metasaipae.pulseira;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

// O que os widgets guardam no celular: a conexão, a última foto do dia e a fila do que foi tocado.
// Todo toque entra na fila e aparece na hora; o Sync envia quando há internet.
final class Store {
    private static final Object LOCK = new Object();
    final SharedPreferences sp;

    Store(Context context) {
        sp = context.getApplicationContext().getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    String token() {
        return sp.getString("token", null);
    }

    // Esquece tudo, menos qual meta cada widget mostra (meta:<widget>).
    void logout() {
        synchronized (LOCK) {
            SharedPreferences.Editor e = sp.edit();
            for (String k : sp.getAll().keySet()) if (!k.startsWith("meta:")) e.remove(k);
            e.apply();
        }
    }

    private static JSONObject object(String s) {
        try {
            return s == null ? null : new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    private static JSONArray array(String s) {
        try {
            return s == null ? new JSONArray() : new JSONArray(s);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    // ---- fila

    JSONArray queue() {
        return array(sp.getString("queue", null));
    }

    private void push(JSONObject op) {
        synchronized (LOCK) {
            sp.edit().putString("queue", queue().put(op).toString()).apply();
        }
    }

    void dropFirst() {
        synchronized (LOCK) {
            JSONArray q = queue();
            JSONArray rest = new JSONArray();
            for (int i = 1; i < q.length(); i++) rest.put(q.opt(i));
            sp.edit().putString("queue", rest.toString()).apply();
        }
    }

    // ---- metas do dia

    boolean loaded() {
        return sp.contains("today");
    }

    List<JSONObject> goals() {
        List<JSONObject> out = new ArrayList<>();
        JSONObject data = object(sp.getString("today", null));
        JSONArray list = data == null ? null : data.optJSONArray("goals");
        if (list == null) return out;
        String today = Goals.today();
        String day = data.optString("day", today);
        boolean sameDay = day.equals(today);
        boolean sameWeek = Goals.monday(day).equals(Goals.monday(today));
        JSONArray q = queue();
        for (int i = 0; i < list.length(); i++) {
            JSONObject g = list.optJSONObject(i);
            if (g == null) continue;
            try {
                if (!sameDay) g.put("value", JSONObject.NULL);
                if (!sameWeek) g.put("week_done", 0);
                for (int k = 0; k < q.length(); k++) {
                    JSONObject op = q.optJSONObject(k);
                    if (op != null && op.optString("goal").equals(g.optString("id")) && op.optString("day").equals(today)) apply(g, op);
                }
            } catch (JSONException ignored) {
            }
            out.add(g);
        }
        return out;
    }

    private static void apply(JSONObject g, JSONObject op) throws JSONException {
        boolean before = Goals.value(g) >= 1;
        double v = op.optDouble("value", 0);
        g.put("value", op.optBoolean("add") ? Math.max(0, Goals.value(g) + v) : v);
        boolean after = Goals.value(g) >= 1;
        if (before != after) g.put("week_done", Math.max(0, g.optInt("week_done") + (after ? 1 : -1)));
    }

    // Metas que valem hoje, na ordem do app.
    List<JSONObject> todayGoals() {
        List<JSONObject> out = new ArrayList<>();
        for (JSONObject g : goals()) if (Goals.scheduled(g, Goals.today())) out.add(g);
        return out;
    }

    JSONObject goal(String id) {
        for (JSONObject g : goals()) if (g.optString("id").equals(id)) return g;
        return null;
    }

    private void mark(String goal, double value, boolean add) {
        try {
            push(new JSONObject().put("goal", goal).put("day", Goals.today()).put("value", value).put("add", add));
        } catch (JSONException ignored) {
        }
    }

    // Toque no botão da meta. Devolve um aviso para mostrar, ou null.
    String tap(String id) {
        JSONObject g = goal(id);
        if (g == null || Goals.needsApp(g)) return null;
        switch (Goals.kind(g)) {
            case "amount":
                mark(id, Goals.quickAdd(g), true);
                return null;
            case "time":
                long start = timer(id);
                if (start == 0) {
                    sp.edit().putLong("timer:" + id, System.currentTimeMillis()).apply();
                    return null;
                }
                discard(id);
                long min = Math.round((System.currentTimeMillis() - start) / 60000.0);
                if (min < 1) return "Menos de 1 minuto: não somou";
                mark(id, min, true);
                return Goals.minutes(min) + " somados";
            default:
                mark(id, Goals.done(g) ? 0 : 1, false);
                return null;
        }
    }

    // Hora em que o cronômetro começou (0 = parado).
    long timer(String id) {
        return sp.getLong("timer:" + id, 0);
    }

    void discard(String id) {
        sp.edit().remove("timer:" + id).apply();
    }

    // ---- amigos

    JSONObject lastPost() {
        JSONObject p = array(sp.getString("feed", null)).optJSONObject(0);
        if (p == null) return null;
        JSONArray q = queue();
        for (int i = 0; i < q.length(); i++) {
            JSONObject op = q.optJSONObject(i);
            if (op == null || !op.optString("post").equals(p.optString("id"))) continue;
            try {
                JSONObject counts = p.optJSONObject("reactions");
                if (counts == null) counts = new JSONObject();
                JSONArray mine = p.optJSONArray("mine");
                for (int k = 0; mine != null && k < mine.length(); k++) {
                    String e = mine.optString(k);
                    counts.put(e, Math.max(0, counts.optInt(e) - 1));
                }
                JSONArray now = new JSONArray();
                if (!op.isNull("emoji")) {
                    String e = op.optString("emoji");
                    now.put(e);
                    counts.put(e, counts.optInt(e) + 1);
                }
                p.put("mine", now).put("reactions", counts);
            } catch (JSONException ignored) {
            }
        }
        return p;
    }

    static boolean reacted(JSONObject post, String emoji) {
        JSONArray mine = post.optJSONArray("mine");
        for (int i = 0; mine != null && i < mine.length(); i++) if (mine.optString(i).equals(emoji)) return true;
        return false;
    }

    void react(String post, String emoji) {
        JSONObject p = lastPost();
        if (p == null || !p.optString("id").equals(post)) return;
        try {
            push(new JSONObject().put("post", post).put("emoji", reacted(p, emoji) ? JSONObject.NULL : emoji));
        } catch (JSONException ignored) {
        }
    }

    // ---- qual meta cada widget mostra

    String goalOf(int widgetId) {
        return sp.getString("meta:" + widgetId, null);
    }

    void setGoal(int widgetId, String goal) {
        sp.edit().putString("meta:" + widgetId, goal).apply();
    }

    void forget(int widgetId) {
        sp.edit().remove("meta:" + widgetId).apply();
    }
}
