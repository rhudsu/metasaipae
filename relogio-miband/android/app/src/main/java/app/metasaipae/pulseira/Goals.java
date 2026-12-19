package app.metasaipae.pulseira;

import android.graphics.Color;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

// Regras das metas para os widgets. Espelham relogio-amazfit/utils/goals.js, com os textos do widget.
final class Goals {
    private static final Locale BR = new Locale("pt", "BR");

    private Goals() {}

    static String dayKey(Date d) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(d);
    }

    static String today() {
        return dayKey(new Date());
    }

    static Calendar parse(String day) {
        String[] p = day.split("-");
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), 12, 0);
        return c;
    }

    // Segunda-feira da semana do dia: a semana do app começa na segunda.
    static String monday(String day) {
        Calendar c = parse(day);
        c.add(Calendar.DAY_OF_MONTH, -((c.get(Calendar.DAY_OF_WEEK) + 5) % 7));
        return dayKey(c.getTime());
    }

    // toggle (feito ou não), slip (só marca se furar), time (cronômetro) ou amount (soma).
    static String kind(JSONObject g) {
        String type = g.optString("type");
        if (type.equals("avoid")) return g.optBoolean("track_slips") ? "slip" : "toggle";
        if (type.equals("time")) return "time";
        if (type.equals("count") || type.equals("liquid")) return "amount";
        return "toggle";
    }

    static double value(JSONObject g) {
        return g.optDouble("value", 0);
    }

    private static double target(JSONObject g) {
        double t = g.optDouble("target", 1);
        return t > 0 ? t : 1;
    }

    private static boolean weekly(JSONObject g) {
        return g.optString("type").equals("weekly");
    }

    private static boolean avoid(JSONObject g) {
        return g.optString("type").equals("avoid");
    }

    static boolean scheduled(JSONObject g, String day) {
        JSONArray w = g.optJSONArray("weekdays");
        if (w == null || w.length() == 0 || w.length() >= 7 || avoid(g)) return true;
        int today = parse(day).get(Calendar.DAY_OF_WEEK) - 1;
        for (int i = 0; i < w.length(); i++) if (w.optInt(i, -1) == today) return true;
        return false;
    }

    static boolean done(JSONObject g) {
        switch (kind(g)) {
            case "slip":
                return value(g) >= 0;
            case "toggle":
                return value(g) >= 1;
            default:
                return value(g) >= target(g);
        }
    }

    // Quanto o desenho enche, de 0 a 1. Meta semanal mostra a semana.
    static float ratio(JSONObject g) {
        if (weekly(g)) return clamp(g.optDouble("week_done", 0) / target(g));
        String kind = kind(g);
        if (kind.equals("slip") || kind.equals("toggle")) return done(g) ? 1 : 0;
        return clamp(value(g) / target(g));
    }

    // Para o mapa de frequência: o valor de um dia qualquer (NaN = sem registro).
    static float dayRatio(JSONObject g, double v) {
        String kind = kind(g);
        if (kind.equals("slip")) return v < 0 ? 0 : 1;
        if (Double.isNaN(v) || v <= 0) return 0;
        return kind.equals("toggle") ? clamp(v) : clamp(v / target(g));
    }

    private static float clamp(double v) {
        return (float) Math.max(0, Math.min(1, v));
    }

    static String number(double n) {
        NumberFormat f = NumberFormat.getInstance(BR);
        f.setMaximumFractionDigits(1);
        return f.format(n);
    }

    static String minutes(double min) {
        int m = (int) Math.round(min);
        if (m < 60) return m + " min";
        return m % 60 == 0 ? m / 60 + "h" : String.format(Locale.ROOT, "%dh%02d", m / 60, m % 60);
    }

    static String unit(JSONObject g) {
        String u = g.isNull("unit") ? "" : g.optString("unit");
        if (!u.isEmpty()) return u;
        return g.optString("type").equals("liquid") ? "ml" : "vezes";
    }

    // O primeiro botão rápido do site para aquela unidade.
    static double quickAdd(JSONObject g) {
        switch (unit(g)) {
            case "ml":
                return 200;
            case "páginas":
            case "minutos":
            case "repetições":
                return 5;
            case "passos":
                return 1000;
            default:
                return 1;
        }
    }

    static String big(JSONObject g) {
        if (weekly(g)) return g.optInt("week_done") + " de " + number(target(g));
        switch (kind(g)) {
            case "slip":
                return done(g) ? "Limpo" : "Furou";
            case "toggle":
                return !done(g) ? "Falta" : avoid(g) ? "Limpo" : "Feito";
            case "time":
                return minutes(value(g));
            default:
                return number(value(g));
        }
    }

    static String small(JSONObject g) {
        if (weekly(g)) return done(g) ? "na semana, feito hoje" : "nesta semana";
        switch (kind(g)) {
            case "time":
                return "de " + minutes(target(g)) + " hoje";
            case "amount":
                return "de " + number(target(g)) + " " + unit(g);
            default:
                return "hoje";
        }
    }

    static String status(JSONObject g) {
        return avoid(g) && !done(g) && kind(g).equals("toggle") ? "Marque se ficou limpo" : big(g) + " " + small(g);
    }

    // Só no app: meta que pede foto, e "Furei", que é sério demais para um toque sem querer.
    static boolean needsApp(JSONObject g) {
        return kind(g).equals("slip") || (g.optBoolean("require_photo") && !done(g));
    }

    static String action(JSONObject g, boolean running) {
        if (kind(g).equals("slip")) return "Abrir";
        if (needsApp(g)) return "Foto";
        switch (kind(g)) {
            case "time":
                return running ? "Parar" : "Iniciar";
            case "amount":
                return "+" + number(quickAdd(g));
            default:
                return done(g) ? "✓" : "Marcar";
        }
    }

    static int color(JSONObject g) {
        try {
            return Color.parseColor(g.optString("color", "#39d353"));
        } catch (IllegalArgumentException e) {
            return Color.parseColor("#39d353");
        }
    }
}
