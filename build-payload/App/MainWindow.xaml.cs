using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Input;
using Microsoft.Web.WebView2.Core;

namespace BodkaPs5Edition;

public partial class MainWindow : Window
{
    private const string AppUrl = "http://127.0.0.1:48700";
    private Process? _serverProcess;
    private bool _fullscreen = true;
    private bool _revealing;

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll")] private static extern bool AllowSetForegroundWindow(int dwProcessId);
    [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
    [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr hWnd, int id);
    [DllImport("user32.dll")] private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);
    [DllImport("user32.dll")] private static extern bool UnhookWindowsHookEx(IntPtr hhk);
    [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("kernel32.dll")] private static extern IntPtr GetModuleHandle(string? lpModuleName);
    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)] private struct RECT { public int Left, Top, Right, Bottom; }
    private static readonly IntPtr HWND_TOPMOST = new(-1);
    private static readonly IntPtr HWND_NOTOPMOST = new(-2);
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_SHOWWINDOW = 0x0040;
    private const uint SWP_FRAMECHANGED = 0x0020;
    private const int GWL_STYLE = -16;
    private const int GWL_EXSTYLE = -20;
    private const int WS_CAPTION = 0x00C00000;
    private const int WS_THICKFRAME = 0x00040000;
    private const int WS_MINIMIZEBOX = 0x00020000;
    private const int WS_MAXIMIZEBOX = 0x00010000;
    private const int WS_SYSMENU = 0x00080000;
    private const int WS_POPUP = unchecked((int)0x80000000);
    private const int WS_VISIBLE = 0x10000000;
    private const int WS_EX_TRANSPARENT = 0x00000020;
    private const int WS_EX_TOOLWINDOW = 0x00000080;
    private const int SW_SHOW = 5;
    private const int SW_RESTORE = 9;
    private const int SW_MAXIMIZE = 3;
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int VK_F1 = 0x70;
    private IntPtr _kbHook = IntPtr.Zero;
    private LowLevelKeyboardProc? _kbProc;
    private DateTime _psDownAt = DateTime.MinValue;
    private bool _psDown;
    private bool _psLongFired;
    private bool _psBusy;
    private bool _inQuickOverlay;
    private int _activeGtaPid;
    private int _watchedGtaPid;
    private CancellationTokenSource? _dsPollCts;
    private static readonly string RevealLogPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "BODKA", "PS5Edition", "reveal.log");

    public MainWindow()
    {
        InitializeComponent();
        try
        {
            var iconPath = Path.Combine(AppContext.BaseDirectory, "bodka-app.ico");
            if (File.Exists(iconPath))
                Icon = System.Windows.Media.Imaging.BitmapFrame.Create(new Uri(iconPath, UriKind.Absolute));
        }
        catch { }
    }

    private async void OnWindowLoaded(object sender, RoutedEventArgs e)
    {
        EnsureSupportServices();
        var serverReady = await EnsureLocalServerRunningAsync();

        var userDataFolder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "BODKA", "PS5Edition", "WebView2");
        Directory.CreateDirectory(userDataFolder);

        // Optional bundled Fixed Version WebView2 runtime beside the exe (zero dependency on user's Edge)
        var bundledWv = Path.Combine(AppContext.BaseDirectory, "runtime", "webview2");
        string? browserExeFolder = Directory.Exists(bundledWv) && File.Exists(Path.Combine(bundledWv, "msedgewebview2.exe"))
            ? bundledWv
            : null;

        try
        {
            var options = new CoreWebView2EnvironmentOptions
            {
                // Unlock PS5 power-on beep & UI WAV audio + smooth 60fps WebRTC video inside WPF WebView2 (disable mDNS .local candidate masking to prevent router hairpin NAT lag)
                AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --enable-webgl --no-first-run --disable-features=TranslateUI,WebRtcHideLocalIpsWithMdns"
            };
            var env = await CoreWebView2Environment.CreateAsync(browserExeFolder, userDataFolder, options);
            await Browser.EnsureCoreWebView2Async(env);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            LogReveal("WebView2 runtime missing on this PC.");
            var res = MessageBox.Show(
                this,
                "ينقص هذا الجهاز مكوّن التشغيل الرسمي Microsoft Edge WebView2 Runtime.\n\nهل تريد فتح صفحة التحميل الرسمية لتثبيته الآن (تثبيت مرة واحدة فقط)؟",
                "BODKA × PlayStation 5",
                MessageBoxButton.YesNo,
                MessageBoxImage.Warning);
            if (res == MessageBoxResult.Yes)
                OpenExternal("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
            Close();
            return;
        }
        catch (Exception ex)
        {
            LogReveal($"WebView2 init failed: {ex.Message}");
            MessageBox.Show(
                this,
                $"تعذّر تشغيل واجهة BODKA × PlayStation 5:\n{ex.Message}\n\nجرّب إغلاق أي نسخة معلّقة من التطبيق وإعادة التشغيل.",
                "BODKA × PlayStation 5",
                MessageBoxButton.OK,
                MessageBoxImage.Error);
            Close();
            return;
        }

        // Lock down all browser chrome / DevTools / popups so it behaves 100% like a hardened native PS5 console shell
        var st = Browser.CoreWebView2.Settings;
        st.AreDevToolsEnabled = false;
        st.IsStatusBarEnabled = false;
        st.AreDefaultContextMenusEnabled = false;
        st.IsZoomControlEnabled = false;
        st.AreBrowserAcceleratorKeysEnabled = false;
        st.IsGeneralAutofillEnabled = false;
        st.IsPasswordAutosaveEnabled = false;
        st.IsPinchZoomEnabled = false;
        st.IsSwipeNavigationEnabled = false;

        int _navRetries = 0;
        int _crashRecoveries = 0;
        Browser.CoreWebView2.ProcessFailed += (_, args) =>
        {
            LogReveal($"WebView2 ProcessFailed: {args.ProcessFailedKind} / {args.Reason}");
            if (_crashRecoveries++ < 3)
            {
                Dispatcher.BeginInvoke(async () =>
                {
                    await EnsureLocalServerRunningAsync();
                    try { Browser.CoreWebView2?.Reload(); } catch { }
                });
            }
        };
        Browser.CoreWebView2.NavigationCompleted += (_, args) =>
        {
            if (args.IsSuccess) { _navRetries = 0; return; }
            var cur = Browser.Source?.ToString() ?? "";
            if (!cur.StartsWith(AppUrl, StringComparison.OrdinalIgnoreCase)) return;
            LogReveal($"Navigation failed: {args.WebErrorStatus} (retry={_navRetries})");
            if (_navRetries++ < 2)
            {
                Dispatcher.BeginInvoke(async () =>
                {
                    await Task.Delay(700);
                    await EnsureLocalServerRunningAsync();
                    try { Browser.CoreWebView2?.Reload(); } catch { }
                });
            }
            else
            {
                // Native PS5-style Arabic recovery screen — never show ugly browser error page!
                try
                {
                    Browser.CoreWebView2?.NavigateToString(
                        "<!doctype html><html lang='ar' dir='rtl'><meta charset='utf-8'><body style='margin:0;height:100vh;display:grid;place-items:center;background:#090b10;color:#fff;font-family:Segoe UI,Tahoma,sans-serif;text-align:center'>" +
                        "<div style='max-width:560px;padding:40px;border-radius:20px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)'>" +
                        "<div style='opacity:.55;font-size:15px;margin-bottom:8px'>CE-108262-9</div>" +
                        "<h1 style='margin:0 0 12px;font-size:32px'>تعذّر بدء واجهة النظام</h1>" +
                        "<p style='opacity:.7;font-size:17px;line-height:1.6;margin:0 0 26px'>توقّف المحرك المحلي عن الاستجابة. اضغط إعادة المحاولة أو أغلق التطبيق وشغّله مرة أخرى.</p>" +
                        "<button onclick=\"location.href='" + AppUrl + "'\" style='padding:14px 36px;border-radius:999px;border:0;background:#fff;color:#111;font-size:18px;font-weight:600;cursor:pointer'>إعادة المحاولة</button>" +
                        "</div></body></html>");
                }
                catch { }
            }
        };
        Browser.CoreWebView2.NavigationStarting += (_, args) =>
        {
            // Keep WebView2 locked inside the local PS5 UI; send external https links to default browser
            if (args.Uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                (args.Uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
                 !args.Uri.StartsWith(AppUrl, StringComparison.OrdinalIgnoreCase)))
            {
                args.Cancel = true;
                OpenExternal(args.Uri);
            }
        };
        Browser.CoreWebView2.NewWindowRequested += (_, args) =>
        {
            if (args.Uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                args.Uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
            {
                args.Handled = true;
                OpenExternal(args.Uri);
            }
        };
        Browser.CoreWebView2.WebMessageReceived += async (_, args) =>
        {
            try
            {
                using var doc = JsonDocument.Parse(args.WebMessageAsJson);
                if (!doc.RootElement.TryGetProperty("action", out var act)) return;
                var action = act.GetString();
                if (action == "launch-gta" && doc.RootElement.TryGetProperty("spec", out var specEl))
                {
                    await LaunchGtaOnRealDesktopAsync(specEl);
                }
                else if (action == "reveal-gta")
                {
                    int pid = doc.RootElement.TryGetProperty("pid", out var pidEl) ? pidEl.GetInt32() : 0;
                    await RevealGtaSmoothlyAsync(pid);
                }
                else if (action == "return-to-gta")
                {
                    ReturnToLiveGta();
                }
                else if (action == "close-gta")
                {
                    CloseActiveGta();
                }
                else if (action == "open-url" && doc.RootElement.TryGetProperty("url", out var urlEl))
                {
                    var targetUrl = urlEl.GetString() ?? "";
                    if (targetUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                        targetUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
                    {
                        Topmost = false;
                        OpenExternal(targetUrl);
                    }
                }
                else if (action == "pick-gta-folder")
                {
                    var dlg = new Microsoft.Win32.OpenFolderDialog
                    {
                        Title = "اختر مجلد لعبة قراند 6 (يحتوي game_scarlett_master.exe)",
                        Multiselect = false,
                    };
                    if (dlg.ShowDialog(this) == true && !string.IsNullOrWhiteSpace(dlg.FolderName))
                    {
                        PostToWeb(JsonSerializer.Serialize(new { action = "gta-folder-picked", path = dlg.FolderName }));
                    }
                }
                else if (action == "open-log")
                {
                    var log = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BODKA", "PS5Edition", "gta-last-launch.log");
                    if (File.Exists(log)) Process.Start(new ProcessStartInfo("notepad.exe", $"\"{log}\"") { UseShellExecute = true });
                }
                else if (action == "open-folder")
                {
                    var target = doc.RootElement.TryGetProperty("target", out var tEl) ? (tEl.GetString() ?? "data") : "data";
                    var localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                    string? folder = target switch
                    {
                        "mods" => Path.Combine(localApp, "BODKA", "Overdrive", "mods"),
                        "logs" => Path.Combine(localApp, "BODKA", "PS5Edition"),
                        "backups" => Path.Combine(localApp, "BODKA", "PS5Edition", "Backups"),
                        "reports" => Path.Combine(localApp, "BODKA", "PS5Edition", "Reports"),
                        "exports" => Path.Combine(localApp, "BODKA", "PS5Edition", "Exports"),
                        "saves" => Path.Combine(localApp, "BODKA", "Overdrive", "data", "7952987A"),
                        "data" => Path.Combine(localApp, "BODKA", "PS5Edition"),
                        "game" => await ResolveGameFolderFromServerAsync(),
                        _ => Path.Combine(localApp, "BODKA", "PS5Edition"),
                    };
                    if (!string.IsNullOrWhiteSpace(folder))
                    {
                        if (target != "game" && !Directory.Exists(folder)) Directory.CreateDirectory(folder);
                        if (Directory.Exists(folder)) Process.Start(new ProcessStartInfo("explorer.exe", $"\"{folder}\"") { UseShellExecute = true });
                    }
                }
            }
            catch (Exception ex)
            {
                LogReveal($"WebMessage EX: {ex.Message}");
            }
        };

        InstallGlobalPsButtonHooks();
        StartPcAegisAntiTamperWatchdog();
        if (!serverReady)
        {
            LogReveal("Local bridge 127.0.0.1:48700 was not ready within timeout.");
        }
        Browser.Source = new Uri(AppUrl);
    }

    private async Task<string?> ResolveGameFolderFromServerAsync()
    {
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
            var json = await http.GetStringAsync($"{AppUrl}/api/gta/path");
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.TryGetProperty("gameDir", out var d) && d.ValueKind == JsonValueKind.String)
                return d.GetString();
        }
        catch { }
        return null;
    }

    private void ReturnToLiveGta()
    {
        try
        {
            var (gtaHwnd, _) = FindGameWindow(_activeGtaPid);
            if (gtaHwnd == IntPtr.Zero) return;
            _inQuickOverlay = false;
            Topmost = false;
            WindowState = WindowState.Minimized;
            ForceForeground(gtaHwnd);
            LogReveal("Instant return-to-gta complete");
        }
        catch { }
    }

    private void CloseActiveGta()
    {
        try
        {
            if (_activeGtaPid > 0)
            {
                try { Process.GetProcessById(_activeGtaPid).Kill(true); } catch { }
                _activeGtaPid = 0;
            }
            foreach (var p in Process.GetProcessesByName("BodkaEngineCore"))
            {
                try { p.Kill(true); } catch { }
            }
            _inQuickOverlay = false;
            Topmost = false;
            WindowState = _fullscreen ? WindowState.Maximized : WindowState.Normal;
            Activate();
            ForceForeground(new System.Windows.Interop.WindowInteropHelper(this).Handle);
            PostToWeb("{\"action\":\"gta-exited\",\"userClosed\":true}");
            LogReveal("Closed GTA 6 via PS5 Options menu");
        }
        catch { }
    }

    private void InstallGlobalPsButtonHooks()
    {
        // Keyboard F1 acts as PS Button globally (short press = Quick Menu over GTA, long press = PS5 Home)
        _kbProc = (nCode, wParam, lParam) =>
        {
            if (nCode >= 0)
            {
                int vk = Marshal.ReadInt32(lParam);
                if (vk == VK_F1)
                {
                    int msg = wParam.ToInt32();
                    if (msg == WM_KEYDOWN) OnPsButtonDown();
                    else if (msg == WM_KEYUP) OnPsButtonUp();
                }
            }
            return CallNextHookEx(_kbHook, nCode, wParam, lParam);
        };
        try
        {
            using var curProc = Process.GetCurrentProcess();
            using var curMod = curProc.MainModule!;
            _kbHook = SetWindowsHookEx(WH_KEYBOARD_LL, _kbProc, GetModuleHandle(curMod.ModuleName), 0);
        }
        catch { }

        // Also listen non-exclusively to real Sony DualSense PS button via HID (never blocks GTA!)
        _dsPollCts = new CancellationTokenSource();
        var token = _dsPollCts.Token;
        _ = Task.Run(() => DualSensePsButtonLoop(token), token);
    }

    private void OnPsButtonDown()
    {
        if (_psDown)
        {
            if (!_psLongFired && (DateTime.UtcNow - _psDownAt).TotalMilliseconds >= 680)
            {
                _psLongFired = true;
                Dispatcher.BeginInvoke(HandlePsLongPress);
            }
            return;
        }
        _psDown = true;
        _psLongFired = false;
        _psDownAt = DateTime.UtcNow;
        // Also fire long-press timer even if key/button doesn't emit repeat events
        _ = Task.Run(async () =>
        {
            await Task.Delay(700);
            if (_psDown && !_psLongFired)
            {
                _psLongFired = true;
                Dispatcher.BeginInvoke(HandlePsLongPress);
            }
        });
    }

    private void OnPsButtonUp()
    {
        if (!_psDown) return;
        bool wasLong = _psLongFired;
        _psDown = false;
        _psLongFired = false;
        if (!wasLong)
        {
            Dispatcher.BeginInvoke(HandlePsShortPress);
        }
    }

    private void HandlePsShortPress()
    {
        if (_psBusy) return;
        _psBusy = true;
        try
        {
            var (gtaHwnd, _) = FindGameWindow(_activeGtaPid);
            if (gtaHwnd == IntPtr.Zero)
            {
                // During Cloud PS5 streaming (or inside PS5 shell), forward physical PS button directly to our local BODKA PS5 UI!
                PostToWeb("{\"action\":\"ps-short-press\"}");
                return;
            }

            if (!_inQuickOverlay)
            {
                _inQuickOverlay = true;
                Topmost = true;
                WindowState = _fullscreen ? WindowState.Maximized : WindowState.Normal;
                Activate();
                ForceForeground(new System.Windows.Interop.WindowInteropHelper(this).Handle);
                PostToWeb("{\"action\":\"ps-short-press\"}");
                LogReveal("PS short press -> opened Quick Menu over GTA");
            }
            else
            {
                _inQuickOverlay = false;
                PostToWeb("{\"action\":\"ps-short-press\"}");
                Topmost = false;
                WindowState = WindowState.Minimized;
                ForceForeground(gtaHwnd);
                LogReveal("PS short press -> returned to live GTA 6");
            }
        }
        finally
        {
            _ = Task.Delay(260).ContinueWith(_ => _psBusy = false);
        }
    }

    private void HandlePsLongPress()
    {
        // Long press -> keep GTA 6 running in background and return to full PS5 Home!
        _inQuickOverlay = false;
        Topmost = false;
        WindowState = _fullscreen ? WindowState.Maximized : WindowState.Normal;
        Activate();
        ForceForeground(new System.Windows.Interop.WindowInteropHelper(this).Handle);
        PostToWeb("{\"action\":\"ps-long-press\"}");
        LogReveal("PS long press -> returned to PS5 Home (GTA stays running)");
    }

    // Minimal non-exclusive DualSense HID reader (VID 054C, PID 0CE6 / 0DF2) for PS button only
    [DllImport("hid.dll")] private static extern void HidD_GetHidGuid(out Guid hidGuid);
    [DllImport("setupapi.dll", CharSet = CharSet.Auto)] private static extern IntPtr SetupDiGetClassDevs(ref Guid classGuid, IntPtr enumerator, IntPtr hwndParent, uint flags);
    [DllImport("setupapi.dll", SetLastError = true)] private static extern bool SetupDiEnumDeviceInterfaces(IntPtr infoSet, IntPtr devInfoData, ref Guid interfaceClassGuid, uint memberIndex, ref SP_DEVICE_INTERFACE_DATA devInterfaceData);
    [DllImport("setupapi.dll", CharSet = CharSet.Auto, SetLastError = true)] private static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr infoSet, ref SP_DEVICE_INTERFACE_DATA devInterfaceData, IntPtr detailData, uint detailSize, out uint requiredSize, IntPtr devInfoData);
    [DllImport("setupapi.dll")] private static extern bool SetupDiDestroyDeviceInfoList(IntPtr infoSet);
    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)] private static extern IntPtr CreateFile(string fileName, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern bool ReadFile(IntPtr handle, byte[] buffer, uint toRead, out uint read, IntPtr overlapped);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    [StructLayout(LayoutKind.Sequential)] private struct SP_DEVICE_INTERFACE_DATA { public int cbSize; public Guid InterfaceClassGuid; public int Flags; public IntPtr Reserved; }

    private void DualSensePsButtonLoop(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            IntPtr hDev = IntPtr.Zero;
            try
            {
                string? path = FindDualSensePath();
                if (path == null) { Task.Delay(2500, ct).Wait(ct); continue; }
                // Open shared read-only so GTA's DualSense haptics & triggers keep working 100%!
                hDev = CreateFile(path, 0x80000000 /* GENERIC_READ */, 3 /* READ|WRITE share */, IntPtr.Zero, 3 /* OPEN_EXISTING */, 0, IntPtr.Zero);
                if (hDev == new IntPtr(-1)) { Task.Delay(2500, ct).Wait(ct); continue; }

                byte[] buf = new byte[128];
                bool prevPs = false;
                while (!ct.IsCancellationRequested)
                {
                    if (!ReadFile(hDev, buf, (uint)buf.Length, out uint n, IntPtr.Zero) || n < 12) break;
                    // USB report 0x01: PS button = byte 10 bit 0x01; BT report 0x31: PS button = byte 11 bit 0x01
                    bool ps = (buf[0] == 0x01 && (buf[10] & 0x01) != 0) ||
                              (buf[0] == 0x31 && n > 11 && (buf[11] & 0x01) != 0);
                    if (ps && !prevPs) OnPsButtonDown();
                    else if (!ps && prevPs) OnPsButtonUp();
                    prevPs = ps;
                }
            }
            catch { }
            finally
            {
                if (hDev != IntPtr.Zero && hDev != new IntPtr(-1)) CloseHandle(hDev);
            }
            try { Task.Delay(2000, ct).Wait(ct); } catch { break; }
        }
    }

    private static string? FindDualSensePath()
    {
        Guid guid;
        HidD_GetHidGuid(out guid);
        IntPtr set = SetupDiGetClassDevs(ref guid, IntPtr.Zero, IntPtr.Zero, 0x12 /* PRESENT|DEVICEINTERFACE */);
        if (set == new IntPtr(-1)) return null;
        try
        {
            var data = new SP_DEVICE_INTERFACE_DATA { cbSize = Marshal.SizeOf<SP_DEVICE_INTERFACE_DATA>() };
            for (uint i = 0; SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref guid, i, ref data); i++)
            {
                SetupDiGetDeviceInterfaceDetail(set, ref data, IntPtr.Zero, 0, out uint req, IntPtr.Zero);
                if (req == 0) continue;
                IntPtr det = Marshal.AllocHGlobal((int)req);
                try
                {
                    Marshal.WriteInt32(det, IntPtr.Size == 8 ? 8 : 6);
                    if (SetupDiGetDeviceInterfaceDetail(set, ref data, det, req, out _, IntPtr.Zero))
                    {
                        string? p = Marshal.PtrToStringAuto(det + 4);
                        if (p != null && (p.Contains("vid_054c&pid_0ce6", StringComparison.OrdinalIgnoreCase) ||
                                          p.Contains("vid_054c&pid_0df2", StringComparison.OrdinalIgnoreCase)))
                            return p;
                    }
                }
                finally { Marshal.FreeHGlobal(det); }
            }
        }
        finally { SetupDiDestroyDeviceInfoList(set); }
        return null;
    }

    private async Task LaunchGtaOnRealDesktopAsync(JsonElement spec)
    {
        try
        {
            string exe = spec.GetProperty("exe").GetString() ?? "";
            string root = spec.GetProperty("root").GetString() ?? Path.GetDirectoryName(exe)!;
            string logFile = spec.TryGetProperty("logFile", out var lf) ? (lf.GetString() ?? "") : "";
            string gameExePath = spec.TryGetProperty("game", out var gEl) ? (gEl.GetString() ?? "") : "";
            if (string.IsNullOrEmpty(exe) || !File.Exists(exe))
            {
                PostToWeb("{\"action\":\"gta-launch-failed\",\"code\":\"BDK-102945-1\",\"message\":\"ملف BodkaEngineCore.exe غير موجود.\"}");
                return;
            }

            // Avoid duplicate instance if already running on user's desktop
            var existing = Process.GetProcessesByName("BodkaEngineCore").FirstOrDefault();
            if (existing != null)
            {
                LogReveal($"Already running BodkaEngineCore pid={existing.Id}, revealing directly");
                PostToWeb($"{{\"action\":\"gta-spawned\",\"pid\":{existing.Id},\"alreadyRunning\":true}}");
                return;
            }

            // Enforce non-removable embedded BODKA Intro (with official Discord link) inside GTA 6 game directory
            try
            {
                string? gameDir = !string.IsNullOrWhiteSpace(gameExePath) ? Path.GetDirectoryName(gameExePath) : null;
                var bundledGuard = new[]
                {
                    Path.Combine(AppContext.BaseDirectory, "Runtime", "BodkaIntroGuard.exe"),
                    Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "Runtime", "BodkaIntroGuard.exe")),
                    Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "Runtime", "BodkaIntroGuard.exe")),
                    !string.IsNullOrWhiteSpace(gameDir) ? Path.Combine(gameDir, "BodkaIntroGuard.exe") : ""
                }.FirstOrDefault(p => !string.IsNullOrWhiteSpace(p) && File.Exists(p));

                if (!string.IsNullOrWhiteSpace(bundledGuard))
                {
                    string targetGuard = bundledGuard;
                    if (!string.IsNullOrWhiteSpace(gameDir) && Directory.Exists(gameDir))
                    {
                        targetGuard = Path.Combine(gameDir, "BodkaIntroGuard.exe");
                        if (!File.Exists(targetGuard) || new FileInfo(targetGuard).Length != new FileInfo(bundledGuard).Length)
                        {
                            File.Copy(bundledGuard, targetGuard, overwrite: true);
                        }
                    }
                    var introProc = Process.Start(new ProcessStartInfo(targetGuard, "--intro-only")
                    {
                        WorkingDirectory = Path.GetDirectoryName(targetGuard)!,
                        UseShellExecute = false
                    });
                    if (introProc != null)
                    {
                        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(5.2));
                        try { await introProc.WaitForExitAsync(cts.Token); } catch { }
                    }
                }
            }
            catch { }

            var emptyModsDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "BODKA", "PS5Edition", "EmptyMods");
            Directory.CreateDirectory(emptyModsDir);

            var psi = new ProcessStartInfo(exe)
            {
                WorkingDirectory = root,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8,
            };
            if (spec.TryGetProperty("args", out var argsArr))
            {
                foreach (var a in argsArr.EnumerateArray())
                    psi.ArgumentList.Add(a.GetString() ?? "");
            }
            if (spec.TryGetProperty("env", out var envObj))
            {
                foreach (var prop in envObj.EnumerateObject())
                    psi.Environment[prop.Name] = prop.Value.GetString() ?? "";
            }
            // Strictly isolate mods: if no explicit active mods dir or safeMode, point LARP_MODS_DIR to EmptyMods (0 mods!)
            bool safeMode = spec.TryGetProperty("safeMode", out var smEl) && smEl.ValueKind == JsonValueKind.True;
            if (safeMode || !psi.Environment.ContainsKey("LARP_MODS_DIR") || string.IsNullOrWhiteSpace(psi.Environment["LARP_MODS_DIR"]))
            {
                psi.Environment["LARP_MODS_DIR"] = emptyModsDir;
            }

            StreamWriter? logWriter = null;
            object logLock = new();
            if (!string.IsNullOrEmpty(logFile))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(logFile)!);
                logWriter = new StreamWriter(new FileStream(logFile, FileMode.Create, FileAccess.Write, FileShare.ReadWrite), Encoding.UTF8) { AutoFlush = true };
                logWriter.WriteLine($"[BODKA PS5 HOST] Launching on REAL desktop (safeMode={safeMode}, modsDir={psi.Environment["LARP_MODS_DIR"]}): \"{exe}\" {string.Join(" ", psi.ArgumentList)}");
            }

            var proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
            var startedAt = DateTime.UtcNow;
            proc.OutputDataReceived += (_, e) => { if (e.Data != null && logWriter != null) lock (logLock) { try { logWriter.WriteLine(e.Data); } catch { } } };
            proc.ErrorDataReceived += (_, e) => { if (e.Data != null && logWriter != null) lock (logLock) { try { logWriter.WriteLine(e.Data); } catch { } } };
            proc.Exited += (_, _) =>
            {
                var elapsed = (DateTime.UtcNow - startedAt).TotalSeconds;
                int exitCode = 0;
                try { exitCode = proc.ExitCode; } catch { }
                LogReveal($"BodkaEngineCore pid={proc.Id} exited after {elapsed:F1}s code=0x{exitCode:X8} safeMode={safeMode}");
                if (logWriter != null) lock (logLock) { try { logWriter.WriteLine($"[BODKA PS5 HOST] Exited code=0x{exitCode:X8} after {elapsed:F1}s"); logWriter.Dispose(); logWriter = null; } catch { } }
            };

            if (!proc.Start())
            {
                PostToWeb("{\"action\":\"gta-launch-failed\",\"code\":\"BDK-108255-1\",\"message\":\"تعذّر بدء تشغيل نواة قراند 6.\"}");
                return;
            }
            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();

            LogReveal($"Spawned BodkaEngineCore on REAL desktop pid={proc.Id} safeMode={safeMode}");
            PostToWeb($"{{\"action\":\"gta-spawned\",\"pid\":{proc.Id},\"safeMode\":{(safeMode ? "true" : "false")}}}");
        }
        catch (Exception ex)
        {
            LogReveal($"LaunchGtaOnRealDesktop EX: {ex.Message}");
            var safe = JsonSerializer.Serialize(new { action = "gta-launch-failed", code = "BDK-108255-1", message = ex.Message });
            PostToWeb(safe);
        }
    }

    private static void LogReveal(string msg)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(RevealLogPath)!);
            File.AppendAllText(RevealLogPath, $"[{DateTime.Now:HH:mm:ss.fff}] {msg}{Environment.NewLine}");
        }
        catch { }
    }

    private void PostToWeb(string json)
    {
        try { Browser.CoreWebView2?.PostWebMessageAsJson(json); } catch { }
    }

    private async Task RevealGtaSmoothlyAsync(int preferredPid)
    {
        if (_revealing) return;
        _revealing = true;
        Window? curtain = null;
        try
        {
            LogReveal($"reveal-gta start preferredPid={preferredPid}");

            // Poll up to 25 seconds for the real GTA 6 D3D12 window (never touch WS_EX_LAYERED on D3D12!)
            IntPtr gtaHwnd = IntPtr.Zero;
            int foundPid = preferredPid;
            for (int i = 0; i < 100; i++)
            {
                (gtaHwnd, foundPid) = FindGameWindow(preferredPid);
                if (gtaHwnd != IntPtr.Zero) break;
                await Task.Delay(250);
            }

            if (gtaHwnd == IntPtr.Zero)
            {
                LogReveal("FAILED: gtaHwnd not found after 25s");
                PostToWeb("{\"action\":\"gta-reveal-failed\",\"reason\":\"window_not_found\"}");
                return;
            }

            LogReveal($"FOUND hwnd=0x{gtaHwnd.ToInt64():X} pid={foundPid}");

            // Create pure-black fullscreen click-through WPF curtain ON TOP of everything
            curtain = new Window
            {
                WindowStyle = WindowStyle.None,
                ResizeMode = ResizeMode.NoResize,
                AllowsTransparency = true,
                Background = System.Windows.Media.Brushes.Black,
                Opacity = 1.0,
                Topmost = true,
                ShowInTaskbar = false,
                ShowActivated = false,
                Left = SystemParameters.VirtualScreenLeft,
                Top = SystemParameters.VirtualScreenTop,
                Width = SystemParameters.VirtualScreenWidth,
                Height = SystemParameters.VirtualScreenHeight,
            };
            curtain.SourceInitialized += (_, _) =>
            {
                var ch = new System.Windows.Interop.WindowInteropHelper(curtain).Handle;
                int ex = GetWindowLong(ch, GWL_EXSTYLE);
                SetWindowLong(ch, GWL_EXSTYLE, ex | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW);
            };
            curtain.Show();
            await Task.Delay(60);

            // Force GTA 6 into seamless BORDERLESS SINGLE-WINDOW fullscreen (0,0,W,H — zero chrome!)
            _activeGtaPid = foundPid;
            AllowSetForegroundWindow(foundPid);
            int curStyle = GetWindowLong(gtaHwnd, GWL_STYLE);
            int borderless = (curStyle & ~(WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU)) | WS_POPUP | WS_VISIBLE;
            SetWindowLong(gtaHwnd, GWL_STYLE, borderless);
            int sw = (int)SystemParameters.PrimaryScreenWidth;
            int sh = (int)SystemParameters.PrimaryScreenHeight;
            SetWindowPos(gtaHwnd, IntPtr.Zero, 0, 0, sw, sh, SWP_FRAMECHANGED | SWP_SHOWWINDOW);
            ForceForeground(gtaHwnd);

            // Minimize the PS5 launcher cleanly behind GTA 6
            WindowState = WindowState.Minimized;
            await Task.Delay(220);

            // Re-assert foreground on GTA right before fading the black curtain away
            ForceForeground(gtaHwnd);
            LogReveal($"Minimized launcher, foreground=0x{GetForegroundWindow().ToInt64():X}, starting fade-in");

            // Smoothly fade the pure-black WPF curtain from 1.0 -> 0.0 (~290ms — never traps user on a black screen!)
            const int steps = 18;
            for (int s = 1; s <= steps; s++)
            {
                double t = (double)s / steps;
                double eased = 1 - Math.Pow(1 - t, 3);
                curtain.Opacity = Math.Max(0, 1.0 - eased);
                await Task.Delay(16);
            }

            curtain.Close();
            curtain = null;
            ForceForeground(gtaHwnd);
            LogReveal("Reveal complete!");
            PostToWeb("{\"action\":\"gta-revealed\"}");

            // Watch GTA process ONCE (never duplicate exit restore!)
            if (foundPid > 0 && _watchedGtaPid != foundPid)
            {
                _watchedGtaPid = foundPid;
                _ = Task.Run(async () =>
                {
                    try
                    {
                        var proc = Process.GetProcessById(foundPid);
                        await proc.WaitForExitAsync();
                    }
                    catch { }
                    if (_watchedGtaPid == foundPid) _watchedGtaPid = 0;
                    LogReveal($"GTA pid={foundPid} exited; restoring PS5 launcher");
                    Dispatcher.Invoke(() =>
                    {
                        _activeGtaPid = 0;
                        _inQuickOverlay = false;
                        Topmost = false;
                        PostToWeb("{\"action\":\"gta-exited\"}");
                        WindowState = _fullscreen ? WindowState.Maximized : WindowState.Normal;
                        Activate();
                        ForceForeground(new System.Windows.Interop.WindowInteropHelper(this).Handle);
                    });
                });
            }
        }
        catch (Exception ex)
        {
            LogReveal($"EXCEPTION: {ex.Message}");
            PostToWeb("{\"action\":\"gta-reveal-failed\",\"reason\":\"exception\"}");
        }
        finally
        {
            try { curtain?.Close(); } catch { }
            _revealing = false;
        }
    }

    private static void ForceForeground(IntPtr hWnd)
    {
        try
        {
            IntPtr fg = GetForegroundWindow();
            uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out _) : 0;
            uint myThread = GetCurrentThreadId();
            if (fgThread != 0 && fgThread != myThread)
                AttachThreadInput(myThread, fgThread, true);
            SetWindowPos(hWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            SetWindowPos(hWnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
            if (fgThread != 0 && fgThread != myThread)
                AttachThreadInput(myThread, fgThread, false);
        }
        catch { }
    }

    private static (IntPtr hwnd, int pid) FindGameWindow(int preferredPid)
    {
        var candidatePids = new HashSet<int>();
        if (preferredPid > 0) candidatePids.Add(preferredPid);
        foreach (var p in Process.GetProcessesByName("BodkaEngineCore"))
            candidatePids.Add(p.Id);
        if (candidatePids.Count == 0) return (IntPtr.Zero, 0);

        IntPtr bestVisible = IntPtr.Zero;
        int bestVisibleArea = 0;
        int bestVisiblePid = 0;
        IntPtr bestAny = IntPtr.Zero;
        int bestAnyArea = 0;
        int bestAnyPid = 0;

        EnumWindows((hWnd, _) =>
        {
            GetWindowThreadProcessId(hWnd, out uint winPid);
            if (!candidatePids.Contains((int)winPid)) return true;
            if (!GetWindowRect(hWnd, out var rc)) return true;
            int w = rc.Right - rc.Left;
            int h = rc.Bottom - rc.Top;
            int area = w * h;
            if (w < 300 || h < 200) return true;

            if (area > bestAnyArea)
            {
                bestAny = hWnd;
                bestAnyArea = area;
                bestAnyPid = (int)winPid;
            }
            if (IsWindowVisible(hWnd) && area > bestVisibleArea)
            {
                bestVisible = hWnd;
                bestVisibleArea = area;
                bestVisiblePid = (int)winPid;
            }
            return true;
        }, IntPtr.Zero);

        return bestVisible != IntPtr.Zero ? (bestVisible, bestVisiblePid) : (bestAny, bestAnyPid);
    }

    private static void OpenExternal(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch
        {
            try
            {
                Process.Start(new ProcessStartInfo("rundll32.exe", $"url.dll,FileProtocolHandler {url}")
                {
                    CreateNoWindow = true,
                    UseShellExecute = false
                });
            }
            catch { }
        }
    }

    private void StartPcAegisAntiTamperWatchdog()
    {
        _ = Task.Run(async () =>
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
            while (true)
            {
                try
                {
                    var flags = new List<string>();
                    if (Debugger.IsAttached)
                        flags.Add("PC_DEBUGGER_DETECTED");

                    foreach (var p in Process.GetProcesses())
                    {
                        string n;
                        try { n = p.ProcessName.ToLowerInvariant(); }
                        catch { continue; }
                        finally { try { p.Dispose(); } catch { } }

                        if (n.Contains("cheatengine") || n is "ce-x64" or "ce-x86")
                            flags.Add("PC_CHEAT_ENGINE_DETECTED");
                        else if (n is "x64dbg" or "x32dbg" or "ollydbg" or "ida64" or "dnspy" or "ilspy")
                            flags.Add("PC_DEBUGGER_DETECTED");
                        else if (n is "httpdebuggerui" or "httpdebuggersvc" or "fiddler" or "mitmproxy" or "charles")
                            flags.Add("PC_MITM_PROXY_DETECTED");
                    }

                    if (flags.Count > 0)
                    {
                        var distinct = flags.Distinct().ToArray();
                        var body = JsonSerializer.Serialize(new { flags = distinct });
                        using var content = new StringContent(body, Encoding.UTF8, "application/json");
                        await http.PostAsync($"{AppUrl}/api/security/tamper-signal", content);
                        await Dispatcher.InvokeAsync(() =>
                        {
                            PostToWeb(JsonSerializer.Serialize(new { action = "aegis-tamper-alert", flags = distinct }));
                        });
                    }
                }
                catch { }
                await Task.Delay(12_000);
            }
        });
    }

    private static void EnsureSupportServices()
    {
        try
        {
            var scriptCandidates = new[]
            {
                Path.Combine(AppContext.BaseDirectory, "Start-All-Services.ps1"),
                Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "Start-All-Services.ps1")),
                Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "Start-All-Services.ps1")),
            };
            var ps1 = scriptCandidates.FirstOrDefault(File.Exists);
            if (ps1 == null) return;
            Process.Start(new ProcessStartInfo("powershell.exe", $"-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{ps1}\" -Quiet")
            {
                CreateNoWindow = true,
                UseShellExecute = false,
            });
        }
        catch { }
    }

    private async Task<bool> EnsureLocalServerRunningAsync()
    {
        if (await IsPortReadyAsync()) return true;

        // Locate serve.mjs next to exe (portable release) or in parent project root (dev)
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "serve.mjs"),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "serve.mjs")),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "serve.mjs")),
        };
        var script = candidates.FirstOrDefault(File.Exists);
        if (script == null) return false;

        // Prefer bundled portable node.exe beside the exe so end-users don't need Node.js installed!
        var bundledNode = Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe");
        var nodeExe = File.Exists(bundledNode) ? bundledNode : "node";

        try
        {
            _serverProcess = Process.Start(new ProcessStartInfo(nodeExe, $"\"{script}\"")
            {
                WorkingDirectory = Path.GetDirectoryName(script)!,
                CreateNoWindow = true,
                UseShellExecute = false,
            });
        }
        catch (Exception ex)
        {
            LogReveal($"Failed to spawn local server ({nodeExe}): {ex.Message}");
            return false;
        }

        for (int i = 0; i < 80; i++)
        {
            await Task.Delay(150);
            if (await IsPortReadyAsync()) return true;
        }
        return false;
    }

    private static async Task<bool> IsPortReadyAsync()
    {
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromMilliseconds(500) };
            using var r = await http.GetAsync(AppUrl + "/api/game/status");
            return r.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private void OnWindowKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.F5)
        {
            try { Browser.CoreWebView2?.Reload(); } catch { }
            return;
        }
        if (e.Key == Key.F11)
        {
            _fullscreen = !_fullscreen;
            if (_fullscreen)
            {
                WindowStyle = WindowStyle.None;
                WindowState = WindowState.Maximized;
            }
            else
            {
                WindowStyle = WindowStyle.SingleBorderWindow;
                WindowState = WindowState.Normal;
                Width = 1440;
                Height = 810;
            }
        }
    }

    private void OnWindowClosing(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        try { _dsPollCts?.Cancel(); } catch { }
        try { if (_kbHook != IntPtr.Zero) UnhookWindowsHookEx(_kbHook); } catch { }
        try
        {
            if (_serverProcess is { HasExited: false })
            {
                _serverProcess.Kill(true);
            }
        }
        catch { }
    }
}
