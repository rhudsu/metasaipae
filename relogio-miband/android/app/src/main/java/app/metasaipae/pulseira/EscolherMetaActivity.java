package app.metasaipae.pulseira;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Intent;
import android.os.Bundle;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

// Aparece ao colocar um widget de uma meta só (Uma meta, Cronômetro, Frequência): pergunta qual meta mostrar.
public final class EscolherMetaActivity extends Activity {
    private int widgetId;
    private AlertDialog dialog;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        setResult(RESULT_CANCELED, result());
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) finish();
    }

    private Intent result() {
        return new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (isFinishing()) return;
        Store store = new Store(this);
        if (store.token() == null) {
            show(builder("Conecte sua conta", "Os widgets precisam da sua conta do Metas. É só uma vez.")
                .setPositiveButton("Conectar", (d, w) -> startActivity(new Intent(this, ConectarActivity.class))));
        } else if (store.loaded()) {
            choose(store);
        } else {
            show(builder("Buscando suas metas…", null));
            new Thread(() -> {
                Sync.run(getApplicationContext(), true);
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (store.loaded()) choose(store);
                    else show(builder("Sem internet", "Não deu para buscar suas metas. Tente de novo quando a conexão voltar."));
                });
            }).start();
        }
    }

    @Override
    protected void onPause() {
        if (dialog != null) dialog.dismiss();
        super.onPause();
    }

    private AlertDialog.Builder builder(String title, String text) {
        return new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(title)
            .setMessage(text)
            .setOnCancelListener(d -> finish())
            .setNegativeButton("Cancelar", (d, w) -> finish());
    }

    private void show(AlertDialog.Builder b) {
        if (dialog != null) dialog.dismiss();
        dialog = b.show();
    }

    private void choose(Store store) {
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId);
        boolean timeOnly = info != null && info.provider.getClassName().equals(TempoWidget.class.getName());
        List<JSONObject> goals = new ArrayList<>();
        for (JSONObject g : store.goals()) if (!timeOnly || Goals.kind(g).equals("time")) goals.add(g);
        if (goals.isEmpty()) {
            show(builder("Nenhuma meta para mostrar", timeOnly ? "Este widget é para metas de tempo. Crie uma no Metas e tente de novo." : "Crie uma meta no Metas e tente de novo."));
            return;
        }
        String[] names = new String[goals.size()];
        for (int i = 0; i < names.length; i++) names[i] = goals.get(i).optString("title");
        show(builder("Qual meta mostrar?", null).setItems(names, (d, i) -> {
            store.setGoal(widgetId, goals.get(i).optString("id"));
            setResult(RESULT_OK, result());
            Widgets.updateAll(this);
            Sync.async(this, true, null);
            finish();
        }));
    }
}
