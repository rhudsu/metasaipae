package app.metasaipae.pulseira;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

// Chamadas às funções watch_* do Supabase (as mesmas do Bip 6), com a chave pública do app.
final class Api {
    static final String SUPABASE_URL = "https://wfzxuwsvzcrmsaqokbix.supabase.co";
    static final String SUPABASE_KEY = "sb_publishable_mp_8iWa9tXrRGVg42jq-Rw_JO1pKtUT";

    static class NetError extends Exception {
        NetError(String message) {
            super(message);
        }
    }

    static class RpcError extends Exception {
        final String code;

        RpcError(String message, String code) {
            super(message);
            this.code = code;
        }

        boolean disconnected() {
            return "28000".equals(code) || String.valueOf(getMessage()).contains("relogio_desconectado");
        }
    }

    private Api() {}

    static Object rpc(String fn, JSONObject args) throws NetError, RpcError {
        HttpURLConnection c = null;
        int status;
        String body;
        try {
            c = (HttpURLConnection) new URL(SUPABASE_URL + "/rest/v1/rpc/" + fn).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setDoOutput(true);
            c.setRequestProperty("apikey", SUPABASE_KEY);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = c.getOutputStream()) {
                out.write((args == null ? "{}" : args.toString()).getBytes(StandardCharsets.UTF_8));
            }
            status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            body = read(in);
        } catch (Exception e) {
            throw new NetError("Sem internet no celular");
        } finally {
            if (c != null) c.disconnect();
        }
        if (status >= 500 || status == 0) throw new NetError("Servidor fora do ar");
        Object parsed = parse(body);
        if (status >= 400) {
            JSONObject o = parsed instanceof JSONObject ? (JSONObject) parsed : new JSONObject();
            throw new RpcError(o.optString("message", "Erro " + status), o.optString("code", null));
        }
        return parsed;
    }

    static Object parse(String body) {
        if (body == null || body.trim().isEmpty()) return null;
        try {
            return new JSONTokener(body).nextValue();
        } catch (Exception e) {
            return null;
        }
    }

    static JSONObject obj(Object o) {
        return o instanceof JSONObject ? (JSONObject) o : new JSONObject();
    }

    static JSONArray arr(Object o) {
        return o instanceof JSONArray ? (JSONArray) o : new JSONArray();
    }

    private static String read(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) buf.write(b, 0, n);
        in.close();
        return buf.toString("UTF-8");
    }
}
