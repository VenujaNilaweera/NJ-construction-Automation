' Runs run_backend.bat without a window, only once.
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
folder = files.GetParentFolderName(WScript.ScriptFullName)
q = Chr(34)
If files.FileExists(folder & "\stop.flag") Then files.DeleteFile folder & "\stop.flag"
running = False
For Each p In GetObject("winmgmts:").ExecQuery("SELECT CommandLine FROM Win32_Process WHERE Name='cmd.exe'")
  If InStr(1, p.CommandLine & "", "run_backend.bat", 1) > 0 Then running = True
Next
If Not running Then shell.Run "cmd /c " & q & q & folder & "\run_backend.bat" & q & q, 0, False
