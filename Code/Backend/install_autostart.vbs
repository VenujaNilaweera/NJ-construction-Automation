' Run once on the server PC: at each Windows sign-in the server starts and waits in the tray.
' To undo: press Win+R, type shell:startup, delete "NJ BMS Server".
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
code = files.GetParentFolderName(files.GetParentFolderName(WScript.ScriptFullName))
q = Chr(34)
startup = shell.SpecialFolders("Startup")
If files.FileExists(startup & "\NJ Backend.lnk") Then files.DeleteFile startup & "\NJ Backend.lnk"
Set link = shell.CreateShortcut(startup & "\NJ BMS Server.lnk")
link.TargetPath = "wscript.exe"
link.Arguments = q & code & "\Start NJ Automation.vbs" & q & " --hidden"
link.WorkingDirectory = code
link.IconLocation = code & "\UI\electron\dimo-bms.ico"
link.Save
