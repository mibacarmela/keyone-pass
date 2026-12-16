//go:build windows

package platform

import (
	"errors"
	"os"
	"runtime"
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	wmAppTray          = 0x8000 + 1
	wmCommand          = 0x0111
	wmRButtonUp        = 0x0205
	wmLButtonDblClk    = 0x0203
	wmDestroy          = 0x0002
	wmWtsSessionChange = 0x02B1

	wtsSessionLock = 0x7

	nimAdd    = 0x00000000
	nimDelete = 0x00000002
	nifMessage = 0x00000001
	nifIcon    = 0x00000002
	nifTip     = 0x00000004

	tpmRightButton = 0x0002
	tpmRetCmd      = 0x0100
	tpmNonotify    = 0x0080

	mfString    = 0x00000000
	mfSeparator = 0x00000800

	idiApplication = 32512
)

var (
	shell32                     = windows.NewLazySystemDLL("shell32.dll")
	wtsapi32                    = windows.NewLazySystemDLL("wtsapi32.dll")
	procShellNotifyIconW        = shell32.NewProc("Shell_NotifyIconW")
	procDefWindowProcW          = user32.NewProc("DefWindowProcW")
	procRegisterClassExW        = user32.NewProc("RegisterClassExW")
	procCreateWindowExW         = user32.NewProc("CreateWindowExW")
	procDestroyWindow           = user32.NewProc("DestroyWindow")
	procCreatePopupMenu         = user32.NewProc("CreatePopupMenu")
	procAppendMenuW             = user32.NewProc("AppendMenuW")
	procTrackPopupMenu          = user32.NewProc("TrackPopupMenu")
	procSetForegroundWindowTray = user32.NewProc("SetForegroundWindow")
	procGetCursorPos            = user32.NewProc("GetCursorPos")
	procPostQuitMessage         = user32.NewProc("PostQuitMessage")
	procLoadIconW               = user32.NewProc("LoadIconW")
	procLoadImageW              = user32.NewProc("LoadImageW")
	procTranslateMessage        = user32.NewProc("TranslateMessage")
	procDispatchMessageW        = user32.NewProc("DispatchMessageW")
	procWTSRegisterSessionNotification   = wtsapi32.NewProc("WTSRegisterSessionNotification")
	procWTSUnRegisterSessionNotification = wtsapi32.NewProc("WTSUnRegisterSessionNotification")
	procExtractIconW            = shell32.NewProc("ExtractIconW")
)

type TrayCallbacks struct {
	OnOpen        func()
	OnQuickAccess func()
	OnLock        func()
	OnSettings    func()
	OnExit        func()
	OnSessionLock func()
}

type TrayManager struct {
	mu       sync.Mutex
	started  bool
	hwnd     uintptr
	threadID uint32
	cb       TrayCallbacks
}

func NewTrayManager(cb TrayCallbacks) *TrayManager { return &TrayManager{cb: cb} }

type wndClassEx struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type notifyIconData struct {
	cbSize           uint32
	hWnd             uintptr
	uID              uint32
	uFlags           uint32
	uCallbackMessage uint32
	hIcon            uintptr
	szTip            [128]uint16
}

type point struct{ X, Y int32 }

type msg struct {
	Hwnd    uintptr
	Message uint32
	WParam  uintptr
	LParam  uintptr
	Time    uint32
	Pt      point
}

