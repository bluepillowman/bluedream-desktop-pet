using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Windows.Media.Control;

internal static class MediaSession
{
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    private delegate bool WindowCallback(IntPtr window, IntPtr context);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(WindowCallback callback, IntPtr context);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out int value, int valueSize);
    private const int DwmWindowCloaked = 14;

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder name, int maxLength);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    private static volatile bool parentClosed;
    private static readonly ConcurrentQueue<Guid> Toggles = new ConcurrentQueue<Guid>();
    private static readonly SemaphoreSlim Wakeup = new SemaphoreSlim(0);

    private sealed class Snapshot
    {
        public bool running { get; set; }
        public bool hidden { get; set; }
        public bool connected { get; set; }
        public bool playing { get; set; }
        public bool canToggle { get; set; }
        public string title { get; set; }
    }

    public static void Main(string[] args)
    {
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        Console.OutputEncoding = new UTF8Encoding(false);
        try
        {
            Watch(Array.IndexOf(args, "--once") >= 0).GetAwaiter().GetResult();
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            Environment.ExitCode = 1;
        }
    }

    private static bool IsNetEase(string appId)
    {
        string[] parts = appId.Split('\\', '/', '!', '.', '-', '_');
        foreach (string part in parts)
        {
            if (part.Equals("cloudmusic", StringComparison.OrdinalIgnoreCase) ||
                part.Equals("neteasecloudmusic", StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    private static async Task Watch(bool once)
    {
        var manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        if (!once)
        {
            var input = new Thread(ReadCommands) { IsBackground = true };
            input.Start();
        }
        string previous = null;

        do
        {
            Guid request;
            while (Toggles.TryDequeue(out request))
            {
                bool ok = false;
                try { ok = await TogglePlayback(manager); }
                catch (Exception) { /* A session can end between selection and the command. */ }
                Console.WriteLine(Json.Serialize(new { request = request.ToString(), ok = ok }));
            }
            var snapshot = ReadWindows();
            try
            {
                if (snapshot.running) await ReadPlayback(manager, snapshot);
            }
            catch (Exception)
            {
                // The client can replace its session while Windows is returning it.
            }

            string current = Json.Serialize(snapshot);
            if (current != previous)
            {
                Console.WriteLine(current);
                previous = current;
            }

            if (once) return;
            await Wakeup.WaitAsync(650);
        }
        while (!parentClosed);
    }

    private static void ReadCommands()
    {
        string command;
        while ((command = Console.ReadLine()) != null)
        {
            Guid request;
            if (!command.StartsWith("toggle:", StringComparison.Ordinal) ||
                !Guid.TryParse(command.Substring(7), out request)) continue;
            Toggles.Enqueue(request);
            Wakeup.Release();
        }
        parentClosed = true;
        Wakeup.Release();
    }

    private static Snapshot ReadWindows()
    {
        var result = new Snapshot { title = "" };
        var processIds = new HashSet<uint>();
        foreach (var process in Process.GetProcessesByName("cloudmusic"))
        {
            using (process) processIds.Add((uint)process.Id);
        }
        result.running = processIds.Count > 0;
        if (!result.running) return result;

        result.hidden = true;
        EnumWindows(delegate(IntPtr window, IntPtr context)
        {
            uint processId;
            GetWindowThreadProcessId(window, out processId);
            if (!processIds.Contains(processId) || !IsWindowVisible(window) || IsIconic(window)) return true;
            int cloaked;
            if (DwmGetWindowAttribute(window, DwmWindowCloaked, out cloaked, sizeof(int)) == 0 &&
                cloaked != 0) return true;
            var name = new StringBuilder(128);
            GetClassName(window, name, name.Capacity);
            switch (name.ToString())
            {
                case "OrpheusBrowserHost":
                case "MiniPlayer":
                    result.hidden = false;
                    return false;
            }
            return true;
        }, IntPtr.Zero);
        return result;
    }

    private static GlobalSystemMediaTransportControlsSession GetSession(
        GlobalSystemMediaTransportControlsSessionManager manager)
    {
        GlobalSystemMediaTransportControlsSession first = null;
        foreach (var session in manager.GetSessions())
        {
            if (!IsNetEase(session.SourceAppUserModelId)) continue;
            if (IsPlaying(session.GetPlaybackInfo())) return session;
            if (first == null) first = session;
        }
        return first;
    }

    private static bool IsPlaying(GlobalSystemMediaTransportControlsSessionPlaybackInfo info)
    {
        return info != null &&
            info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
    }

    private static async Task<bool> TogglePlayback(GlobalSystemMediaTransportControlsSessionManager manager)
    {
        var session = GetSession(manager);
        if (session == null) return false;
        var playback = session.GetPlaybackInfo();
        if (playback == null || playback.Controls == null) return false;
        if (IsPlaying(playback) && playback.Controls.IsPauseEnabled) return await session.TryPauseAsync();
        if (!IsPlaying(playback) && playback.Controls.IsPlayEnabled) return await session.TryPlayAsync();
        return playback.Controls.IsPlayPauseToggleEnabled && await session.TryTogglePlayPauseAsync();
    }

    private static async Task ReadPlayback(GlobalSystemMediaTransportControlsSessionManager manager, Snapshot snapshot)
    {
        var session = GetSession(manager);
        if (session == null) return;
        var playback = session.GetPlaybackInfo();
        snapshot.connected = true;
        snapshot.playing = IsPlaying(playback);
        if (playback != null && playback.Controls != null)
            snapshot.canToggle = playback.Controls.IsPlayPauseToggleEnabled ||
                (snapshot.playing ? playback.Controls.IsPauseEnabled : playback.Controls.IsPlayEnabled);
        if (!snapshot.playing) return;
        var media = await session.TryGetMediaPropertiesAsync();
        if (media != null) snapshot.title = media.Title ?? "";
    }
}
