# PLC → AWS publish blocks (S7-1200, TIA Portal V20)

The message sent to AWS is the same as before, with one new value, `mb`. The app needs no change.

| Block | Job |
|---|---|
| `typeAllDataPoints` (PLC data type) | The list of everything that goes to AWS |
| `AllDataPoints` (global DB) | The one place that holds it. Watch this block online to see what is sent |
| `AwsCollect` (FC, SCL) | The only block that reads plant tags |
| `JsonAppend` (FC, SCL) | Adds one `"key":number` to the text |
| `Publish` (your existing FB) | Connection, when to send, build the message |

**Save a copy of the project before you start.**

---

## 1. PLC data type `typeAllDataPoints`

PLC data types → Add new data type.

| Name | Type | Comment | JSON key |
|---|---|---|---|
| WaterTotalL | DInt | Water meter total today, litres | wc |
| TankRaw | DInt | Overhead tank level, raw | tk |
| SumpRaw | DInt | Water sump level, raw | sp |
| MeterReg | Array[0..15] of Int | CEB, Generator, AC, Solar: V, A, Hz, PF (x10) | m |
| PumpRunning | Bool | Feedback | pr |
| ValveOpen | Bool | Output | vo |
| IndoorOn | Bool | Output | li |
| OutdoorOn | Bool | Output | lo |
| PumpTrip | Bool | Trip alarm | a_pump |
| PumpCmd | Bool | Command | pc |
| ValveCmd | Bool | Command | vc |
| IndoorCmd | Bool | Command | ci |
| OutdoorCmd | Bool | Command | co |
| MeterLink | USInt | 15 = meters answering, 0 = lost | mb |

## 2. Data block `AllDataPoints`

Add new block → Data block → Global DB. Add one variable: `Data` of type `typeAllDataPoints`.

## 3. `JsonAppend` (FC, SCL, return type Void)

Interface:

| Section | Name | Type |
|---|---|---|
| Input | key | String |
| Input | value | DInt |
| InOut | json | String |
| Temp | text | String |

```scl
// Adds one value to the JSON text:   <key><value>      example:  ,"tk":393
#text := DINT_TO_STRING(#value);

// DINT_TO_STRING can add spaces or '+', which JSON does not allow
WHILE (LEN(#text) > 1) AND ((#text[1] = ' ') OR (#text[1] = '+')) DO
    #text := DELETE(IN := #text, L := 1, P := 1);
END_WHILE;

#json := CONCAT(IN1 := #json, IN2 := #key);
#json := CONCAT(IN1 := #json, IN2 := #text);
```

## 4. `AwsCollect` (FC, SCL, return type Void)

Interface: Temp `i` of type Int.

```scl
// Copies the plant values into AllDataPoints. Change a tag here and nowhere else.
"AllDataPoints".Data.WaterTotalL := "WaterTotalL";
"AllDataPoints".Data.TankRaw     := "Tankval";
"AllDataPoints".Data.SumpRaw     := "Slumpval";
FOR #i := 0 TO 15 DO
    "AllDataPoints".Data.MeterReg[#i] := "LOG_Data".Reg[#i];
END_FOR;

"AllDataPoints".Data.PumpRunning := "PumpFeedback";
"AllDataPoints".Data.ValveOpen   := "ValveOUT";
"AllDataPoints".Data.IndoorOn    := "IndoorlightOut";
"AllDataPoints".Data.OutdoorOn   := "OutdoorLightOut";
"AllDataPoints".Data.PumpTrip    := "PumpTripAlarm";

"AllDataPoints".Data.PumpCmd     := "PumpTrigger";
"AllDataPoints".Data.ValveCmd    := "ValveTrigger";
"AllDataPoints".Data.IndoorCmd   := "IndoorlightTigger";
"AllDataPoints".Data.OutdoorCmd  := "OutdoorlightTrigger";

"AllDataPoints".Data.MeterLink   := "LOG_Data".mb;
```

If you have not added `mb` to `LOG_Data` yet, write `"AllDataPoints".Data.MeterLink := 15;` for now.

## 5. `Publish` FB

Interface changes:

- **Add** Static `Sent` of type `typeAllDataPoints` (what AWS last got).
- **Add** Temp `Changed` (Bool).
- **Remove after it compiles:** all the `Last...` variables, `number`, `NumberText`.
- Everything else stays, so the calls and the `LMQTT_Client` wiring do not change.

Replace the whole code with:

