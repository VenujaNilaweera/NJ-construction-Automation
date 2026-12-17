' Runs "Start NJ Automation.bat" with its console window hidden (0 = hidden, False = do not wait).
' The desktop shortcut points here, so only the app window appears.
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
extra = ""
For Each a In WScript.Arguments
  extra = extra & " " & a
Next
CreateObject("WScript.Shell").Run """" & folder & "\Start NJ Automation.bat""" & extra, 0, False
