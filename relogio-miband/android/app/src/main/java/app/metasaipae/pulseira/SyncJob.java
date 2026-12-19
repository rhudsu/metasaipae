package app.metasaipae.pulseira;

import android.app.job.JobParameters;
import android.app.job.JobService;

// Roda quando a internet volta, para enviar o que ficou na fila dos widgets.
public final class SyncJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> jobFinished(params, !Sync.run(getApplicationContext(), true))).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