```scl
(* PLC -> AWS IoT device shadow, thing NJ-S7-1200.
   Sends AllDataPoints at once when a state or command changes, otherwise every #PublishInterval,
   and subscribes to the delta topic so AWS can pass commands to the PLC.
   MQTT status: 7000..7003 = not connected yet, 7004 = connected and free, 8000.. = error. *)

REGION Collect
    "AwsCollect"();
END_REGION

REGION Connection lost
    // After a reconnect: subscribe again and send at once
    #statusNumber := WORD_TO_UINT(#MqttStatus);
    IF ((#statusNumber >= 28672) AND (#statusNumber <= 28675)) OR (#statusNumber >= 32768) THEN
        #Subscribed := FALSE;
        #PublishDue := TRUE;
    END_IF;
END_REGION

REGION When to send
    #Changed := ("AllDataPoints".Data.PumpRunning XOR #Sent.PumpRunning)
        OR ("AllDataPoints".Data.ValveOpen XOR #Sent.ValveOpen)
        OR ("AllDataPoints".Data.IndoorOn XOR #Sent.IndoorOn)
        OR ("AllDataPoints".Data.OutdoorOn XOR #Sent.OutdoorOn)
        OR ("AllDataPoints".Data.PumpTrip XOR #Sent.PumpTrip)
        OR ("AllDataPoints".Data.PumpCmd XOR #Sent.PumpCmd)
        OR ("AllDataPoints".Data.ValveCmd XOR #Sent.ValveCmd)
        OR ("AllDataPoints".Data.IndoorCmd XOR #Sent.IndoorCmd)
        OR ("AllDataPoints".Data.OutdoorCmd XOR #Sent.OutdoorCmd)
        OR ("AllDataPoints".Data.MeterLink <> #Sent.MeterLink);

    #PublishTimer(IN := TRUE, PT := #PublishInterval);
    IF #PublishTimer.Q OR #Changed THEN
        #PublishDue := TRUE;
        #PublishTimer(IN := FALSE, PT := #PublishInterval);
    END_IF;
END_REGION

REGION MQTT job
    #AnswerTimeout(IN := #Publish OR #Subscribe, PT := T#20S);

    IF #Publish OR #Subscribe THEN
        // A job is running: wait for the answer
        IF #MqttDone THEN
            IF #Subscribe THEN
                #Subscribed := TRUE;
            ELSE
                #SentCount := #SentCount + 1;
            END_IF;
            #Publish := FALSE;
            #Subscribe := FALSE;
        ELSIF #MqttError OR #AnswerTimeout.Q THEN
            #Publish := FALSE;
            #Subscribe := FALSE;
            #FailCount := #FailCount + 1;
            #LastErrorStatus := #MqttStatus;
        END_IF;

    ELSIF (#MqttStatus = 16#7004) AND NOT #MqttDone THEN
        IF #PublishDue THEN
            #PublishDue := FALSE;
            #Sent := "AllDataPoints".Data;   // one frozen copy: the message is built from it

            REGION Message part 1: levels and meters
                #Json := '{"state":{"desired":null,"reported":{';
                "JsonAppend"(key := '"wc":', value := #Sent.WaterTotalL, json := #Json);
                "JsonAppend"(key := ',"tk":', value := #Sent.TankRaw, json := #Json);
                "JsonAppend"(key := ',"sp":', value := #Sent.SumpRaw, json := #Json);
                "JsonAppend"(key := ',"m":[', value := #Sent.MeterReg[0], json := #Json);
                FOR #index := 1 TO 15 DO
                    "JsonAppend"(key := ',', value := #Sent.MeterReg[#index], json := #Json);
                END_FOR;
                Strg_TO_Chars(Strg := #Json, pChars := 0, Cnt => #length, Chars := "MqttData".PubMsg);
            END_REGION

            REGION Message part 2: states, commands, meter link
                // A second string, because one S7 string holds at most 254 characters
                #Json := ']';
                "JsonAppend"(key := ',"pr":', value := BOOL_TO_DINT(#Sent.PumpRunning), json := #Json);
                "JsonAppend"(key := ',"vo":', value := BOOL_TO_DINT(#Sent.ValveOpen), json := #Json);
                "JsonAppend"(key := ',"li":', value := BOOL_TO_DINT(#Sent.IndoorOn), json := #Json);
                "JsonAppend"(key := ',"lo":', value := BOOL_TO_DINT(#Sent.OutdoorOn), json := #Json);
                "JsonAppend"(key := ',"a_pump":', value := BOOL_TO_DINT(#Sent.PumpTrip), json := #Json);
                "JsonAppend"(key := ',"pc":', value := BOOL_TO_DINT(#Sent.PumpCmd), json := #Json);
                "JsonAppend"(key := ',"vc":', value := BOOL_TO_DINT(#Sent.ValveCmd), json := #Json);
                "JsonAppend"(key := ',"ci":', value := BOOL_TO_DINT(#Sent.IndoorCmd), json := #Json);
                "JsonAppend"(key := ',"co":', value := BOOL_TO_DINT(#Sent.OutdoorCmd), json := #Json);
                "JsonAppend"(key := ',"mb":', value := USINT_TO_DINT(#Sent.MeterLink), json := #Json);
                #Json := CONCAT(IN1 := #Json, IN2 := '}}}');
                Strg_TO_Chars(Strg := #Json, pChars := #length, Cnt => #length2, Chars := "MqttData".PubMsg);
            END_REGION

            "MqttData".PubLen := UINT_TO_INT(#length + #length2);
            "MqttData".Topic := WSTRING#'$$aws/things/NJ-S7-1200/shadow/update';
            #Publish := TRUE;

        ELSIF NOT #Subscribed THEN
            // Ask AWS to pass commands to the PLC
            "MqttData".Topic := WSTRING#'$$aws/things/NJ-S7-1200/shadow/update/delta';
            #Subscribe := TRUE;
        END_IF;
    END_IF;
END_REGION
```

## 6. Check

1. Compile. Fix any red line before downloading. If a tag type does not match, change the type in `typeAllDataPoints` to the tag's type.
2. Check that `MqttData.PubMsg` is at least 350 bytes.
3. Download, go online, watch `AllDataPoints`.
4. In AWS IoT → NJ-S7-1200 → Device Shadow, the same keys must appear, plus `mb`.

## Optional: clean tag names

Supervisors notice these. Renaming in the PLC tag table updates every use by itself:
`Slumpval` → `SumpLevelRaw`, `Tankval` → `TankLevelRaw`, `IndoorlightTigger` → `IndoorLightCmd`, `ValveOUT` → `ValveOutput`.
