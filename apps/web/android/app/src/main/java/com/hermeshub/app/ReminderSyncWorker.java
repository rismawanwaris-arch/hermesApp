package com.hermeshub.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.Instant;

public class ReminderSyncWorker extends Worker {
    private static final String CHANNEL_ID = "hermes_reminders";

    public ReminderSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            SharedPreferences prefs = getApplicationContext()
                .getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
            String serverUrl = prefs.getString("hermes_server_url", null);
            String accessToken = prefs.getString("hermes_access_token", null);

            if (serverUrl == null || serverUrl.isEmpty() || accessToken == null || accessToken.isEmpty()) {
                return Result.success();
            }

            String baseUrl = serverUrl.replaceAll("/+$", "");
            URL url = new URL(baseUrl + "/api/reminders?status=active");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Authorization", "Bearer " + accessToken);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);

            int code = conn.getResponseCode();
            if (code != 200) {
                conn.disconnect();
                return Result.retry();
            }

            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
            }
            conn.disconnect();

            JSONArray arr = new JSONArray(sb.toString());
            long nowMs = System.currentTimeMillis();
            ensureChannel();
            NotificationManager nm = (NotificationManager) getApplicationContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);

            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                String remindAt = item.optString("remindAt", "");
                if (remindAt.isEmpty()) continue;

                long targetMs = Instant.parse(remindAt).toEpochMilli();
                if (targetMs <= nowMs && targetMs >= nowMs - 20 * 60 * 1000L) {
                    int notifId = item.optInt("notificationId", 1000 + i);
                    String title = item.optString("title", "Pengingat Hermes Hub");
                    String notes = item.optString("notes", "Waktunya menindaklanjuti pengingat Anda.");

                    NotificationCompat.Builder builder = new NotificationCompat.Builder(getApplicationContext(), CHANNEL_ID)
                        .setSmallIcon(android.R.drawable.ic_popup_reminder)
                        .setContentTitle(title)
                        .setContentText(notes)
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setAutoCancel(true);

                    if (nm != null) {
                        nm.notify(notifId, builder.build());
                    }
                }
            }

            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getApplicationContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "Pengingat Hermes Hub",
                    NotificationManager.IMPORTANCE_HIGH
                );
                nm.createNotificationChannel(ch);
            }
        }
    }
}
