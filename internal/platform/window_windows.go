//go:build windows

package platform

import (
	"errors"
	"syscall"
	"unsafe"
)

var (
	procGetForegroundWindow = user32.NewProc("GetForegroundWindow")
	procSetForegroundWindow = user32.NewProc("SetForegroundWindow")
	procShowWindow          = user32.NewProc("ShowWindow")
	procFindWindowW         = user32.NewProc("FindWindowW")
	procSetWindowPos        = user32.NewProc("SetWindowPos")
	procGetWindowThreadProcessId = user32.NewProc("GetWindowThreadProcessId")
	procAttachThreadInput   = user32.NewProc("AttachThreadInput")
	procGetCurrentThreadId  = kernel32.NewProc("GetCurrentThreadId")
	procIsWindow            = user32.NewProc("IsWindow")
	procAllowSetForegroundWindow = user32.NewProc("AllowSetForegroundWindow")
)

const (
	SW_HIDE      = 0
	SW_SHOW      = 5
	SW_RESTORE   = 9
	SW_SHOWNORMAL = 1

	HWND_TOPMOST   = ^uintptr(0) // -1
	HWND_NOTOPMOST = ^uintptr(1) // -2
	SWP_NOMOVE     = 0x0002
	SWP_NOSIZE     = 0x0001
	SWP_SHOWWINDOW = 0x0040
)

type WindowHandle uintptr

func CaptureForegroundWindow() WindowHandle {
	h, _, _ := procGetForegroundWindow.Call()
	return WindowHandle(h)
}

func (h WindowHandle) IsValid() bool {
	if h == 0 {
		return false
	}
	r, _, _ := procIsWindow.Call(uintptr(h))
	return r != 0
}

func (h WindowHandle) RestoreFocus() error {
	if !h.IsValid() {
		return errors.New("target window is not available")
	}
	// Best-effort foreground permission.
	procAllowSetForegroundWindow.Call(^uintptr(0))
	r, _, _ := procSetForegroundWindow.Call(uintptr(h))
	if r == 0 {
		return errors.New("could not restore focus to target window")
	}
	return nil
}

func FindWindowByTitle(title string) WindowHandle {
	ptr, err := syscall.UTF16PtrFromString(title)
	if err != nil {
		return 0
	}
	h, _, _ := procFindWindowW.Call(0, uintptr(unsafe.Pointer(ptr)))
	return WindowHandle(h)
}

func (h WindowHandle) Show() {
	if !h.IsValid() {
		return
	}
	procShowWindow.Call(uintptr(h), SW_RESTORE)
	procSetForegroundWindow.Call(uintptr(h))
}

func (h WindowHandle) Hide() {
	if !h.IsValid() {
		return
	}
	procShowWindow.Call(uintptr(h), SW_HIDE)
}

func (h WindowHandle) SetAlwaysOnTop(on bool) {
	if !h.IsValid() {
		return
	}
	target := HWND_NOTOPMOST
	if on {
		target = HWND_TOPMOST
	}
	procSetWindowPos.Call(uintptr(h), target, 0, 0, 0, 0, SWP_NOMOVE|SWP_NOSIZE|SWP_SHOWWINDOW)
}
