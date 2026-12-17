package com.njconsultants.bms;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class HapticsTest {

    @Test
    public void everyFeelIsComplete() {
        for (Haptics.Feel f : Haptics.FEELS.values()) {
            assertTrue(f.pieces.length > 0);
            assertEquals(f.timings.length, f.strengths.length);
            for (int[] p : f.pieces) {
                assertTrue(p[1] > 0 && p[1] <= 100 && p[2] >= 0);
            }
        }
    }

    /** A misspelt name in the screens would simply do nothing: catch it here. */
    @Test
    public void screensOnlyAskForKnownFeels() throws Exception {
        String js = new String(Files.readAllBytes(new File("src/main/assets/app.js").toPath()), StandardCharsets.UTF_8);
        Matcher calls = Pattern.compile("buzz\\(([^;]*)\\)").matcher(js);
        int found = 0;
        while (calls.find()) {
            Matcher names = Pattern.compile("'([a-z]+)'").matcher(calls.group(1).replaceAll("=== '[a-z]+'", ""));  // not the compared values
            while (names.find()) {
                assertTrue(names.group(1), Haptics.FEELS.containsKey(names.group(1)));
                found++;
            }
        }
        assertTrue(found > 10);
    }
}
