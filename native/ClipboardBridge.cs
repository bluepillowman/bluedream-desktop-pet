using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed class ClipboardBridge : Form
{
    private const int ClipboardUpdate = 0x031D;
    private const uint FileDrop = 15;
    private const uint UnicodeText = 13;
    private const uint Bitmap = 2;
    private const uint Dib = 8;
    private const uint DibV5 = 17;
    private static readonly uint Png = RegisterClipboardFormat("PNG");
    private static readonly uint DropEffect = RegisterClipboardFormat("Preferred DropEffect");
    private static readonly uint IncludeInHistory = RegisterClipboardFormat("CanIncludeInClipboardHistory");
    private static readonly uint ExcludeFromMonitoring = RegisterClipboardFormat("ExcludeClipboardContentFromMonitorProcessing");
    private static readonly uint IgnoreViewer = RegisterClipboardFormat("Clipboard Viewer Ignore");
    private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 36 * 1024 * 1024 };
    private readonly System.Windows.Forms.Timer retry = new System.Windows.Forms.Timer { Interval = 45 };
    private uint previousSequence;
    private int attempts;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool AddClipboardFormatListener(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool RemoveClipboardFormatListener(IntPtr window);
    [DllImport("user32.dll")]
    private static extern uint GetClipboardSequenceNumber();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern uint RegisterClipboardFormat(string format);
    [DllImport("user32.dll")]
    private static extern bool OpenClipboard(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool CloseClipboard();
    [DllImport("user32.dll")]
    private static extern bool IsClipboardFormatAvailable(uint format);
    [DllImport("user32.dll")]
    private static extern IntPtr GetClipboardData(uint format);
    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalLock(IntPtr handle);
    [DllImport("kernel32.dll")]
    private static extern bool GlobalUnlock(IntPtr handle);
    [DllImport("kernel32.dll")]
    private static extern UIntPtr GlobalSize(IntPtr handle);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern uint DragQueryFile(IntPtr drop, uint index, StringBuilder name, uint count);

    [STAThread]
    public static void Main()
    {
        Console.InputEncoding = new UTF8Encoding(false);
        Console.OutputEncoding = new UTF8Encoding(false);
        using (var bridge = new ClipboardBridge())
        {
            var input = new Thread(bridge.ReadCommands) { IsBackground = true };
            input.Start();
            Application.Run();
        }
    }

    private ClipboardBridge()
    {
        previousSequence = GetClipboardSequenceNumber();
        if (!AddClipboardFormatListener(Handle)) throw new Win32Exception();
        retry.Tick += delegate { ReadClipboard(); };
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == ClipboardUpdate)
        {
            attempts = 0;
            if (retry != null) retry.Start();
        }
        base.WndProc(ref message);
    }

    protected override void Dispose(bool disposing)
    {
        if (IsHandleCreated) RemoveClipboardFormatListener(Handle);
        if (disposing) retry.Dispose();
        base.Dispose(disposing);
    }

    private static int? ReadMarker(uint format)
    {
        IntPtr handle = GetClipboardData(format);
        if (handle == IntPtr.Zero || GlobalSize(handle).ToUInt64() < 4) return null;
        IntPtr data = GlobalLock(handle);
        if (data == IntPtr.Zero) return null;
        try { return Marshal.ReadInt32(data); }
        finally { GlobalUnlock(handle); }
    }

    private void ReadClipboard()
    {
        uint sequence = GetClipboardSequenceNumber();
        if (sequence == previousSequence) { retry.Stop(); return; }
        if (!OpenClipboard(Handle))
        {
            if (++attempts >= 5) retry.Stop();
            return;
        }

        object entry;
        try { entry = ReadClipboardData(); }
        finally { CloseClipboard(); }
        previousSequence = sequence;
        retry.Stop();
        if (entry != null) Emit(entry);
    }

    private static object ReadClipboardData()
    {
        if (IsClipboardFormatAvailable(ExcludeFromMonitoring) ||
            IsClipboardFormatAvailable(IgnoreViewer) || ReadMarker(IncludeInHistory) == 0)
            return null;
        IntPtr drop = GetClipboardData(FileDrop);
        if (drop != IntPtr.Zero) return ReadDroppedFiles(drop);
        if (IsClipboardFormatAvailable(Png))
        {
            var png = ReadPng();
            if (png != null) return new { kind = "image", png = png };
        }
        if (IsClipboardFormatAvailable(DibV5) || IsClipboardFormatAvailable(Dib) ||
            IsClipboardFormatAvailable(Bitmap))
            return new { kind = "image" };

        const int maximum = 262144;
        IntPtr text = GetClipboardData(UnicodeText);
        if (text == IntPtr.Zero) return null;
        int capacity = (int)Math.Min((ulong)maximum + 1, GlobalSize(text).ToUInt64() / 2);
        IntPtr data = GlobalLock(text);
        if (data == IntPtr.Zero) return null;
        try
        {
            string buffer = Marshal.PtrToStringUni(data, capacity);
            int end = buffer.IndexOf('\0');
            return end > 0 ? new { kind = "text", text = buffer.Substring(0, end) } : null;
        }
        finally { GlobalUnlock(text); }
    }

    private static string ReadPng()
    {
        IntPtr handle = GetClipboardData(Png);
        if (handle == IntPtr.Zero) return null;
        ulong size = GlobalSize(handle).ToUInt64();
        if (size < 24 || size > 24 * 1024 * 1024) return null;
        IntPtr data = GlobalLock(handle);
        if (data == IntPtr.Zero) return null;
        try
        {
            // Registered PNG can be available even when Chromium's MIME enumeration omits it.
            if (Marshal.ReadInt64(data) != 0x0A1A0A0D474E5089L) return null;
            var bytes = new byte[size];
            Marshal.Copy(data, bytes, 0, bytes.Length);
            return Convert.ToBase64String(bytes);
        }
        finally { GlobalUnlock(handle); }
    }

    private static object ReadDroppedFiles(IntPtr handle)
    {
        uint count = DragQueryFile(handle, uint.MaxValue, null, 0);
        if (count == 0 || count > 4096) return null;
        var files = new string[count];
        uint total = 0;
        for (uint index = 0; index < count; index++)
        {
            uint length = DragQueryFile(handle, index, null, 0);
            total += length;
            if (length == 0 || length > 32767 || total > 524288) return null;
            var name = new StringBuilder((int)length + 1);
            if (DragQueryFile(handle, index, name, length + 1) != length) return null;
            files[index] = name.ToString();
        }
        return new { kind = "files", files = files, cut = (ReadMarker(DropEffect).GetValueOrDefault() & 2) != 0 };
    }

    private void ReadCommands()
    {
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            Dictionary<string, object> command;
            try { command = json.Deserialize<Dictionary<string, object>>(line); }
            catch (ArgumentException) { continue; }
            if (command == null || !command.ContainsKey("request") || !command.ContainsKey("files")) continue;
            BeginInvoke((Action)(() => WriteFiles(command)));
        }
        BeginInvoke((Action)Application.ExitThread);
    }

    private void WriteFiles(Dictionary<string, object> command)
    {
        bool ok = false;
        try
        {
            var files = (command["files"] as System.Collections.IEnumerable).Cast<string>().ToArray();
            var data = new DataObject();
            data.SetData(DataFormats.FileDrop, true, files);
            using (var effect = new MemoryStream(BitConverter.GetBytes(1)))
            {
                data.SetData("Preferred DropEffect", effect);
                Clipboard.SetDataObject(data, true, 4, 45);
            }
            ok = true;
        }
        catch (ExternalException)
        {
        }
        Emit(new { request = command["request"], ok = ok });
    }

    private void Emit(object data)
    {
        Console.WriteLine(json.Serialize(data));
        Console.Out.Flush();
    }
}
