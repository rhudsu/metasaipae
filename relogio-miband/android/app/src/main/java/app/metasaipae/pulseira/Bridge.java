package app.metasaipae.pulseira;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import com.xiaomi.xms.wearable.Wearable;
import com.xiaomi.xms.wearable.auth.AuthApi;
import com.xiaomi.xms.wearable.auth.Permission;
import com.xiaomi.xms.wearable.message.MessageApi;
import com.xiaomi.xms.wearable.message.OnMessageReceivedListener;
import com.xiaomi.xms.wearable.node.Node;
import com.xiaomi.xms.wearable.node.NodeApi;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Ponte pulseira ⇄ internet. Acha a pulseira pelo Mi Fitness, pede permissão, escuta os pedidos e responde.
final class Bridge {
    interface Listener {
        void changed();
    }

    private static Bridge instance;

    static synchronized Bridge get(Context context) {
        if (instance == null) instance = new Bridge(context.getApplicationContext());
        return instance;
    }

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final List<Listener> listeners = new ArrayList<>();
    private final List<String> log = new ArrayList<>();
    final Handlers handlers;

    private NodeApi nodeApi;
    private AuthApi authApi;
    private MessageApi messageApi;
    private boolean running;
    private String nodeId;
    private String listeningTo;

    String state = "Procurando a pulseira…";
    String nodeName = "";
    boolean ready;

    private final Runnable retry = this::findNode;

    private Bridge(Context context) {
        this.context = context;
        this.handlers = new Handlers(context);
    }

    void addListener(Listener l) {
        listeners.add(l);
    }

    void removeListener(Listener l) {
        listeners.remove(l);
    }

    synchronized List<String> log() {
        return new ArrayList<>(log);
    }

    private synchronized void note(String line) {
        log.add(0, new SimpleDateFormat("HH:mm:ss", Locale.ROOT).format(new Date()) + "  " + line);
        while (log.size() > 40) log.remove(log.size() - 1);
        main.post(() -> {
            for (Listener l : new ArrayList<>(listeners)) l.changed();
        });
    }

    private void setState(String s, boolean ok) {
        state = s;
        ready = ok;
        note(s);
    }

    void start() {
        if (running) return;
        running = true;
        try {
            nodeApi = Wearable.getNodeApi(context);
            authApi = Wearable.getAuthApi(context);
            messageApi = Wearable.getMessageApi(context);
        } catch (Throwable t) {
            running = false;
            setState("Mi Fitness não encontrado neste celular", false);
            return;
        }
        findNode();
    }

    void restart() {
        stop();
        start();
    }

    void stop() {
        main.removeCallbacks(retry);
        if (listeningTo != null && messageApi != null) {
            try {
                messageApi.removeListener(listeningTo);
            } catch (Throwable ignored) {
            }
        }
        listeningTo = null;
        nodeId = null;
        running = false;
        ready = false;
        state = "Procurando a pulseira…";
    }

    private void later() {
        main.removeCallbacks(retry);
        if (!running) return;
        main.postDelayed(retry, 10000);
    }

    private void findNode() {
        if (!running) return;
        try {
            nodeApi.getConnectedNodes()
                .addOnSuccessListener(nodes -> {
                    if (!running) return;
                    if (nodes == null || nodes.isEmpty()) {
                        setState("Pulseira não conectada ao Mi Fitness", false);
                        later();
                        return;
                    }
                    Node node = nodes.get(0);
                    nodeId = node.id;
                    nodeName = node.name == null ? "" : node.name;
                    checkPermission();
                })
                .addOnFailureListener(e -> {
                    setState("Não deu para falar com o Mi Fitness: " + e.getMessage(), false);
                    later();
                });
        } catch (Throwable t) {
            setState("Erro ao procurar a pulseira: " + t.getMessage(), false);
            later();
        }
    }

    private void checkPermission() {
        final String id = nodeId;
        if (!running || id == null) return;
        authApi.checkPermission(id, Permission.DEVICE_MANAGER)
            .addOnSuccessListener(granted -> {
                if (Boolean.TRUE.equals(granted)) listen();
                else requestPermission();
            })
            .addOnFailureListener(e -> requestPermission());
    }

    private void requestPermission() {
        if (!running || nodeId == null) return;
        setState("Pedindo permissão ao Mi Fitness…", false);
        authApi.requestPermission(nodeId, Permission.DEVICE_MANAGER, Permission.NOTIFY)
            .addOnSuccessListener(perms -> listen())
            .addOnFailureListener(e -> {
                setState("Permissão negada no Mi Fitness: " + e.getMessage(), false);
                later();
            });
    }

    private final OnMessageReceivedListener onMessage = (from, payload) -> work.execute(() -> answer(from, payload));

    private void listen() {
        final String id = nodeId;
        if (!running || id == null) return;
        if (id.equals(listeningTo)) {
            setState("Conectado à " + label(), true);
            return;
        }
        if (listeningTo != null) {
            try {
                messageApi.removeListener(listeningTo);
            } catch (Throwable ignored) {
            }
        }
        listeningTo = id;
        messageApi.addListener(id, onMessage)
            .addOnSuccessListener(v -> setState("Conectado à " + label(), true))
            .addOnFailureListener(e -> {
                listeningTo = null;
                setState("Não deu para ouvir a pulseira: " + e.getMessage(), false);
                later();
            });
    }

    private String label() {
        return nodeName.isEmpty() ? "pulseira" : nodeName;
    }

    private void answer(String from, byte[] payload) {
        JSONObject req = Codec.request(payload);
        if (req == null) {
            note("Mensagem ilegível da pulseira");
            return;
        }
        String id = req.optString("id");
        String method = req.optString("method");
        JSONObject params = req.optJSONObject("params");
        List<byte[]> out;
        try {
            JSONObject data = handlers.handle(method, params == null ? new JSONObject() : params);
            out = Codec.reply(id, data, null, false);
            note(method + " ok");
        } catch (Api.NetError e) {
            out = Codec.reply(id, null, e.getMessage(), true);
            note(method + ": " + e.getMessage());
        } catch (Exception e) {
            out = Codec.reply(id, null, e.getMessage() == null ? "Erro" : e.getMessage(), false);
            note(method + ": " + e.getMessage());
        }
        String to = from != null ? from : nodeId;
        for (byte[] b : out) {
            messageApi.sendMessage(to, b).addOnFailureListener(e -> note("Envio para a pulseira falhou: " + e.getMessage()));
        }
        main.post(() -> {
            for (Listener l : new ArrayList<>(listeners)) l.changed();
        });
    }

    void openOnBand() {
        if (nodeId == null) {
            note("Pulseira não encontrada");
            return;
        }
        nodeApi.isWearAppInstalled(nodeId)
            .addOnSuccessListener(installed -> {
                if (!Boolean.TRUE.equals(installed)) {
                    note("O Metas ainda não está instalado na pulseira");
                    return;
                }
                nodeApi.launchWearApp(nodeId, "/pages/home")
                    .addOnSuccessListener(v -> note("Metas aberto na pulseira"))
                    .addOnFailureListener(e -> note("Não abriu na pulseira: " + e.getMessage()));
            })
            .addOnFailureListener(e -> note("Não deu para ver a pulseira: " + e.getMessage()));
    }

    void disconnectAccount() {
        work.execute(() -> {
            handlers.disconnect();
            note("Conta desconectada desta pulseira");
        });
    }
}
