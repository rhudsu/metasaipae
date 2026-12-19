package app.metasaipae.pulseira;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

// O Android chama onUpdate ao colocar o widget, ao ligar o celular e a cada 30 minutos.
abstract class BaseWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) Widgets.update(context, getClass(), id);
        Sync.async(context, false, goAsync());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        Widgets.update(context, getClass(), id);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        Store store = new Store(context);
        for (int id : ids) store.forget(id);
    }
}
