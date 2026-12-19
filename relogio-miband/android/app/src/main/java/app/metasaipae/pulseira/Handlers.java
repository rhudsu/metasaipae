package app.metasaipae.pulseira;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Iterator;

// O que a pulseira pede ao celular. Mesmo papel do app-side do Bip 6 (relogio-amazfit/app-side/index.js).
// O token da pulseira fica só aqui (SharedPreferences); a pulseira nunca vê o token.
final class Handlers {
    static final String DEVICE_NAME = "Xiaomi Smart Band 10";
    private static final String[][] EMOJI = {
        {"fogo", "🔥"}, {"forca", "💪"}, {"palmas", "👏"}, {"risos", "😂"}, {"amei", "❤️"}
    };

    private final SharedPreferences sp;

    Handlers(Context context) {
        sp = context.getSharedPreferences("metas", Context.MODE_PRIVATE);
    }

    String token() {
        return sp.getString("token", null);
    }

    String name() {
        return sp.getString("name", "");
    }

    // A ponte só roda para quem usa pulseira. Quem já estava conectado antes desta opção existir continua ligado.
    boolean enabled() {
        return sp.getBoolean("ponte", token() != null);
    }

    void setEnabled(boolean on) {
        sp.edit().putBoolean("ponte", on).apply();
    }

    long lastSync() {
        return sp.getLong("lastSync", 0);
    }

    JSONObject handle(String method, JSONObject params) throws Exception {
        switch (method) {
            case "SYNC":
                return sync(params);
            case "FEED":
                return feed(params);
            case "PAIR_START":
                return pairStart();
            case "PAIR_CHECK":
                return pairCheck();
            case "DISCONNECT":
                disconnect();
                return new JSONObject();
            case "PING":
                return new JSONObject().put("pong", true).put("paired", token() != null);
            default:
                throw new IllegalArgumentException("Pedido desconhecido: " + method);
        }
    }

    private void logout() {
        sp.edit().remove("token").remove("name").apply();
    }

    private static String emojiOf(String key) {
        for (String[] e : EMOJI) if (e[0].equals(key)) return e[1];
        return null;
    }

    private static String keyOf(String emoji) {
        for (String[] e : EMOJI) if (e[1].equals(emoji)) return e[0];
        return null;
    }

    // n[0]: quantas reações já foram (a pulseira tira essas da fila mesmo se a internet cair no meio).
    private void sendReacts(JSONArray reacts, int[] n) throws Exception {
        for (int i = 0; i < reacts.length(); i++) {
            JSONObject r = reacts.optJSONObject(i);
            if (r == null) {
                n[0]++;
                continue;
            }
            String key = r.isNull("key") ? null : r.optString("key", null);
            String emoji = key == null ? null : emojiOf(key);
            try {
                Api.rpc("watch_react", new JSONObject().put("p_token", token()).put("p_post", r.optString("post")).put("p_emoji", emoji == null ? JSONObject.NULL : emoji));
            } catch (Api.RpcError e) {
                if (e.disconnected()) throw e;
            }
            n[0]++;
        }
    }

    // Posts vêm com reações por emoji; a pulseira usa os nomes (fogo, forca...). Texto mais curto para o Bluetooth.
    private JSONArray loadFeed() throws Exception {
        JSONArray list = Api.arr(Api.rpc("watch_feed", new JSONObject().put("p_token", token()).put("p_limit", 15)));
        JSONArray out = new JSONArray();
        for (int i = 0; i < list.length(); i++) {
            JSONObject p = list.optJSONObject(i);
            if (p == null) continue;
            JSONObject reactions = new JSONObject();
            JSONObject raw = p.optJSONObject("reactions");
            if (raw != null) {
                for (Iterator<String> it = raw.keys(); it.hasNext(); ) {
                    String emoji = it.next();
                    String key = keyOf(emoji);
                    if (key != null) reactions.put(key, raw.optInt(emoji));
                }
            }
            JSONArray mine = new JSONArray();
            JSONArray rawMine = p.optJSONArray("mine");
            if (rawMine != null) {
                for (int k = 0; k < rawMine.length(); k++) {
                    String key = keyOf(rawMine.optString(k));
                    if (key != null) mine.put(key);
                }
            }
            String text = p.optString("text", "");
            if (p.isNull("text")) text = "";
            if (text.length() > 240) text = text.substring(0, 239) + "…";
            out.put(new JSONObject()
                .put("id", p.optString("id"))
                .put("created_at", p.optString("created_at"))
                .put("text", text)
                .put("media", p.optBoolean("media"))
                .put("name", p.optString("name", ""))
                .put("goal", p.isNull("goal") ? JSONObject.NULL : p.optString("goal"))
                .put("color", p.isNull("color") ? JSONObject.NULL : p.optString("color"))
                .put("reactions", reactions)
                .put("mine", mine));
        }
        return out;
    }

