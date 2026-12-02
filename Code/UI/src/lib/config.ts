/**
 * SIMULATION: the one switch between the design / simulation build and the final UI.
 *
 *   true   Sample data and simulated PLC feedback, and the on-screen labels that say so
 *          ("Sample values · Not live", "Test · …" chips, the simulate-the-PLC buttons, "Design preview" in the footer).
 *   false  Final look. Every one of those labels and test controls is hidden.
 *
 * Before going live: connect the data hooks to the backend (see docs/INTEGRATION-GUIDE.md), then set this to false.
 * Places that still use sample or simulated sources are marked with `SIMULATION` or "SAMPLE" / "TEST SIMULATION" comments:
 *   lib/mock.ts, lib/mockHistory.ts, lib/alarmStore.ts, lib/useFeedback.ts, components/lights/LightsView.tsx.
 */
export const SIMULATION = true;
