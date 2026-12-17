# S7-1211C reads test data from LOGO! over Modbus TCP

Handover note for the NJ project. It explains how the PLC gets its test values and what changes when the real Modbus converter replaces the LOGO!.

## 1. Purpose
The building has a third-party Modbus converter that exposes energy-meter values. While developing, a **LOGO! 8** imitates that converter so the S7 code and the dashboard can be tested with known, changing values.

```
Test:   LOGO! 8 (Modbus TCP server) ──► S7-1211C DC/DC/DC (Modbus TCP client) ──► dashboard
Site:   Modbus converter (server)   ──► S7-1211C (client, same program)        ──► dashboard
```

## 2. Network

| Device | Role | IP | Port |
|---|---|---|---|
| LOGO! 8 | Modbus TCP **server** | 192.168.8.21 | 502 |
| S7-1211C | Modbus TCP **client** | 192.168.8.13 | n/a |

Subnet mask 255.255.255.0. Both devices are on the same switch. The 1211C has one Ethernet port.

## 3. LOGO! side (LOGO!Soft Comfort)
1. Tools / LOGO! settings: set the IP above, subnet mask 255.255.255.0.
2. Tick **Allow Modbus access**. Connection type: Modbus Server, port 502, "Accept all connection requests" while testing. On the real site, restrict it to the S7's IP.
3. Transfer the program and set the LOGO! to RUN.
4. The 16 analog flags AM1 to AM16 are the values read by the S7.

### Test-value generator
- A clock (pulse generator B017) feeds a 2-bit toggle counter (impulse relays B001, B002).
- The bits drive flags **M1 (= S1)** and **M2 (= S2)**.
- State steps every 5 s: S2S1 = 00, 01, 10, 11. Each of the 16 analog multiplexers outputs V1 to V4 depending on the state.
- All values are stored as integers x10 (Point = 1).

## 4. S7 side (TIA Portal)

### Data block `LOG_Data` (Optimized block access OFF)

| Name | Type | Notes |
|---|---|---|
| `Link` | `typeConn` | Connection description (UDT) |
| `Reg` | Array[0..15] of Int | Raw values read from the LOGO! |
| `Poll_Time` | Time | `T#5s` in simulation, `T#60s` on site |
| `Req` | Bool | Read request |

`Link.Conn` (TCON_IP_v4) start values: ID = 1, ConnectionType = 11 (TCP), ActiveEstablished = TRUE, RemoteAddress = 192.168.8.21, RemotePort = 502, LocalPort = 0, InterfaceId = hardware identifier of the PLC's PROFINET interface (TIA: device configuration, PROFINET interface, System constants).

### Data type `typeConn`
Reusable connection record: Name, Enable, Conn (TCON_IP_v4), Connected, Error, Status. Use the same type for the MQTT client later (give each connection a unique ID).

### MB_CLIENT call (instance DB `MB_CLIENT_DB`)

| Pin | Value |
|---|---|
| REQ | TRUE (current test; see open items) |
| DISCONNECT | FALSE |
| MB_MODE | 0 (read holding registers) |
| MB_DATA_ADDR | 40529 (holding register 529 = AM1) |
| MB_DATA_LEN | 16 |
| MB_DATA_PTR | `"LOG_Data".Reg` |
| CONNECT | `"LOG_Data".Link.Conn` |

Check: `Reg[0]` equals the LOGO!'s AM1 value, so the start address is correct (verified on this project).

## 5. Register map

Divide every value by 10 for the real unit. Frequency and power factor also use x10.

