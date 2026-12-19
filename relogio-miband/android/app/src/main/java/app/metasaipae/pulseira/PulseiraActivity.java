package app.metasaipae.pulseira;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.format.DateUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

// Tela da pulseira no celular (a casca do site é o LauncherActivity do manifesto): liga a ponte e mostra se a pulseira está ligada, a conta e o que passou pela ponte.
public final class PulseiraActivity extends Activity implements Bridge.Listener {
    private static final int BG = Color.parseColor("#111722");
    private static final int SURFACE = Color.parseColor("#1a2130");
    private static final int TEXT = Color.parseColor("#f8fafc");
    private static final int MUTED = Color.parseColor("#b4bfcc");
    private static final int PRIMARY = Color.parseColor("#f97316");
    private static final int OK = Color.parseColor("#22c55e");
    private static final int BAD = Color.parseColor("#f87171");

    private Bridge bridge;
    private TextView state;
    private TextView account;
    private TextView log;
    private Button disconnect;
    private Button toggle;
    private LinearLayout details;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        bridge = Bridge.get(this);
        BridgeService.start(this);
        build();
    }

    @Override
    protected void onResume() {
        super.onResume();
        bridge.addListener(this);
        if (bridge.handlers.enabled()) bridge.start();
        changed();
    }

    @Override
    protected void onPause() {
        bridge.removeListener(this);
        super.onPause();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        return t;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(SURFACE);
        bg.setCornerRadius(dp(16));
        c.setBackground(bg);
        return c;
    }

    private Button button(String label, boolean primary, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(primary ? Color.parseColor("#0f172a") : TEXT);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(primary ? PRIMARY : SURFACE);
        bg.setCornerRadius(dp(22));
        b.setBackground(bg);
        b.setOnClickListener(click);
        b.setMinHeight(dp(48));
        return b;
    }

    private LinearLayout.LayoutParams gap(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        return p;
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    private void build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(28), dp(20), dp(28));
        root.setBackgroundColor(BG);

        root.addView(text("Metas na pulseira", 30, TEXT, true));
        root.addView(text("Versão " + version() + " · use na pulseira o .rpk com o mesmo número", 13, MUTED, false), gap(2));
        root.addView(text("Para quem usa a Xiaomi Smart Band 10. Ligada, o app fica em segundo plano, com uma notificação fixa, levando as metas da pulseira para a sua conta.", 15, MUTED, false), gap(6));

        toggle = button("Ligar a pulseira", true, v -> setEnabled(!bridge.handlers.enabled()));
        root.addView(toggle, gap(20));

        details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        root.addView(details, gap(0));

        LinearLayout band = card();
        band.addView(text("Pulseira", 13, MUTED, false));
        state = text("", 18, TEXT, true);
        band.addView(state, gap(4));
        details.addView(band, gap(20));

        LinearLayout acc = card();
        acc.addView(text("Conta do Metas com Amigos", 13, MUTED, false));
        account = text("", 16, TEXT, false);
        acc.addView(account, gap(4));
        details.addView(acc, gap(12));

        details.addView(button("Abrir o Metas na pulseira", true, v -> bridge.openOnBand()), gap(20));
        details.addView(button("Procurar a pulseira de novo", false, v -> bridge.restart()), gap(10));
        details.addView(button("Não deixar o sistema fechar este app", false, v -> startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))), gap(10));
        disconnect = button("Desconectar a conta desta pulseira", false, v -> confirmDisconnect());
        disconnect.setTextColor(BAD);
        details.addView(disconnect, gap(10));

        details.addView(text("O que aconteceu", 13, MUTED, false), gap(24));
        log = text("", 13, MUTED, false);
        log.setTypeface(Typeface.MONOSPACE);
        details.addView(log, gap(6));

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);
        scroll.addView(root);
        setContentView(scroll);
    }

    private void setEnabled(boolean on) {
        bridge.handlers.setEnabled(on);
        if (on) {
            // Sem a permissão a ponte funciona, só não mostra a notificação fixa.
            if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
            BridgeService.start(this);
            bridge.start();
        } else {
            BridgeService.stop(this);
        }
        changed();
    }

    private void confirmDisconnect() {
        new AlertDialog.Builder(this)
            .setTitle("Desconectar a conta?")
            .setMessage("A pulseira para de mostrar suas metas até você conectar de novo com um código.")
            .setPositiveButton("Desconectar", (d, w) -> bridge.disconnectAccount())
            .setNegativeButton("Cancelar", null)
            .show();
    }

    @Override
    public void changed() {
        boolean on = bridge.handlers.enabled();
        details.setVisibility(on ? View.VISIBLE : View.GONE);
        toggle.setText(on ? "Desligar a pulseira" : "Ligar a pulseira");
        if (!on) return;
        state.setText(bridge.state);
        state.setTextColor(bridge.ready ? OK : PRIMARY);
        Handlers h = bridge.handlers;
        if (h.token() == null) {
            account.setText("Ainda não conectada. Na pulseira, abra o Metas e toque em Conectar. Depois digite o código no app em Configurações → Relógio.");
            disconnect.setVisibility(View.GONE);
        } else {
            long last = h.lastSync();
            String when = last == 0 ? "" : "\nÚltima sincronização " + DateUtils.getRelativeTimeSpanString(last, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS);
            account.setText((h.name().isEmpty() ? "Conectada" : h.name()) + when);
            disconnect.setVisibility(View.VISIBLE);
        }
        StringBuilder sb = new StringBuilder();
        for (String line : bridge.log()) sb.append(line).append('\n');
        log.setText(sb.length() == 0 ? "Nada ainda" : sb.toString());
        log.setGravity(Gravity.START);
    }
}
