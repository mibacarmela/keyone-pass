//go:build windows

package platform

import (
	"errors"
	"runtime"
	"sync"
	"sync/atomic"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	modAlt      = 0x0001
	modControl  = 0x0002
	modShift    = 0x0004
	modWin      = 0x0008
	modNoRepeat = 0x4000
	wmHotkey    = 0x0312
	wmQuit      = 0x0012
)

var (
	procRegisterHotKey   = user32.NewProc("RegisterHotKey")
	procUnregisterHotKey = user32.NewProc("UnregisterHotKey")
	procGetMessageW      = user32.NewProc("GetMessageW")
	procPostThreadMessageW = user32.NewProc("PostThreadMessageW")
)

type Hotkey struct {
	Modifiers uint32
	Key       uint32
}

func DefaultQuickAccessHotkey() Hotkey {
	// Ctrl + Shift + V
	return Hotkey{Modifiers: modControl | modShift | modNoRepeat, Key: uint32('V')}
}

type HotkeyManager struct {
	mu       sync.Mutex
	started  bool
	threadID uint32
	onHotkey func()
	hotkey   Hotkey
	id       int32
}

func NewHotkeyManager(onHotkey func()) *HotkeyManager {
	return &HotkeyManager{onHotkey: onHotkey, hotkey: DefaultQuickAccessHotkey(), id: 1}
}

func (m *HotkeyManager) Start() error {
	m.mu.Lock()
	if m.started {
		m.mu.Unlock()
		return nil
	}
	m.started = true
	m.mu.Unlock()

	ready := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		tid := windows.GetCurrentThreadId()
		m.mu.Lock()
		m.threadID = tid
		m.mu.Unlock()
		r, _, err := procRegisterHotKey.Call(0, uintptr(m.id), uintptr(m.hotkey.Modifiers), uintptr(m.hotkey.Key))
		if r == 0 {
			ready <- errors.New("register hotkey failed (possibly already in use): " + err.Error())
			m.mu.Lock()
			m.started = false
			m.mu.Unlock()
			return
		}
		ready <- nil
		var msg struct {
			Hwnd    uintptr
			Message uint32
			WParam  uintptr
			LParam  uintptr
			Time    uint32
			Pt      struct{ X, Y int32 }
		}
		for {
			ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
			if int32(ret) <= 0 {
				break
			}
			if msg.Message == wmHotkey && int32(msg.WParam) == m.id {
				if m.onHotkey != nil {
					m.onHotkey()
				}
			}
		}
		procUnregisterHotKey.Call(0, uintptr(m.id))
		m.mu.Lock()
		m.started = false
		m.mu.Unlock()
	}()
	return <-ready
}

func (m *HotkeyManager) Stop() {
	m.mu.Lock()
	tid := m.threadID
	started := m.started
	m.mu.Unlock()
	if !started || tid == 0 {
		return
	}
	procPostThreadMessageW.Call(uintptr(tid), wmQuit, 0, 0)
}

var _ = atomic.AddInt32
