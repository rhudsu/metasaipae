package app.metasaipae.pulseira;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

// Formato das mensagens com a pulseira (o lado da pulseira está em band/src/common/link.js).
// Chega: {"frame":"{\"id\":..,\"method\":..,\"params\":..}"} ou o próprio JSON do pedido.
// Sai: {"id","ok","data"} ou {"id","error","offline"}; acima de CHUNK caracteres, em partes {"id","part","total","chunk"}.
final class Codec {
    static final int CHUNK = 700;

    private Codec() {}

    static JSONObject request(byte[] payload) {
        try {
            JSONObject o = new JSONObject(new String(payload, StandardCharsets.UTF_8).trim());
            if (o.has("frame")) {
                Object f = o.get("frame");
                o = f instanceof JSONObject ? (JSONObject) f : new JSONObject(String.valueOf(f));
            }
            if (o.has("data") && !o.has("method")) {
                Object d = o.get("data");
                o = d instanceof JSONObject ? (JSONObject) d : new JSONObject(String.valueOf(d));
                if (o.has("frame")) o = new JSONObject(o.getString("frame"));
            }
            return o.has("method") ? o : null;
        } catch (Exception e) {
            return null;
        }
    }

    static List<byte[]> reply(String id, JSONObject data, String error, boolean offline) {
        String whole;
        try {
            JSONObject o = new JSONObject().put("id", id);
            if (error != null) o.put("error", error).put("offline", offline);
            else o.put("ok", true).put("data", data == null ? new JSONObject() : data);
            whole = o.toString();
        } catch (Exception e) {
            whole = "{\"id\":\"" + id + "\",\"error\":\"Erro\"}";
        }
        List<byte[]> out = new ArrayList<>();
        if (whole.length() <= CHUNK) {
            out.add(whole.getBytes(StandardCharsets.UTF_8));
            return out;
        }
        List<String> parts = new ArrayList<>();
        int start = 0;
        while (start < whole.length()) {
            int end = Math.min(whole.length(), start + CHUNK);
            if (end < whole.length() && Character.isHighSurrogate(whole.charAt(end - 1))) end--;
            parts.add(whole.substring(start, end));
            start = end;
        }
        for (int i = 0; i < parts.size(); i++) {
            try {
                out.add(new JSONObject().put("id", id).put("part", i).put("total", parts.size()).put("chunk", parts.get(i)).toString().getBytes(StandardCharsets.UTF_8));
            } catch (Exception ignored) {
            }
        }
        return out;
    }
}