| Reg | AM | Meter | Reading | Unit after /10 |
|---|---|---|---|---|
| 0 | AM1 | CEB (and car charger in test) | Voltage | V |
| 1 | AM2 | CEB | Current | A |
| 2 | AM3 | CEB | Frequency | Hz |
| 3 | AM4 | CEB | Power factor | (ratio) |
| 4 | AM5 | Generator | Voltage | V |
| 5 | AM6 | Generator | Current | A |
| 6 | AM7 | Generator | Frequency | Hz |
| 7 | AM8 | Generator | Power factor | (ratio) |
| 8 | AM9 | AC | Voltage | V |
| 9 | AM10 | AC | Current | A |
| 10 | AM11 | AC | Frequency | Hz |
| 11 | AM12 | AC | Power factor | (ratio) |
| 12 | AM13 | Solar | Voltage | V |
| 13 | AM14 | Solar | Current | A |
| 14 | AM15 | Solar | Frequency | Hz |
| 15 | AM16 | Solar | Power factor | (ratio) |

Voltages around 400 V are line-to-line values of the three-phase supplies.

## 6. Test values (x10)

| AM | Reading | V1 (00) | V2 (01) | V3 (10) | V4 (11) |
|---|---|---|---|---|---|
| AM1 | CEB voltage | 4203 | 4150 | 3850 | 4220 |
| AM2 | CEB current | 201 | 285 | 240 | 95 |
| AM3 | CEB frequency | 501 | 499 | 497 | 500 |
| AM4 | CEB PF | 9 | 8 | 8 | 10 |
| AM5 | Gen voltage | 3979 | 3985 | 3990 | 3970 |
| AM6 | Gen current | 5 | 8 | 6 | 4 |
| AM7 | Gen frequency | 525 | 520 | 523 | 522 |
| AM8 | Gen PF | 7 | 8 | 7 | 7 |
| AM9 | AC voltage | 4191 | 4140 | 3845 | 4215 |
| AM10 | AC current | 60 | 95 | 80 | 30 |
| AM11 | AC frequency | 501 | 499 | 497 | 500 |
| AM12 | AC PF | 10 | 9 | 9 | 10 |
| AM13 | Solar voltage | 4186 | 4160 | 3855 | 4210 |
| AM14 | Solar current | 106 | 140 | 25 | 8 |
| AM15 | Solar frequency | 501 | 499 | 497 | 500 |
| AM16 | Solar PF | 10 | 10 | 10 | 9 |

## 7. Polling
- Simulation: every 5 s (matches the LOGO! state step).
- Site: every 60 s. Change only `LOG_Data.Poll_Time`.
- Planned logic: free-running TON (`IN` through a normally closed contact of its own `Q`, `PT = Poll_Time`); its `Q` sets `Req`; `DONE` or `ERROR` resets `Req`.

## 8. Moving to the real converter
Only data changes, not the program structure:
1. Replace IP and port in `LOG_Data.Link.Conn`.
2. Use the converter's **register map** for start address, length, data type and scaling. Real energy meters often use 32-bit floats across 2 registers (check word order); integer x10 is only the LOGO! test format.
3. Check the Modbus unit ID if the converter is a gateway to RS485 meters.
4. Set `Poll_Time` to the agreed interval (60 s).
5. Read only (function codes 03/04). Never write to the meters.

## 9. Troubleshooting

| Symptom | Check |
|---|---|
| MB_CLIENT ERROR, no connection | IPs in the same subnet, ping 192.168.8.21, LOGO! in RUN, Modbus access ticked, InterfaceId correct, unique connection ID |
| DONE but all zeros | MB_DATA_ADDR wrong (try +/-1), LOGO! program not running |
| Values shifted by one register | MB_DATA_ADDR off by one |
| One value stuck in a different state | Check S1/S2 wiring on that LOGO! block |

## 10. Open items
- `Req` is still hard-wired TRUE; the poll timer logic is not built yet.
- `Link.Connected`, `Link.Error` and `Link.Status` are not yet filled from MB_CLIENT outputs.
- LOGO! blocks B004, B006, B008, B012 and B016 (AM2, AM6, AM8, AM10, AM14) showed state 01 while the others showed state 11, which points to M2 not wired to S2 on those blocks. Verify and fix.
- MQTT client not yet implemented. It should reuse `typeConn` with its own connection ID.
