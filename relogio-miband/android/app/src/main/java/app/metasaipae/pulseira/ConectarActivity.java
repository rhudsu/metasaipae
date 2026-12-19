package app.metasaipae.pulseira;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Liga os widgets à conta. O login do site fica no Chrome e o app não o vê, então os widgets se conectam
// como um relógio: mostram um código, que o site já abre preenchido em Configurações → Relógio.
public final class ConectarActivity extends Activity {
    private static final int BG = Color.parseColor("#111722");
    private static final int TEXT = Color.parseColor("#f8fafc");
    private static final int MUTED = Color.parseColor("#b4bfcc");

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private Store store;
    private TextView digits;
    private TextView hint;
    private Button open;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        store = new Store(this);
        build();
        if (store.token() != null) finish();
        else newCode();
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
        root.addView(text("No Metas, confira se o código é este e toque em Conectar.", 16, MUTED, 8));
        digits = text("", 44, TEXT, 28);
        digits.setTypeface(Typeface.DEFAULT_BOLD);
        root.addView(digits);
        hint = text("", 15, MUTED, 8);
        root.addView(hint);
        open = new Button(this);
        open.setAllCaps(false);
        open.setTextSize(16);
        open.setTextColor(Color.parseColor("#0f172a"));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#f97316"));
        bg.setCornerRadius(dp(24));
        open.setBackground(bg);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(48));
        p.topMargin = dp(28);
        root.addView(open, p);
        setContentView(root);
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
        digits.setText("");
        hint.setText("Gerando o código…");
        open.setVisibility(View.INVISIBLE);
        work.execute(() -> {
            try {
                String code = Sync.pairStart(store);
                ui(() -> {
                    digits.setText(code.length() == 6 ? code.substring(0, 3) + " " + code.substring(3) : code);
                    hint.setText("Se ele não aparecer preenchido, digite em Configurações → Relógio. Vale por 10 minutos.");
                    button("Abrir o Metas", () -> startActivity(Widgets.site(this, "/configuracoes?widget=" + code)));
                    main.postDelayed(this::check, 3000);
                });
            } catch (Exception e) {
                ui(() -> {
                    hint.setText(e.getMessage());
                    button("Tentar de novo", this::newCode);
                });
            }
        });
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
                    Toast.makeText(this, "Widgets conectados", Toast.LENGTH_SHORT).show();
                    Sync.async(this, true, null);
                    finish();
                } else if (status.equals("expired")) {
                    digits.setText("");
                    hint.setText("O código venceu.");
                    button("Gerar outro", this::newCode);
                } else {
                    main.postDelayed(this::check, 3000);
                }
            });
        });
    }
}
