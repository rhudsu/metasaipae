package app.metasaipae.pulseira;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;

import java.util.List;

// Toques nos widgets: metas://widget/<ação>/<meta ou post>/<emoji>.
public final class WidgetReceiver extends BroadcastReceiver {
    static Intent intent(Context context, String... path) {
        Uri.Builder uri = new Uri.Builder().scheme("metas").authority("widget");
        for (String p : path) uri.appendPath(p);
        return new Intent(context, WidgetReceiver.class).setData(uri.build());
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent.getData() == null) return;
        List<String> path = intent.getData().getPathSegments();
        Store store = new Store(context);
        String note = null;
        if (path.size() > 1 && path.get(0).equals("tap")) note = store.tap(path.get(1));
        else if (path.size() > 1 && path.get(0).equals("discard")) store.discard(path.get(1));
        else if (path.size() > 2 && path.get(0).equals("react")) store.react(path.get(1), path.get(2));
        if (note != null) Toast.makeText(context, note, Toast.LENGTH_SHORT).show();
        Widgets.updateAll(context);
        Sync.async(context, true, goAsync());
    }
}
