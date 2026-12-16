//go:build windows

package platform

import (
	"errors"
	"runtime"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	user32                     = windows.NewLazySystemDLL("user32.dll")
	kernel32                   = windows.NewLazySystemDLL("kernel32.dll")
	procOpenClipboard          = user32.NewProc("OpenClipboard")
	procCloseClipboard         = user32.NewProc("CloseClipboard")
	procEmptyClipboard         = user32.NewProc("EmptyClipboard")
	procSetClipboardData       = user32.NewProc("SetClipboardData")
	procGetClipboardData       = user32.NewProc("GetClipboardData")
	procIsClipboardFormatAvail = user32.NewProc("IsClipboardFormatAvailable")
	procGlobalAlloc            = kernel32.NewProc("GlobalAlloc")
	procGlobalLock             = kernel32.NewProc("GlobalLock")
	procGlobalUnlock           = kernel32.NewProc("GlobalUnlock")
	procGlobalSize             = kernel32.NewProc("GlobalSize")
)

const (
	cfUnicodeText = 13
	gmemMoveable  = 0x0002
)

var clipboardMu sync.Mutex

func CopyText(text string) error {
	clipboardMu.Lock()
	defer clipboardMu.Unlock()
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	if err := openClipboard(0); err != nil {
		return err
	}
	defer procCloseClipboard.Call()

	procEmptyClipboard.Call()
	utf16, err := windows.UTF16FromString(text)
	if err != nil {
		return err
	}
	size := len(utf16) * 2
	h, _, err := procGlobalAlloc.Call(gmemMoveable, uintptr(size))
	if h == 0 {
		return errors.New("clipboard allocate failed: " + err.Error())
	}
	ptr, _, err := procGlobalLock.Call(h)
	if ptr == 0 {
		return errors.New("clipboard lock failed: " + err.Error())
	}
	dst := unsafe.Slice((*uint16)(unsafe.Pointer(ptr)), len(utf16))
	copy(dst, utf16)
	procGlobalUnlock.Call(h)
	r, _, err := procSetClipboardData.Call(cfUnicodeText, h)
	if r == 0 {
		procGlobalFree := kernel32.NewProc("GlobalFree")
		procGlobalFree.Call(h)
		return errors.New("clipboard set failed: " + err.Error())
	}
	return nil
}

func ReadText() (string, error) {
	clipboardMu.Lock()
	defer clipboardMu.Unlock()
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	avail, _, _ := procIsClipboardFormatAvail.Call(cfUnicodeText)
	if avail == 0 {
		return "", nil
	}
	if err := openClipboard(0); err != nil {
		return "", err
	}
	defer procCloseClipboard.Call()
	h, _, _ := procGetClipboardData.Call(cfUnicodeText)
	if h == 0 {
		return "", nil
	}
	ptr, _, _ := procGlobalLock.Call(h)
	if ptr == 0 {
		return "", nil
	}
	defer procGlobalUnlock.Call(h)
	size, _, _ := procGlobalSize.Call(h)
	if size == 0 {
		return "", nil
	}
	// size is bytes; UTF-16 chars
	max := int(size / 2)
	if max <= 0 {
		return "", nil
	}
	slice := unsafe.Slice((*uint16)(unsafe.Pointer(ptr)), max)
	// trim at NUL
	for i, v := range slice {
		if v == 0 {
			slice = slice[:i]
			break
		}
	}
	return windows.UTF16ToString(slice), nil
}

func ClearIfEquals(expected string) (bool, error) {
	current, err := ReadText()
	if err != nil {
		return false, err
	}
	if !ShouldClearClipboard(current, expected) {
		return false, nil
	}
	clipboardMu.Lock()
	defer clipboardMu.Unlock()
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err := openClipboard(0); err != nil {
		return false, err
	}
	defer procCloseClipboard.Call()
	procEmptyClipboard.Call()
	return true, nil
}

func CopyTextWithAutoClear(text string, delay time.Duration) (func(), error) {
	if err := CopyText(text); err != nil {
		return func() {}, err
	}
	var once sync.Once
	timer := time.AfterFunc(delay, func() {
		_, _ = ClearIfEquals(text)
	})
	cancel := func() {
		once.Do(func() { timer.Stop() })
	}
	return cancel, nil
}

func openClipboard(hwnd uintptr) error {
	// Retry briefly; clipboard can be busy.
	var lastErr error
	for i := 0; i < 5; i++ {
		r, _, err := procOpenClipboard.Call(hwnd)
		if r != 0 {
			return nil
		}
		lastErr = err
		time.Sleep(10 * time.Millisecond)
	}
	if lastErr == nil {
		lastErr = syscall.EINVAL
	}
	return errors.New("clipboard open failed: " + lastErr.Error())
}