func (t *TrayManager) Start() error {
	t.mu.Lock()
	if t.started {
		t.mu.Unlock()
		return nil
	}
	t.started = true
	t.mu.Unlock()
	ready := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		t.mu.Lock()
		t.threadID = windows.GetCurrentThreadId()
		t.mu.Unlock()

		className := windows.StringToUTF16Ptr("KeyOnePassTrayWindow")
		wndProc := syscall.NewCallback(func(hwnd uintptr, message uint32, wParam, lParam uintptr) uintptr {
			switch message {
			case wmAppTray:
				if lParam == wmRButtonUp {
					t.showMenu(hwnd)
				} else if lParam == wmLButtonDblClk {
					if t.cb.OnOpen != nil { t.cb.OnOpen() }
				}
				return 0
			case wmCommand:
				t.handleCommand(uint16(wParam))
				return 0
			case wmWtsSessionChange:
				if uint32(wParam) == wtsSessionLock && t.cb.OnSessionLock != nil {
					t.cb.OnSessionLock()
				}
				return 0
			case wmDestroy:
				procPostQuitMessage.Call(0)
				return 0
			}
			r, _, _ := procDefWindowProcW.Call(hwnd, uintptr(message), wParam, lParam)
			return r
		})

		wc := wndClassEx{
			cbSize:        uint32(unsafe.Sizeof(wndClassEx{})),
			lpfnWndProc:   wndProc,
			hInstance:     0,
			lpszClassName: className,
		}
		_, _, _ = procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
		hwnd, _, err := procCreateWindowExW.Call(0, uintptr(unsafe.Pointer(className)), uintptr(unsafe.Pointer(windows.StringToUTF16Ptr("KeyOnePassTray"))), 0, 0, 0, 0, 0, 0, 0, 0, 0)
		if hwnd == 0 {
			ready <- errors.New("create tray window failed: " + err.Error())
			return
		}
		t.mu.Lock(); t.hwnd = hwnd; t.mu.Unlock()
		icon := loadAppIcon()
		nid := notifyIconData{cbSize: uint32(unsafe.Sizeof(notifyIconData{})), hWnd: hwnd, uID: 1, uFlags: nifMessage | nifIcon | nifTip, uCallbackMessage: wmAppTray, hIcon: icon}
		tip := windows.StringToUTF16("KeyOne Pass")
		copy(nid.szTip[:], tip)
		r, _, err := procShellNotifyIconW.Call(nimAdd, uintptr(unsafe.Pointer(&nid)))
		if r == 0 {
			ready <- errors.New("add tray icon failed: " + err.Error())
			return
		}
		// Register for session lock notifications (best-effort).
		procWTSRegisterSessionNotification.Call(hwnd, 0 /* NOTIFY_FOR_THIS_SESSION */)
		ready <- nil
		var m msg
		for {
			ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
			if int32(ret) <= 0 { break }
			procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
			procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
		}
		procWTSUnRegisterSessionNotification.Call(hwnd)
		procShellNotifyIconW.Call(nimDelete, uintptr(unsafe.Pointer(&nid)))
	}()
	return <-ready
}

func (t *TrayManager) showMenu(hwnd uintptr) {
	menu, _, _ := procCreatePopupMenu.Call()
	appendMenu(menu, 1001, "Open KeyOne Pass")
	appendMenu(menu, 1002, "Quick Access")
	appendMenu(menu, 1003, "Lock Vault")
	appendSeparator(menu)
	appendMenu(menu, 1004, "Settings")
	appendSeparator(menu)
	appendMenu(menu, 1005, "Exit")
	var p point
	procGetCursorPos.Call(uintptr(unsafe.Pointer(&p)))
	procSetForegroundWindowTray.Call(hwnd)
	cmd, _, _ := procTrackPopupMenu.Call(menu, tpmRightButton|tpmRetCmd|tpmNonotify, uintptr(p.X), uintptr(p.Y), 0, hwnd, 0)
	if cmd != 0 {
		t.handleCommand(uint16(cmd))
	}
}

func (t *TrayManager) handleCommand(id uint16) {
	switch id {
	case 1001:
		if t.cb.OnOpen != nil { t.cb.OnOpen() }
	case 1002:
		if t.cb.OnQuickAccess != nil { t.cb.OnQuickAccess() }
	case 1003:
		if t.cb.OnLock != nil { t.cb.OnLock() }
	case 1004:
		if t.cb.OnSettings != nil { t.cb.OnSettings() }
	case 1005:
		if t.cb.OnExit != nil { t.cb.OnExit() }
	}
}

func appendMenu(menu uintptr, id uint16, label string) {
	procAppendMenuW.Call(menu, mfString, uintptr(id), uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(label))))
}
func appendSeparator(menu uintptr) { procAppendMenuW.Call(menu, mfSeparator, 0, 0) }

func (t *TrayManager) Stop() {
	t.mu.Lock()
	hwnd := t.hwnd
	started := t.started
	t.mu.Unlock()
	if !started || hwnd == 0 { return }
	procDestroyWindow.Call(hwnd)
}

func loadAppIcon() uintptr {
	// Try extracting icon from current executable (contains embedded app icon).
	if exe, err := os.Executable(); err == nil {
		p, err := windows.UTF16PtrFromString(exe)
		if err == nil {
			h, _, _ := procExtractIconW.Call(0, uintptr(unsafe.Pointer(p)), 0)
			if h > 1 { return h }
		}
	}
	icon, _, _ := procLoadIconW.Call(0, uintptr(idiApplication))
	return icon
}