    private JSONObject sync(JSONObject params) throws Exception {
        JSONArray ops = params.optJSONArray("ops");
        JSONArray reacts = params.optJSONArray("reacts");
        if (ops == null) ops = new JSONArray();
        if (reacts == null) reacts = new JSONArray();
        if (token() == null) return new JSONObject().put("paired", false).put("done", ops.length()).put("reacted", reacts.length());

        int done = 0;
        int[] reacted = {0};
        JSONArray errors = new JSONArray();
        try {
            for (int i = 0; i < ops.length(); i++) {
                JSONObject op = ops.optJSONObject(i);
                if (op != null) {
                    try {
                        Api.rpc("watch_checkin", new JSONObject()
                            .put("p_token", token())
                            .put("p_goal", op.optString("goal"))
                            .put("p_day", op.optString("day"))
                            .put("p_value", op.optDouble("value", 0))
                            .put("p_add", op.optBoolean("add")));
                    } catch (Api.RpcError e) {
                        if (e.disconnected()) throw e;
                        errors.put(e.getMessage());
                    }
                }
                done++;
            }
            sendReacts(reacts, reacted);
            JSONObject today = Api.obj(Api.rpc("watch_today", new JSONObject().put("p_token", token()).put("p_day", params.optString("day"))));
            JSONObject prefs = today.optJSONObject("prefs");
            if (today.has("name")) sp.edit().putString("name", today.optString("name")).apply();
            if (prefs != null) sp.edit().putString("prefs", prefs.toString()).apply();
            JSONArray goals = today.optJSONArray("goals");
            if (goals != null && prefs != null && prefs.optJSONArray("hidden") != null) {
                JSONArray hidden = prefs.optJSONArray("hidden");
                JSONArray kept = new JSONArray();
                for (int i = 0; i < goals.length(); i++) {
                    JSONObject g = goals.optJSONObject(i);
                    boolean hide = false;
                    for (int k = 0; g != null && k < hidden.length(); k++) if (hidden.optString(k).equals(g.optString("id"))) hide = true;
                    if (g != null && !hide) kept.put(g);
                }
                today.put("goals", kept);
            }
            Object feed = JSONObject.NULL;
            if (prefs == null || prefs.optBoolean("feed", true)) {
                try {
                    feed = loadFeed();
                } catch (Exception e) {
                    feed = null;
                }
            }
            sp.edit().putLong("lastSync", System.currentTimeMillis()).apply();
            JSONObject res = new JSONObject().put("done", done).put("errors", errors).put("today", today).put("reacted", reacted[0]);
            if (feed != null) res.put("feed", feed);
            if (prefs != null) res.put("prefs", prefs);
            return res;
        } catch (Api.RpcError e) {
            if (e.disconnected()) {
                logout();
                return new JSONObject().put("paired", false).put("done", ops.length()).put("reacted", reacts.length());
            }
            return new JSONObject().put("done", done).put("errors", errors).put("reacted", reacted[0]).put("offline", true).put("message", e.getMessage());
        } catch (Api.NetError e) {
            return offlinePrefs(new JSONObject().put("done", done).put("errors", errors).put("reacted", reacted[0]).put("offline", true).put("message", e.getMessage()));
        }
    }

    private JSONObject offlinePrefs(JSONObject res) throws JSONException {
        String p = sp.getString("prefs", null);
        if (p != null) res.put("prefs", new JSONObject(p));
        return res;
    }

    private JSONObject feed(JSONObject params) throws Exception {
        JSONArray reacts = params.optJSONArray("reacts");
        if (reacts == null) reacts = new JSONArray();
        if (token() == null) return new JSONObject().put("paired", false).put("reacted", reacts.length());
        int[] reacted = {0};
        try {
            sendReacts(reacts, reacted);
            return new JSONObject().put("reacted", reacted[0]).put("feed", loadFeed());
        } catch (Api.RpcError e) {
            if (e.disconnected()) {
                logout();
                return new JSONObject().put("paired", false).put("reacted", reacts.length());
            }
            return new JSONObject().put("reacted", reacted[0]).put("offline", true).put("message", e.getMessage());
        } catch (Api.NetError e) {
            return new JSONObject().put("reacted", reacted[0]).put("offline", true).put("message", e.getMessage());
        }
    }

    private JSONObject pairStart() throws Exception {
        JSONObject res = Api.obj(Api.rpc("watch_pair_start", new JSONObject().put("p_device", DEVICE_NAME)));
        sp.edit().putString("pending", res.optString("secret")).apply();
        return new JSONObject().put("code", res.optString("code")).put("expiresIn", res.optInt("expires_in"));
    }

    private JSONObject pairCheck() throws Exception {
        String secret = sp.getString("pending", null);
        if (secret == null) return new JSONObject().put("status", "expired");
        JSONObject res = Api.obj(Api.rpc("watch_pair_claim", new JSONObject().put("p_secret", secret)));
        String status = res.optString("status");
        if ("ok".equals(status)) {
            sp.edit().putString("token", secret).putString("name", res.optString("name", "")).remove("pending").putLong("lastSync", System.currentTimeMillis()).apply();
        } else if ("expired".equals(status)) {
            sp.edit().remove("pending").apply();
        }
        return new JSONObject().put("status", status).put("name", res.optString("name", ""));
    }

    void disconnect() {
        String t = token();
        logout();
        if (t == null) return;
        try {
            Api.rpc("watch_disconnect", new JSONObject().put("p_token", t));
        } catch (Exception ignored) {
        }
    }
}
