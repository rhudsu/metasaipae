package app.metasaipae.pulseira;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsIntent;

import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Liga os widgets à conta. O login do site fica no Chrome e o app não o vê, então os widgets se conectam
// como um relógio. O código vai no endereço e a pessoa só confirma no site (/conectar), que volta para cá.
// Ele também aparece na tela, com botão de copiar, para o caso de a página não abrir.
public final class ConectarActivity extends Activity {
    private static final int BG = Color.parseColor("#111722");
    private static final int TEXT = Color.parseColor("#f8fafc");
    private static final int MUTED = Color.parseColor("#b4bfcc");

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable check = this::check;
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private Store store;
    private TextView digits;
    private TextView hint;
    private Button open;
    private Button copy;
    private boolean visible;
    private boolean waiting;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        store = new Store(this);
        build();
        if (store.token() != null) done();
        else newCode();
    }

    // Só pergunta ao servidor com a tela na frente: terminar por baixo do Chrome deixaria a aba dele aberta.
    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        schedule(0);
    }

    @Override
    protected void onPause() {
        visible = false;
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        work.shutdown();
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private TextView text(String s, int sp, int color, int top) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setPadding(0, dp(top), 0, 0);
        return t;
    }

    private void build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setPadding(dp(24), dp(24), dp(24), dp(24));
        root.setBackgroundColor(BG);
        TextView title = text("Conectar os widgets", 28, TEXT, 0);
        title.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        root.addView(title);
        root.addView(text("Confirme no site do Metas que os widgets podem usar a sua conta.", 16, MUTED, 8));
        digits = text("", 44, TEXT, 28);
        digits.setTypeface(Typeface.DEFAULT_BOLD);
        root.addView(digits);
        hint = text("", 15, MUTED, 8);
        root.addView(hint);
        open = pill(root, "#f97316", "#0f172a", 28);
        copy = pill(root, "#232c3d", "#f8fafc", 12);
        copy.setText("Copiar código");
        setContentView(root);
    }

    private Button pill(LinearLayout root, String color, String textColor, int top) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(Color.parseColor(textColor));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(color));
        bg.setCornerRadius(dp(24));
        b.setBackground(bg);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(48));
        p.topMargin = dp(top);
        root.addView(b, p);
        return b;
    }

    // Aba do Chrome em cima desta tela, no mesmo navegador da casca: é lá que está o login.
    private void confirmOnSite(String code) {
        CustomTabsIntent tab = new CustomTabsIntent.Builder().setShowTitle(true).build();
        tab.intent.setPackage(TwaProviderPicker.pickProvider(getPackageManager()).provider);
        try {
            tab.launchUrl(this, Uri.parse(Widgets.SITE + "/conectar?codigo=" + code));
        } catch (ActivityNotFoundException e) {
            hint.setText("Nenhum navegador encontrado neste celular.");
        }
    }

    private void copyCode(String code) {
        ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Código do Metas", code));
        Toast.makeText(this, "Código copiado", Toast.LENGTH_SHORT).show();
    }

    private void done() {
        Toast.makeText(this, "Widgets conectados", Toast.LENGTH_SHORT).show();
        Sync.async(this, true, null);
        finish();
    }

    private void button(String label, Runnable click) {
        open.setText(label);
        open.setOnClickListener(v -> click.run());
        open.setVisibility(View.VISIBLE);
    }

    private void ui(Runnable r) {
        main.post(() -> {
            if (!isFinishing() && !isDestroyed()) r.run();
        });
    }

    private void newCode() {
        waiting = false;
        copy.setVisibility(View.GONE);
        digits.setText("");
        hint.setText("Gerando o código…");
        open.setVisibility(View.INVISIBLE);
        work.execute(() -> {
            try {
                String code = Sync.pairStart(store);
                ui(() -> {
                    digits.setText(code.length() == 6 ? code.substring(0, 3) + " " + code.substring(3) : code);
                    hint.setText("Se a página de confirmação não abrir, copie o código e cole em Configurações → Relógio. Ele vale por 10 minutos.");
                    button("Confirmar no Metas", () -> confirmOnSite(code));
                    copy.setOnClickListener(v -> copyCode(code));
                    copy.setVisibility(View.VISIBLE);
                    waiting = true;
                    if (visible) confirmOnSite(code);
                });
            } catch (Exception e) {
                ui(() -> {
                    hint.setText(e.getMessage());
                    button("Tentar de novo", this::newCode);
                });
            }
        });
    }

    private void schedule(long ms) {
        main.removeCallbacks(check);
        if (waiting && visible) main.postDelayed(check, ms);
    }

    private void check() {
        work.execute(() -> {
            String found;
            try {
                found = Sync.pairCheck(store);
            } catch (Exception e) {
                found = "waiting";
            }
            String status = found;
            ui(() -> {
                if (status.equals("ok")) {
                    if (visible) done();
                } else if (status.equals("expired")) {
                    waiting = false;
                    copy.setVisibility(View.GONE);
                    digits.setText("");
                    hint.setText("O código venceu.");
                    button("Gerar outro", this::newCode);
                } else {
                    schedule(3000);
                }
            });
        });
    }
}
