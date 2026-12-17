package com.njconsultants.bms;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** The low-level alarms work like the PC's: same minimum, same small gap before they clear. */
public class WaterAlarmTest {
    @Test
    public void lowBelowTheMinimumAndClearsALittleAboveIt() {
        assertTrue(PlantModel.isLow(0.29, 0.3, 1.2, false));
        assertFalse(PlantModel.isLow(0.30, 0.3, 1.2, false));
        assertTrue(PlantModel.isLow(0.31, 0.3, 1.2, true));   // still low: inside the gap
        assertFalse(PlantModel.isLow(0.33, 0.3, 1.2, true));  // 0.3 + 2 % of 1.2 m = 0.324
    }

    @Test
    public void aMinimumOfZeroSwitchesTheAlarmOff() {
        assertFalse(PlantModel.isLow(0.0, 0, 1.2, false));
        assertFalse(PlantModel.isLow(0.0, 0, 1.2, true));
    }

    @Test
    public void levelsUseTheSameScaleAsThePc() {
        // 875 is full for both: 437.5 is half of the 1.2 m tank and half of the sump
        double half = 437.5 / PlantModel.FULL_RAW;
        assertEquals(0.5, half, 1e-9);
        assertEquals(0.6, Math.min(Math.max(half, 0), 1) * PlantModel.TANK_HEIGHT_M, 1e-9);
    }
}
