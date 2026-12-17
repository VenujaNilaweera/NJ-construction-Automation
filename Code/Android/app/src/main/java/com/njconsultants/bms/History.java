package com.njconsultants.bms;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;

/**
 * The phone's own database (SQLite, part of Android): one row of readings every 30 seconds while the app or the
 * background alerts are on. The user chooses how much space it may use; past that, the oldest rows go first.
 */
final class History extends SQLiteOpenHelper {
    /** What is kept, in this order. A value that is unknown (a lost meter) is stored as empty. */
    static final String[] KEYS = {"ceb", "gen", "ac", "solar", "car", "tank", "water"};
    static final int DEFAULT_LIMIT_MB = 25;
    private static final String NAME = "history.db";
    private static final int CHECK_EVERY = 100;  // rows between two looks at the size

    private final File file;
    private int added;

    History(Context context) {
        super(context, NAME, null, 1);
        file = context.getDatabasePath(NAME);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        StringBuilder columns = new StringBuilder("t INTEGER PRIMARY KEY");
        for (String key : KEYS) {
            columns.append(", ").append(key).append(" REAL");
        }
        db.execSQL("CREATE TABLE readings (" + columns + ")");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        // only one version so far
    }

    /** values in the order of KEYS; null = not known. */
    synchronized void add(long time, Double[] values, int limitMb) {
        ContentValues row = new ContentValues();
        row.put("t", time);
        for (int i = 0; i < KEYS.length; i++) {
            row.put(KEYS[i], values[i]);
        }
        getWritableDatabase().insertWithOnConflict("readings", null, row, SQLiteDatabase.CONFLICT_REPLACE);
        if (added++ % CHECK_EVERY == 0) {
            keepBelow(limitMb);
        }
    }

    /** Delete the oldest tenth until the file fits, then give the space back to the phone. */
    synchronized void keepBelow(int limitMb) {
        SQLiteDatabase db = getWritableDatabase();
        boolean deleted = false;
        while (file.length() > limitMb * 1024L * 1024L && count() > 100) {
            db.execSQL("DELETE FROM readings WHERE t IN (SELECT t FROM readings ORDER BY t LIMIT " + Math.max(1, count() / 10) + ")");
            db.execSQL("VACUUM");
            deleted = true;
        }
        if (deleted) {
            db.execSQL("VACUUM");
        }
    }

    synchronized void clear() {
        getWritableDatabase().execSQL("DELETE FROM readings");
        getWritableDatabase().execSQL("VACUUM");
    }

    private long number(String sql) {
        try (Cursor c = getReadableDatabase().rawQuery(sql, null)) {
            return c.moveToFirst() && !c.isNull(0) ? c.getLong(0) : 0;
        }
    }

    private long count() {
        return number("SELECT COUNT(*) FROM readings");
    }

    synchronized JSONObject info(int limitMb) throws JSONException {
        return new JSONObject().put("bytes", file.length()).put("rows", count())
                .put("oldest", number("SELECT MIN(t) FROM readings")).put("limitMb", limitMb);
    }

    /**
     * One value over the last `hours`, averaged into at most `buckets` equal steps (the water counter: its highest).
     * Returns {from, step, points: [[time, value], ...]}; a step with nothing recorded is left out.
     */
    synchronized JSONObject series(String key, int hours, int buckets) throws JSONException {
        boolean known = false;
        for (String k : KEYS) {
            known |= k.equals(key);  // the name goes into the SQL, so only the names above are allowed
        }
        JSONArray points = new JSONArray();
        long now = System.currentTimeMillis();
        long from = now - hours * 3600_000L;
        long step = Math.max(30_000L, (now - from) / buckets);
        if (known) {
            String pick = key.equals("water") ? "MAX" : "AVG";
            try (Cursor c = getReadableDatabase().rawQuery(
                    "SELECT (t - " + from + ") / " + step + " AS b, " + pick + "(" + key + ") FROM readings "
                            + "WHERE t >= " + from + " AND " + key + " IS NOT NULL GROUP BY b ORDER BY b", null)) {
                while (c.moveToNext()) {
                    points.put(new JSONArray().put(from + c.getLong(0) * step + step / 2).put(Math.round(c.getDouble(1) * 100) / 100.0));
                }
            }
        }
        return new JSONObject().put("from", from).put("step", step).put("points", points);
    }
}
